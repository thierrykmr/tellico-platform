import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';
import {
  CreateProductInput,
  ProductFilterInput,
  UpdateProductInput,
} from './graphql/product.input';
import { CatalogKafkaService } from './messaging/catalog-kafka.service';
import {
  CatalogProduct,
  CatalogProductDocument,
} from './schemas/product.schema';

@Injectable()
export class CatalogService {
  constructor(
    @InjectModel(CatalogProduct.name)
    private readonly productModel: Model<CatalogProductDocument>,
    private readonly kafkaService: CatalogKafkaService,
  ) {}

  async create(input: CreateProductInput): Promise<CatalogProductDocument> {
    const created = await this.productModel.create({
      ...input,
      currency: (input.currency ?? 'EUR').toUpperCase(),
      inStock: true,
      isActive: true,
    });

    await this.emitProductUpserted(created);
    return created;
  }

  async findAll(
    filter?: ProductFilterInput,
    limit = 20,
    offset = 0,
  ): Promise<CatalogProductDocument[]> {
    const query: FilterQuery<CatalogProductDocument> = { isActive: true };

    if (filter?.category) {
      query.category = filter.category;
    }
    if (filter?.inStockOnly) {
      query.inStock = true;
    }
    if (
      filter?.minPriceCents !== undefined ||
      filter?.maxPriceCents !== undefined
    ) {
      query.priceCents = {};
      if (filter.minPriceCents !== undefined) {
        query.priceCents.$gte = filter.minPriceCents;
      }
      if (filter.maxPriceCents !== undefined) {
        query.priceCents.$lte = filter.maxPriceCents;
      }
    }

    const safeLimit = Math.min(Math.max(limit, 1), 100);
    return this.productModel
      .find(query)
      .sort({ createdAt: -1 })
      .skip(Math.max(offset, 0))
      .limit(safeLimit)
      .exec();
  }

  async findById(id: string): Promise<CatalogProductDocument> {
    const product = await this.productModel.findById(id).exec();
    if (!product) {
      throw new NotFoundException(`Product ${id} not found`);
    }
    return product;
  }

  async search(queryText: string, limit = 20): Promise<CatalogProductDocument[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    return this.productModel
      .find({
        isActive: true,
        $text: { $search: queryText },
      })
      .limit(safeLimit)
      .exec();
  }

  async update(
    id: string,
    input: UpdateProductInput,
  ): Promise<CatalogProductDocument> {
    const updated = await this.productModel
      .findByIdAndUpdate(id, { $set: input }, { new: true })
      .exec();

    if (!updated) {
      throw new NotFoundException(`Product ${id} not found`);
    }

    await this.emitProductUpserted(updated);
    return updated;
  }

  async deactivate(id: string): Promise<CatalogProductDocument> {
    return this.update(id, { isActive: false });
  }

  async syncStockStatus(productId: string, inStock: boolean): Promise<void> {
    await this.productModel
      .findByIdAndUpdate(productId, { $set: { inStock } })
      .exec();
  }

  async updateRecommendations(
    productId: string,
    recommendedProductIds: string[],
  ): Promise<CatalogProductDocument> {
    const uniqueIds = Array.from(new Set(recommendedProductIds)).filter(
      (recId) => recId !== productId,
    );
    const updated = await this.productModel
      .findByIdAndUpdate(
        productId,
        { $set: { recommendedProductIds: uniqueIds } },
        { new: true },
      )
      .exec();

    if (!updated) {
      throw new NotFoundException(`Product ${productId} not found`);
    }
    return updated;
  }

  async findRecommendedProducts(
    productId: string,
  ): Promise<CatalogProductDocument[]> {
    const product = await this.findById(productId);
    if (
      !product.recommendedProductIds ||
      product.recommendedProductIds.length === 0
    ) {
      return [];
    }

    return this.productModel
      .find({
        _id: { $in: product.recommendedProductIds },
        isActive: true,
      })
      .exec();
  }

  private async emitProductUpserted(
    product: CatalogProductDocument,
  ): Promise<void> {
    await this.kafkaService.publishProductUpserted({
      productId: String(product._id ?? (product as unknown as { id: string }).id),
      sellerId: product.sellerId,
      title: product.title,
      category: product.category,
      priceCents: product.priceCents,
      currency: product.currency,
      isActive: product.isActive,
      attributes: product.attributes ?? {},
      updatedAt: new Date().toISOString(),
    });
  }
}
