import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export type CatalogProductDocument = HydratedDocument<CatalogProduct>;

@Schema({ _id: false })
export class ProductImageSubdoc {
  @Prop({ required: true })
  url: string;

  @Prop({ default: '' })
  alt: string;

  @Prop({ default: false })
  isMain: boolean;
}

@Schema({ collection: 'products', timestamps: true })
export class CatalogProduct {
  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  slug: string;

  @Prop({ default: '' })
  description: string;

  @Prop({ required: true, index: true })
  category: string;

  @Prop({ required: true, index: true })
  sellerId: number;

  @Prop({ required: true, min: 0 })
  priceCents: number;

  @Prop({ default: 'EUR', uppercase: true })
  currency: string;

  @Prop({ default: true, index: true })
  inStock: boolean;

  @Prop({ default: true, index: true })
  isActive: boolean;

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  attributes: Record<string, unknown>;

  @Prop({ type: [ProductImageSubdoc], default: [] })
  images: ProductImageSubdoc[];

  @Prop({ type: [String], default: [] })
  recommendedProductIds: string[];
}

export const CatalogProductSchema =
  SchemaFactory.createForClass(CatalogProduct);

CatalogProductSchema.index({
  title: 'text',
  description: 'text',
  category: 'text',
  tags: 'text',
});
