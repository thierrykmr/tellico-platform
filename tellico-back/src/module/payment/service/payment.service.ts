import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { OutboxService } from '../../../messaging/outbox.service';
import { MetricsService } from '../../../observability/metrics.service';
import { CartEntity, CartStatus } from '../../cart/entities/cart.entity';
import { InvoiceEntity, InvoiceStatus } from '../../invoice/entities/invoice.entity';
import { UserRole } from '../../user/entities/user.entity';
import { AuthenticatedUserDto } from '../../user/dto/authenticated-user.dto';
import { CreatePaymentDto } from '../dto/create-payment.dto';
import { PaymentEntity, PaymentStatus } from '../entities/payment.entity';
import {
  PAYMENT_GATEWAY,
  PaymentGateway,
} from '../gateway/payment-gateway.interface';

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(PaymentEntity)
    private readonly paymentRepository: Repository<PaymentEntity>,
    @Inject(PAYMENT_GATEWAY)
    private readonly paymentGateway: PaymentGateway,
    private readonly eventEmitter: EventEmitter2,
    @Optional()
    private readonly metricsService?: MetricsService,
    @Optional()
    private readonly outboxService?: OutboxService,
  ) {}

  async processPayment(
    dto: CreatePaymentDto,
    userId: number,
  ): Promise<PaymentEntity> {
    // Enforce idempotency: repeated requests with the same key return the existing payment
    const existingPayment = await this.paymentRepository.findOne({
      where: { idempotencyKey: dto.idempotencyKey },
    });

    if (existingPayment) {
      if (existingPayment.userId !== userId) {
        throw new ConflictException(
          'Idempotency key already used by another account',
        );
      }
      this.logger.log(
        `Idempotent replay for payment ${existingPayment.id} (key=${dto.idempotencyKey})`,
      );
      return existingPayment;
    }

    const currency = (dto.currency ?? 'EUR').toUpperCase();

    const savedPayment = await this.dataSource.transaction(async (manager) => {
      const cart = await manager.findOne(CartEntity, {
        where: { id: dto.cartId },
        relations: ['items', 'invoice'],
      });

      if (!cart) {
        throw new NotFoundException(`Panier avec l'ID ${dto.cartId} non trouvé`);
      }

      if (cart.userId !== userId) {
        throw new ForbiddenException(
          'Vous ne pouvez payer que vos propres paniers',
        );
      }

      if (cart.status !== CartStatus.ORDERED) {
        throw new BadRequestException(
          'Seuls les paniers commandés peuvent être payés',
        );
      }

      if (cart.invoice) {
        throw new ConflictException('Ce panier a déjà une facture associée');
      }

      const amountCents = Math.round(parseFloat(cart.totalPrice) * 100);
      const chargeResult = await this.paymentGateway.charge({
        amountCents,
        currency,
        paymentMethod: dto.paymentMethod,
        idempotencyKey: dto.idempotencyKey,
        metadata: { cartId: cart.id, userId },
      });

      const paidAt = chargeResult.success ? new Date() : null;
      let invoiceId: number | null = null;

      if (chargeResult.success) {
        const totalItems = (cart.items ?? []).reduce(
          (sum, item) => sum + item.quantity,
          0,
        );
        const invoice = manager.create(InvoiceEntity, {
          cartId: cart.id,
          userId: cart.userId,
          totalPrice: cart.totalPrice,
          totalItems,
          uniqueProducts: (cart.items ?? []).length,
          paymentMethod: dto.paymentMethod,
          paymentReference: chargeResult.providerReference ?? undefined,
          notes: dto.notes ?? '',
          status: InvoiceStatus.PAID,
          paidAt: paidAt ?? new Date(),
        });
        const savedInvoice = await manager.save(InvoiceEntity, invoice);
        invoiceId = savedInvoice.id;
      }

      const payment = manager.create(PaymentEntity, {
        idempotencyKey: dto.idempotencyKey,
        cartId: cart.id,
        invoiceId,
        userId,
        amountCents,
        currency,
        paymentMethod: dto.paymentMethod,
        status: chargeResult.success
          ? PaymentStatus.CAPTURED
          : PaymentStatus.FAILED,
        providerReference: chargeResult.providerReference,
        failureReason: chargeResult.failureReason ?? null,
        paidAt,
      });

      const persisted = await manager.save(PaymentEntity, payment);

      // Atomically enqueue payment.completed.v1 inside the same ACID transaction
      if (this.outboxService) {
        await this.outboxService.enqueue(manager, {
          topic: 'tellico.payments.v1',
          eventType: 'payment.completed',
          schemaVersion: 'v1',
          aggregateId: String(persisted.id),
          payload: {
            paymentId: String(persisted.id),
            idempotencyKey: persisted.idempotencyKey,
            cartId: persisted.cartId,
            invoiceId: persisted.invoiceId,
            userId: persisted.userId,
            amountCents: persisted.amountCents,
            currency: persisted.currency,
            paymentMethod: persisted.paymentMethod,
            status: persisted.status,
            paidAt: (persisted.paidAt ?? new Date()).toISOString(),
          },
        });
      }

      return persisted;
    });

    // Emit domain event aligned with tellico-contracts/schemas/payment.completed.v1.schema.json
    this.metricsService?.incrementPaymentsProcessed(savedPayment.status);
    this.eventEmitter.emit('payment.completed.v1', {
      paymentId: String(savedPayment.id),
      idempotencyKey: savedPayment.idempotencyKey,
      cartId: savedPayment.cartId,
      invoiceId: savedPayment.invoiceId,
      userId: savedPayment.userId,
      amountCents: savedPayment.amountCents,
      currency: savedPayment.currency,
      paymentMethod: savedPayment.paymentMethod,
      status: savedPayment.status,
      paidAt: (savedPayment.paidAt ?? new Date()).toISOString(),
    });

    return savedPayment;
  }

  async refundPayment(paymentId: number): Promise<PaymentEntity> {
    const payment = await this.paymentRepository.findOne({
      where: { id: paymentId },
    });

    if (!payment) {
      throw new NotFoundException(`Paiement ${paymentId} introuvable`);
    }

    if (payment.status !== PaymentStatus.CAPTURED) {
      throw new BadRequestException(
        'Seuls les paiements capturés peuvent être remboursés',
      );
    }

    if (!payment.providerReference) {
      throw new BadRequestException(
        'Référence prestataire manquante pour le remboursement',
      );
    }

    const refundResult = await this.paymentGateway.refund(
      payment.providerReference,
      payment.amountCents,
    );

    if (!refundResult.success) {
      throw new BadRequestException(
        refundResult.failureReason ?? 'Echec du remboursement',
      );
    }

    payment.status = PaymentStatus.REFUNDED;
    return this.paymentRepository.save(payment);
  }

  async findMyPayments(userId: number): Promise<PaymentEntity[]> {
    return this.paymentRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(
    paymentId: number,
    user: AuthenticatedUserDto,
  ): Promise<PaymentEntity> {
    const payment = await this.paymentRepository.findOne({
      where: { id: paymentId },
    });

    if (!payment) {
      throw new NotFoundException(`Paiement ${paymentId} introuvable`);
    }

    if (payment.userId !== user.sub && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Vous ne pouvez consulter que vos propres paiements',
      );
    }

    return payment;
  }
}
