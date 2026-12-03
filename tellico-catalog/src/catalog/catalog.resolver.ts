import { UseGuards } from '@nestjs/common';
import { Args, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { GqlJwtRolesGuard, GqlRoles } from '../auth/gql-jwt-roles.guard';
import { InternalApiKeyGuard } from '../auth/internal-api-key.guard';
import { CatalogService } from './catalog.service';
import {
  CreateProductInput,
  ProductFilterInput,
  UpdateProductInput,
} from './graphql/product.input';
import { ProductType } from './graphql/product.type';

@Resolver(() => ProductType)
export class CatalogResolver {
  constructor(private readonly catalogService: CatalogService) {}

  @Query(() => [ProductType], { name: 'products' })
  async products(
    @Args('filter', { nullable: true }) filter?: ProductFilterInput,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit = 20,
    @Args('offset', { type: () => Int, defaultValue: 0 }) offset = 0,
  ) {
    return this.catalogService.findAll(filter, limit, offset);
  }

  @Query(() => ProductType, { name: 'product' })
  async product(@Args('id', { type: () => ID }) id: string) {
    return this.catalogService.findById(id);
  }

  @Query(() => [ProductType], { name: 'searchProducts' })
  async searchProducts(
    @Args('query') query: string,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit = 20,
  ) {
    return this.catalogService.search(query, limit);
  }

  @UseGuards(GqlJwtRolesGuard)
  @GqlRoles('seller', 'admin')
  @Mutation(() => ProductType)
  async createProduct(@Args('input') input: CreateProductInput) {
    return this.catalogService.create(input);
  }

  @UseGuards(GqlJwtRolesGuard)
  @GqlRoles('seller', 'admin')
  @Mutation(() => ProductType)
  async updateProduct(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateProductInput,
  ) {
    return this.catalogService.update(id, input);
  }

  @UseGuards(GqlJwtRolesGuard)
  @GqlRoles('seller', 'admin')
  @Mutation(() => ProductType)
  async deactivateProduct(@Args('id', { type: () => ID }) id: string) {
    return this.catalogService.deactivate(id);
  }

  @Query(() => [ProductType], { name: 'recommendedProducts' })
  async recommendedProducts(@Args('id', { type: () => ID }) id: string) {
    return this.catalogService.findRecommendedProducts(id);
  }

  @UseGuards(InternalApiKeyGuard)
  @Mutation(() => ProductType)
  async updateProductRecommendations(
    @Args('id', { type: () => ID }) id: string,
    @Args('recommendedProductIds', { type: () => [ID] })
    recommendedProductIds: string[],
  ) {
    return this.catalogService.updateRecommendations(id, recommendedProductIds);
  }
}
