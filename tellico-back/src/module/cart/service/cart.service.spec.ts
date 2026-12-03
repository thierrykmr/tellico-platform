import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { CartService } from './cart.service';
import { CartEntity, CartStatus } from '../entities/cart.entity';
import { UserEntity } from '../../user/entities/user.entity';
import { CartItemEntity } from '../../cart_item/entities/cart_item.entity';
import { ProductEntity } from '../../product/entities/product.entity';
import { InvoiceEntity } from '../../invoice/entities/invoice.entity';

describe('CartService', () => {
  let service: CartService;
  let mockManager: any;
  let mockQueryBuilder: any;

  const mockRepo = () => ({
    findOne: jest.fn(),
    find: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
  });

  beforeEach(async () => {
    mockQueryBuilder = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn(),
    };

    mockManager = {
      findOne: jest.fn(),
      create: jest.fn((_entity, data) => data),
      save: jest.fn((_entity, data) => Promise.resolve(data)),
      createQueryBuilder: jest.fn(() => mockQueryBuilder),
      query: jest.fn(),
    };

    const mockDataSource = {
      transaction: jest.fn((cb: (m: any) => Promise<any>) => cb(mockManager)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CartService,
        { provide: DataSource, useValue: mockDataSource },
        { provide: getRepositoryToken(CartEntity), useValue: mockRepo() },
        { provide: getRepositoryToken(UserEntity), useValue: mockRepo() },
        { provide: getRepositoryToken(CartItemEntity), useValue: mockRepo() },
        { provide: getRepositoryToken(ProductEntity), useValue: mockRepo() },
        { provide: getRepositoryToken(InvoiceEntity), useValue: mockRepo() },
      ],
    }).compile();

    service = module.get<CartService>(CartService);
  });

  it('orders a cart atomically and decrements stock once inside a transaction', async () => {
    const openCart = {
      id: 1,
      userId: 42,
      status: CartStatus.OPEN,
      items: [{ productId: 10, quantity: 2, product: { title: 'Laptop' } }],
    };
    mockManager.findOne.mockResolvedValue(openCart);
    mockQueryBuilder.execute.mockResolvedValue({ affected: 1 });

    const result = await service.orderCart(1, 42);

    expect(result.status).toBe(CartStatus.ORDERED);
    expect(mockQueryBuilder.execute).toHaveBeenCalledTimes(1);
    expect(mockManager.save).toHaveBeenCalledWith(
      CartEntity,
      expect.objectContaining({ status: CartStatus.ORDERED }),
    );
  });

  it('throws BadRequestException when atomic stock update affects 0 rows', async () => {
    const openCart = {
      id: 1,
      userId: 42,
      status: CartStatus.OPEN,
      items: [{ productId: 10, quantity: 5, product: { title: 'Phone' } }],
    };
    mockManager.findOne.mockResolvedValue(openCart);
    mockQueryBuilder.execute.mockResolvedValue({ affected: 0 });

    await expect(service.orderCart(1, 42)).rejects.toThrow(BadRequestException);
    expect(mockManager.save).not.toHaveBeenCalled();
  });

  it('throws ForbiddenException when ordering another user cart', async () => {
    mockManager.findOne.mockResolvedValue({
      id: 1,
      userId: 99,
      status: CartStatus.OPEN,
      items: [{ productId: 10, quantity: 1 }],
    });

    await expect(service.orderCart(1, 42)).rejects.toThrow(ForbiddenException);
  });

  it('creates a paid invoice without decrementing stock a second time', async () => {
    const orderedCart = {
      id: 1,
      userId: 42,
      status: CartStatus.ORDERED,
      totalPrice: '199.90',
      invoice: null,
      items: [{ productId: 10, quantity: 2 }],
    };
    mockManager.findOne.mockResolvedValue(orderedCart);

    const result = await service.processPayment(1, {
      paymentMethod: 'CARD',
      paymentReference: 'pi_123',
    });

    expect(result.invoice.status).toBe('PAID');
    expect(result.invoice.totalItems).toBe(2);
    expect(mockQueryBuilder.execute).not.toHaveBeenCalled();
    expect(mockManager.query).not.toHaveBeenCalled();
  });
});
