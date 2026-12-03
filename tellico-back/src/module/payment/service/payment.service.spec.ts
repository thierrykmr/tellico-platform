import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CartStatus } from '../../cart/entities/cart.entity';
import { InvoiceEntity } from '../../invoice/entities/invoice.entity';
import { UserRole } from '../../user/entities/user.entity';
import { PaymentEntity, PaymentStatus } from '../entities/payment.entity';
import {
  PAYMENT_GATEWAY,
  PaymentGateway,
} from '../gateway/payment-gateway.interface';
import { PaymentService } from './payment.service';

describe('PaymentService', () => {
  let service: PaymentService;
  let paymentRepo: any;
  let mockManager: any;
  let paymentGateway: jest.Mocked<PaymentGateway>;
  let eventEmitter: jest.Mocked<Partial<EventEmitter2>>;

  beforeEach(async () => {
    paymentRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      save: jest.fn((data) => Promise.resolve(data)),
    };

    let idSeq = 100;
    mockManager = {
      findOne: jest.fn(),
      create: jest.fn((_entity, data) => ({ id: ++idSeq, ...data })),
      save: jest.fn((_entity, data) => Promise.resolve(data)),
    };

    const mockDataSource = {
      transaction: jest.fn((cb: (m: any) => Promise<any>) => cb(mockManager)),
    };

    paymentGateway = {
      charge: jest.fn(),
      refund: jest.fn(),
    };

    eventEmitter = {
      emit: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: getRepositoryToken(PaymentEntity), useValue: paymentRepo },
        { provide: PAYMENT_GATEWAY, useValue: paymentGateway },
        { provide: EventEmitter2, useValue: eventEmitter },
      ],
    }).compile();

    service = module.get<PaymentService>(PaymentService);
  });

  it('replays existing payment without re-charging when idempotencyKey matches same user', async () => {
    const existing = {
      id: 1,
      userId: 42,
      idempotencyKey: 'idem-key-123456',
      status: PaymentStatus.CAPTURED,
    };
    paymentRepo.findOne.mockResolvedValue(existing);

    const result = await service.processPayment(
      {
        cartId: 10,
        idempotencyKey: 'idem-key-123456',
        paymentMethod: 'CARD',
      },
      42,
    );

    expect(result).toBe(existing);
    expect(paymentGateway.charge).not.toHaveBeenCalled();
  });

  it('throws ConflictException when idempotencyKey belongs to another user', async () => {
    paymentRepo.findOne.mockResolvedValue({
      id: 1,
      userId: 99,
      idempotencyKey: 'idem-key-123456',
    });

    await expect(
      service.processPayment(
        {
          cartId: 10,
          idempotencyKey: 'idem-key-123456',
          paymentMethod: 'CARD',
        },
        42,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('captures payment, issues invoice, and emits payment.completed.v1 contract event', async () => {
    paymentRepo.findOne.mockResolvedValue(null);
    mockManager.findOne.mockResolvedValue({
      id: 10,
      userId: 42,
      status: CartStatus.ORDERED,
      totalPrice: '49.90',
      invoice: null,
      items: [{ productId: 1, quantity: 2 }],
    });
    paymentGateway.charge.mockResolvedValue({
      success: true,
      providerReference: 'mock_ch_12345',
    });

    const result = await service.processPayment(
      {
        cartId: 10,
        idempotencyKey: 'idem-key-999999',
        paymentMethod: 'CARD',
        currency: 'eur',
      },
      42,
    );

    expect(result.status).toBe(PaymentStatus.CAPTURED);
    expect(result.amountCents).toBe(4990);
    expect(result.currency).toBe('EUR');
    expect(mockManager.save).toHaveBeenCalledWith(
      InvoiceEntity,
      expect.objectContaining({ cartId: 10, totalItems: 2 }),
    );
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'payment.completed.v1',
      expect.objectContaining({
        idempotencyKey: 'idem-key-999999',
        amountCents: 4990,
        currency: 'EUR',
        status: PaymentStatus.CAPTURED,
      }),
    );
  });

  it('refunds a captured payment', async () => {
    paymentRepo.findOne.mockResolvedValue({
      id: 7,
      status: PaymentStatus.CAPTURED,
      providerReference: 'mock_ch_12345',
      amountCents: 4990,
    });
    paymentGateway.refund.mockResolvedValue({
      success: true,
      providerReference: 'mock_re_12345',
    });

    const result = await service.refundPayment(7);

    expect(result.status).toBe(PaymentStatus.REFUNDED);
    expect(paymentGateway.refund).toHaveBeenCalledWith('mock_ch_12345', 4990);
  });

  it('rejects refunding a payment that is not captured', async () => {
    paymentRepo.findOne.mockResolvedValue({
      id: 7,
      status: PaymentStatus.FAILED,
      providerReference: null,
      amountCents: 4990,
    });

    await expect(service.refundPayment(7)).rejects.toThrow(BadRequestException);
  });

  it('forbids reading another user payment unless admin', async () => {
    paymentRepo.findOne.mockResolvedValue({ id: 7, userId: 99 });

    await expect(
      service.findOne(7, { sub: 42, role: UserRole.USER } as any),
    ).rejects.toThrow(ForbiddenException);

    const adminResult = await service.findOne(7, {
      sub: 1,
      role: UserRole.ADMIN,
    } as any);
    expect(adminResult.id).toBe(7);
  });
});
