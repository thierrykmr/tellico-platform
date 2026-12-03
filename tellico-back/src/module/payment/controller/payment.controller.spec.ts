import { Test, TestingModule } from '@nestjs/testing';
import { PaymentController } from './payment.controller';
import { PaymentService } from '../service/payment.service';

describe('PaymentController', () => {
  let controller: PaymentController;
  let paymentService: jest.Mocked<Partial<PaymentService>>;

  beforeEach(async () => {
    paymentService = {
      processPayment: jest.fn().mockResolvedValue({ id: 1 } as any),
      findMyPayments: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue({ id: 1 } as any),
      refundPayment: jest.fn().mockResolvedValue({ id: 1 } as any),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PaymentController],
      providers: [{ provide: PaymentService, useValue: paymentService }],
    }).compile();

    controller = module.get<PaymentController>(PaymentController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('delegates processPayment with authenticated user id', async () => {
    const dto = {
      cartId: 10,
      idempotencyKey: 'idem-key-123456',
      paymentMethod: 'CARD',
    };
    await controller.processPayment(dto, { user: { sub: 42 } as any });
    expect(paymentService.processPayment).toHaveBeenCalledWith(dto, 42);
  });
});
