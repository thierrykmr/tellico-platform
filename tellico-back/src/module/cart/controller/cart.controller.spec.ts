import { Test, TestingModule } from '@nestjs/testing';
import { CartController } from './cart.controller';
import { CartService } from '../service/cart.service';

describe('CartController', () => {
  let controller: CartController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CartController],
      providers: [
        {
          provide: CartService,
          useValue: {
            findByUserId: jest.fn().mockResolvedValue([]),
            findActiveCartByUserId: jest.fn(),
            findOne: jest.fn(),
            orderCart: jest.fn(),
            cancelCart: jest.fn(),
            getCartSummary: jest.fn(),
            getUserCartHistory: jest.fn().mockResolvedValue([]),
            clearCart: jest.fn(),
            getUserCartStats: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<CartController>(CartController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
