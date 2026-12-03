import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';

export enum OutboxStatus {
  PENDING = 'PENDING',
  PUBLISHED = 'PUBLISHED',
  DEAD_LETTER = 'DEAD_LETTER',
}

@Entity({ name: 'outbox_events' })
export class OutboxEventEntity extends BaseEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 36, name: 'event_id' })
  eventId: string;

  @Column({ type: 'varchar', length: 120 })
  topic: string;

  @Column({ type: 'varchar', length: 120, name: 'event_type' })
  eventType: string;

  @Column({ type: 'varchar', length: 16, name: 'schema_version', default: 'v1' })
  schemaVersion: string;

  @Column({ type: 'varchar', length: 120, name: 'aggregate_id' })
  aggregateId: string;

  @Column({ type: 'json' })
  payload: Record<string, unknown>;

  @Column({ type: 'varchar', length: 64, nullable: true, name: 'trace_id' })
  traceId: string | null;

  @Index()
  @Column({
    type: 'enum',
    enum: OutboxStatus,
    default: OutboxStatus.PENDING,
  })
  status: OutboxStatus;

  @Column({ type: 'int', default: 0, name: 'retry_count' })
  retryCount: number;

  @Column({ type: 'text', nullable: true, name: 'last_error' })
  lastError: string | null;

  @Column({ type: 'timestamp', nullable: true, name: 'published_at' })
  publishedAt: Date | null;
}
