import { Test, TestingModule } from '@nestjs/testing';
import { CatalogResolver } from './catalog.resolver';
import { CatalogService } from './catalog.service';

describe('CatalogResolver', () => {
  let resolver: CatalogResolver;
  let catalogService: jest.Mocked<Partial<CatalogService>>;

  beforeEach(async () => {
    catalogService = {
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn().mockResolvedValue({ id: '1' } as any),
      search: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: '1' } as any),
      update: jest.fn().mockResolvedValue({ id: '1' } as any),
      deactivate: jest.fn().mockResolvedValue({ id: '1', isActive: false } as any),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CatalogResolver,
        { provide: CatalogService, useValue: catalogService },
      ],
    }).compile();

    resolver = module.get<CatalogResolver>(CatalogResolver);
  });

  it('delegates GraphQL products query with filters and pagination', async () => {
    await resolver.products({ category: 'smartphones' }, 10, 5);
    expect(catalogService.findAll).toHaveBeenCalledWith(
      { category: 'smartphones' },
      10,
      5,
    );
  });

  it('delegates createProduct mutation', async () => {
    const input = {
      title: 'Sneakers',
      slug: 'sneakers-pro',
      category: 'shoes',
      sellerId: 3,
      priceCents: 12000,
    };
    await resolver.createProduct(input);
    expect(catalogService.create).toHaveBeenCalledWith(input);
  });
});
