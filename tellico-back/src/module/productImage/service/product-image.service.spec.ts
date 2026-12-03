import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ProductImageService } from './product-image.service';
import { ProductImageEntity } from '../entities/productImage.entity';
import { ProductEntity } from '../../product/entities/product.entity';

describe('ProductImageService', () => {
  let service: ProductImageService;

  const mockRepo = () => ({
    findOne: jest.fn(),
    find: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductImageService,
        {
          provide: getRepositoryToken(ProductImageEntity),
          useValue: mockRepo(),
        },
        { provide: getRepositoryToken(ProductEntity), useValue: mockRepo() },
      ],
    }).compile();

    service = module.get<ProductImageService>(ProductImageService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
