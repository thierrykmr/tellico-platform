import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CatalogResolver } from './catalog.resolver';
import { CatalogService } from './catalog.service';
import { CatalogKafkaService } from './messaging/catalog-kafka.service';
import {
  CatalogProduct,
  CatalogProductSchema,
} from './schemas/product.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CatalogProduct.name, schema: CatalogProductSchema },
    ]),
  ],
  providers: [CatalogService, CatalogResolver, CatalogKafkaService],
  exports: [CatalogService],
})
export class CatalogModule {}
