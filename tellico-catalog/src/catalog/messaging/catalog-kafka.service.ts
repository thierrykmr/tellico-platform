import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Kafka, Producer } from 'kafkajs';

export interface CatalogProductUpsertedPayload {
  productId: string;
  sellerId: number;
  title: string;
  category: string;
  priceCents: number;
  currency: string;
  isActive: boolean;
  attributes: Record<string, unknown>;
  updatedAt: string;
}

@Injectable()
export class CatalogKafkaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CatalogKafkaService.name);
  private producer: Producer | null = null;
  private readonly enabled = process.env.KAFKA_ENABLED === 'true';

  async onModuleInit(): Promise<void> {
    if (!this.enabled) {
      this.logger.log('Catalog Kafka producer disabled (KAFKA_ENABLED !== true)');
      return;
    }

    const brokers = (process.env.KAFKA_BROKERS || 'localhost:29092')
      .split(',')
      .map((b) => b.trim());
    const kafka = new Kafka({
      clientId: process.env.KAFKA_CLIENT_ID || 'tellico-catalog',
      brokers,
    });
    this.producer = kafka.producer({
      allowAutoTopicCreation: true,
      idempotent: true,
    });

    // Catch startup connection failures so the catalog API remains available
    try {
      await this.producer.connect();
      this.logger.log(`Catalog Kafka producer connected to ${brokers.join(', ')}`);
    } catch (error) {
      this.logger.error(
        'Failed to connect Catalog Kafka producer',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.producer) {
      return;
    }
    // Gracefully disconnect Kafka producer on shutdown
    try {
      await this.producer.disconnect();
    } catch (error) {
      this.logger.warn(
        `Error disconnecting Catalog Kafka producer: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async publishProductUpserted(
    payload: CatalogProductUpsertedPayload,
  ): Promise<void> {
    if (!this.enabled || !this.producer) {
      return;
    }

    const envelope = {
      eventId: randomUUID(),
      eventType: 'catalog.product.upserted',
      schemaVersion: 'v1',
      occurredAt: new Date().toISOString(),
      producer: 'tellico-catalog',
      payload,
    };

    // Catch publish errors and log them without failing the MongoDB write
    try {
      await this.producer.send({
        topic: 'tellico.catalog.v1',
        messages: [
          {
            key: payload.productId,
            value: JSON.stringify(envelope),
          },
        ],
      });
    } catch (error) {
      this.logger.error(
        `Failed to publish catalog.product.upserted for product ${payload.productId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
