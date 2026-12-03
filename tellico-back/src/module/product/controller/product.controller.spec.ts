import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ProductController } from './product.controller';
import { ProductService } from '../service/product.service';

describe('ProductController', () => {
  let controller: ProductController;
  let productService: jest.Mocked<Partial<ProductService>>;

  beforeEach(async () => {
    productService = {
      search: jest.fn().mockResolvedValue([]),
      findAllActive: jest.fn().mockResolvedValue([]),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductController],
      providers: [{ provide: ProductService, useValue: productService }],
    }).compile();

    controller = module.get<ProductController>(ProductController);
  });

  it('throws BadRequestException when search query is missing', async () => {
    await expect(
      controller.search('', 'false', { user: { sub: 1 } as any }),
    ).rejects.toThrow(BadRequestException);
  });

  it('filters by userId only when myProducts is true', async () => {
    await controller.search('laptop', 'true', { user: { sub: 7 } as any });
    expect(productService.search).toHaveBeenCalledWith('laptop', 7);

    await controller.search('laptop', 'false', { user: { sub: 7 } as any });
    expect(productService.search).toHaveBeenCalledWith('laptop', undefined);
  });
});
