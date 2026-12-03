import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  OutboxEventEntity,
  OutboxStatus,
} from './entities/outbox-event.entity';
import { KafkaProducerService } from './kafka-producer.service';

const MAX_RETRIES = 5;
const BATCH_SIZE = 50;

@Injectable()
export class OutboxRelayService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxRelayService.name);
  private timer: NodeJS.Timeout | null = null;
  private isProcessing = false;

  constructor(
    @InjectRepository(OutboxEventEntity)
    private readonly outboxRepository: Repository<OutboxEventEntity>,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  onModuleInit(): void {
    if (!this.kafkaProducer.isEnabled()) {
      return;
    }

    const pollIntervalMs = Number(process.env.OUTBOX_POLL_INTERVAL_MS || 2000);
    this.timer = setInterval(() => {
      void this.flushPendingEvents();
    }, pollIntervalMs);
    this.logger.log(
      `Outbox relay started (pollIntervalMs=${pollIntervalMs}, batchSize=${BATCH_SIZE})`,
    );
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async flushPendingEvents(): Promise<number> {
    if (this.isProcessing) {
      return 0;
    }

    this.isProcessing = true;
    let publishedCount = 0;

    // Guard polling loop so transient broker outages never crash the process
    try {
      const pendingEvents = await this.outboxRepository.find({
        where: { status: OutboxStatus.PENDING },
        order: { id: 'ASC' },
        take: BATCH_SIZE,
      });

      for (const event of pendingEvents) {
        const envelope = {
          eventId: event.eventId,
          eventType: event.eventType,
          schemaVersion: event.schemaVersion,
          occurredAt: (event.createdAt ?? new Date()).toISOString(),
          producer: 'tellico-core',
          ...(event.traceId ? { traceId: event.traceId } : {}),
          payload: event.payload,
        };

        // Catch per-event publish failures and route to DEAD_LETTER after MAX_RETRIES
        try {
          await this.kafkaProducer.publish({
            topic: event.topic,
            key: event.aggregateId,
            value: JSON.stringify(envelope),
            headers: {
              'x-event-id': event.eventId,
              'x-event-type': event.eventType,
              'x-schema-version': event.schemaVersion,
              ...(event.traceId ? { 'x-trace-id': event.traceId } : {}),
            },
          });

          event.status = OutboxStatus.PUBLISHED;
          event.publishedAt = new Date();
          event.lastError = null;
          await this.outboxRepository.save(event);
          publishedCount += 1;
        } catch (publishError) {
          event.retryCount += 1;
          event.lastError =
            publishError instanceof Error
              ? publishError.message
              : String(publishError);

          if (event.retryCount >= MAX_RETRIES) {
            event.status = OutboxStatus.DEAD_LETTER;
            this.logger.error(
              `Outbox event ${event.eventId} moved to DEAD_LETTER after ${MAX_RETRIES} retries: ${event.lastError}`,
            );
          } else {
            this.logger.warn(
              `Outbox event ${event.eventId} publish failed (attempt ${event.retryCount}/${MAX_RETRIES}): ${event.lastError}`,
            );
          }
          await this.outboxRepository.save(event);
        }
      }
    } catch (error) {
      this.logger.error(
        'Outbox relay batch fetch failed',
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      this.isProcessing = false;
    }

    return publishedCount;
  }
}
