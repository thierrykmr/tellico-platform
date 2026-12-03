import { Field, InputType, Int } from '@nestjs/graphql';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';
import { GraphQLJSONObject } from 'graphql-type-json';

@InputType()
export class ProductImageInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  url: string;

  @Field({ defaultValue: '' })
  @IsString()
  @IsOptional()
  alt?: string;

  @Field({ defaultValue: false })
  @IsBoolean()
  @IsOptional()
  isMain?: boolean;
}

@InputType()
export class CreateProductInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  title: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  slug: string;

  @Field({ defaultValue: '' })
  @IsString()
  @IsOptional()
  description?: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  category: string;

  @Field(() => Int)
  @IsInt()
  @Min(1)
  sellerId: number;

  @Field(() => Int)
  @IsInt()
  @Min(0)
  priceCents: number;

  @Field({ defaultValue: 'EUR' })
  @IsString()
  @Length(3, 3)
  @IsOptional()
  currency?: string;

  @Field(() => [String], { defaultValue: [] })
  @IsArray()
  @IsOptional()
  tags?: string[];

  @Field(() => GraphQLJSONObject, { nullable: true })
  @IsObject()
  @IsOptional()
  attributes?: Record<string, unknown>;

  @Field(() => [ProductImageInput], { defaultValue: [] })
  @IsArray()
  @IsOptional()
  images?: ProductImageInput[];
}

@InputType()
export class UpdateProductInput {
  @Field({ nullable: true })
  @IsString()
  @IsOptional()
  title?: string;

  @Field({ nullable: true })
  @IsString()
  @IsOptional()
  description?: string;

  @Field({ nullable: true })
  @IsString()
  @IsOptional()
  category?: string;

  @Field(() => Int, { nullable: true })
  @IsInt()
  @Min(0)
  @IsOptional()
  priceCents?: number;

  @Field({ nullable: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @Field(() => [String], { nullable: true })
  @IsArray()
  @IsOptional()
  tags?: string[];

  @Field(() => GraphQLJSONObject, { nullable: true })
  @IsObject()
  @IsOptional()
  attributes?: Record<string, unknown>;
}

@InputType()
export class ProductFilterInput {
  @Field({ nullable: true })
  @IsString()
  @IsOptional()
  category?: string;

  @Field({ nullable: true })
  @IsBoolean()
  @IsOptional()
  inStockOnly?: boolean;

  @Field(() => Int, { nullable: true })
  @IsInt()
  @Min(0)
  @IsOptional()
  minPriceCents?: number;

  @Field(() => Int, { nullable: true })
  @IsInt()
  @Min(0)
  @IsOptional()
  maxPriceCents?: number;
}
