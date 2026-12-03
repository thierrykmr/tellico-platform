import { Injectable } from '@nestjs/common';
import { trace } from '@opentelemetry/api';
import { randomUUID } from 'crypto';
import { EntityManager } from 'typeorm';
import {
  OutboxEventEntity,
  OutboxStatus,
} from './entities/outbox-event.entity';

export interface EnqueueOutboxEventInput {
  topic: string;
  eventType: string;
  schemaVersion?: string;
  aggregateId: string;
  payload: Record<string, unknown>;
}

@Injectable()
export class OutboxService {
  /**
   * Persists an outbox event inside the caller's active ACID transaction,
   * capturing the current OpenTelemetry traceId for end-to-end distributed tracing.
   */
  async enqueue(
    manager: EntityManager,
    input: EnqueueOutboxEventInput,
  ): Promise<OutboxEventEntity> {
    const traceId = trace.getActiveSpan()?.spanContext().traceId ?? null;

    const event = manager.create(OutboxEventEntity, {
      eventId: randomUUID(),
      topic: input.topic,
      eventType: input.eventType,
      schemaVersion: input.schemaVersion ?? 'v1',
      aggregateId: input.aggregateId,
      payload: input.payload,
      traceId,
      status: OutboxStatus.PENDING,
      retryCount: 0,
      lastError: null,
      publishedAt: null,
    });

    return manager.save(OutboxEventEntity, event);
  }
}
