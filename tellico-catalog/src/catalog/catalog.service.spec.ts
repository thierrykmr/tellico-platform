import { NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { CatalogService } from './catalog.service';
import { CatalogKafkaService } from './messaging/catalog-kafka.service';
import { CatalogProduct } from './schemas/product.schema';

describe('CatalogService', () => {
  let service: CatalogService;
  let productModel: any;
  let kafkaService: { publishProductUpserted: jest.Mock };

  beforeEach(async () => {
    productModel = {
      create: jest.fn(),
      find: jest.fn(),
      findById: jest.fn(),
      findByIdAndUpdate: jest.fn(),
    };
    kafkaService = {
      publishProductUpserted: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CatalogService,
        { provide: getModelToken(CatalogProduct.name), useValue: productModel },
        { provide: CatalogKafkaService, useValue: kafkaService },
      ],
    }).compile();

    service = module.get<CatalogService>(CatalogService);
  });

  it('creates a polymorphic product in MongoDB and publishes catalog.product.upserted', async () => {
    const doc = {
      _id: '507f1f77bcf86cd799439011',
      title: 'Tellico Phone X',
      slug: 'tellico-phone-x',
      category: 'smartphones',
      sellerId: 12,
      priceCents: 79900,
      currency: 'EUR',
      inStock: true,
      isActive: true,
      attributes: { ramGb: 12, storageGb: 256, fiveG: true },
    };
    productModel.create.mockResolvedValue(doc);

    const result = await service.create({
      title: 'Tellico Phone X',
      slug: 'tellico-phone-x',
      category: 'smartphones',
      sellerId: 12,
      priceCents: 79900,
      currency: 'eur',
      attributes: { ramGb: 12, storageGb: 256, fiveG: true },
    });

    expect(result).toBe(doc);
    expect(kafkaService.publishProductUpserted).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: '507f1f77bcf86cd799439011',
        priceCents: 79900,
        currency: 'EUR',
        attributes: { ramGb: 12, storageGb: 256, fiveG: true },
      }),
    );
  });

  it('throws NotFoundException when product id does not exist', async () => {
    productModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });

    await expect(service.findById('missing-id')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('updates stock status cleanly from inventory sync', async () => {
    const exec = jest.fn().mockResolvedValue({});
    productModel.findByIdAndUpdate.mockReturnValue({ exec });

    await service.syncStockStatus('507f1f77bcf86cd799439011', false);

    expect(productModel.findByIdAndUpdate).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439011',
      { $set: { inStock: false } },
    );
  });

  it('deduplicates and excludes self-reference when updating recommendations', async () => {
    const updatedDoc = {
      _id: 'prod-1',
      recommendedProductIds: ['prod-2', 'prod-3'],
    };
    productModel.findByIdAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue(updatedDoc),
    });

    const result = await service.updateRecommendations('prod-1', [
      'prod-1',
      'prod-2',
      'prod-2',
      'prod-3',
    ]);

    expect(result).toBe(updatedDoc);
    expect(productModel.findByIdAndUpdate).toHaveBeenCalledWith(
      'prod-1',
      { $set: { recommendedProductIds: ['prod-2', 'prod-3'] } },
      { new: true },
    );
  });
});
