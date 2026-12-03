import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/base.entity';

export enum PaymentStatus {
  PENDING = 'PENDING',
  AUTHORIZED = 'AUTHORIZED',
  CAPTURED = 'CAPTURED',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

@Entity({ name: 'payments' })
export class PaymentEntity extends BaseEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 128, name: 'idempotency_key' })
  idempotencyKey: string;

  @Column({ type: 'int', name: 'cart_id' })
  cartId: number;

  @Column({ type: 'int', nullable: true, name: 'invoice_id' })
  invoiceId: number | null;

  @Column({ type: 'int', name: 'user_id' })
  userId: number;

  @Column({ type: 'int', name: 'amount_cents' })
  amountCents: number;

  @Column({ type: 'varchar', length: 3, default: 'EUR' })
  currency: string;

  @Column({ type: 'varchar', length: 50, name: 'payment_method' })
  paymentMethod: string;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.PENDING,
  })
  status: PaymentStatus;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'provider_reference' })
  providerReference: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'failure_reason' })
  failureReason: string | null;

  @Column({ type: 'timestamp', nullable: true, name: 'paid_at' })
  paidAt: Date | null;
}
