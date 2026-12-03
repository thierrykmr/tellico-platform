import { Test, TestingModule } from '@nestjs/testing';
import { ProductImageController } from './product-image.controller';
import { ProductImageService } from '../service/product-image.service';

describe('ProductImageController', () => {
  let controller: ProductImageController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductImageController],
      providers: [
        {
          provide: ProductImageService,
          useValue: {
            create: jest.fn(),
            findAllByProduct: jest.fn().mockResolvedValue([]),
            getMainImage: jest.fn(),
            getOldestImage: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
            setAsMain: jest.fn(),
            remove: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<ProductImageController>(ProductImageController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
