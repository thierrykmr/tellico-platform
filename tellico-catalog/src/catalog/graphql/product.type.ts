import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { GraphQLJSONObject } from 'graphql-type-json';

@ObjectType()
export class ProductImageType {
  @Field()
  url: string;

  @Field()
  alt: string;

  @Field()
  isMain: boolean;
}

@ObjectType()
export class ProductType {
  @Field(() => ID)
  id: string;

  @Field()
  title: string;

  @Field()
  slug: string;

  @Field()
  description: string;

  @Field()
  category: string;

  @Field(() => Int)
  sellerId: number;

  @Field(() => Int)
  priceCents: number;

  @Field()
  currency: string;

  @Field()
  inStock: boolean;

  @Field()
  isActive: boolean;

  @Field(() => [String])
  tags: string[];

  @Field(() => GraphQLJSONObject)
  attributes: Record<string, unknown>;

  @Field(() => [ProductImageType])
  images: ProductImageType[];

  @Field(() => [String])
  recommendedProductIds: string[];
}
