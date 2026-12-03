import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, RouterModule } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { trace } from '@opentelemetry/api';
import { LoggerModule } from 'nestjs-pino';
import { dataSourceOptions } from './common/datasource';
import { DuplicateEntryException } from './common/http-filters';
import { ObservabilityModule } from './observability/observability.module';
import { MessagingModule } from './messaging/messaging.module';
import { AuthModule } from './module/auth/auth.module';
import { CartModule } from './module/cart/cart.module';
import { CartItemModule } from './module/cart_item/cart-item.module';
import { ProductModule } from './module/product/product.module';
import { ProductImageModule } from './module/productImage/product-image.module';
import { PaymentModule } from './module/payment/payment.module';
import { UserModule } from './module/user/user.module';

export const API_PREFIX = 'api/v1';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL || 'info',
        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            '*.password',
            '*.refreshToken',
          ],
          censor: '[REDACTED]',
        },
        customProps: () => {
          const activeSpan = trace.getActiveSpan();
          const spanContext = activeSpan?.spanContext();
          return spanContext
            ? {
                trace_id: spanContext.traceId,
                span_id: spanContext.spanId,
              }
            : {};
        },
        transport:
          process.env.NODE_ENV !== 'production'
            ? {
                target: 'pino-pretty',
                options: { singleLine: true },
              }
            : undefined,
      },
    }),
    ObservabilityModule,
    MessagingModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 100,
      },
    ]),
    TypeOrmModule.forRoot(dataSourceOptions),
    RouterModule.register([
      {
        path: API_PREFIX,
        children: [
          {
            path: 'users',
            module: UserModule,
          },
          {
            path: 'auth',
            module: AuthModule,
          },
          {
            path: 'products',
            module: ProductModule,
          },
          {
            path: 'product-images',
            module: ProductImageModule,
          },
          {
            path: 'cart-items',
            module: CartItemModule,
          },
          {
            path: 'carts',
            module: CartModule,
          },
          {
            path: 'payments',
            module: PaymentModule,
          },
        ],
      },
    ]),
    AuthModule,
    UserModule,
    ProductModule,
    ProductImageModule,
    CartItemModule,
    CartModule,
    PaymentModule,
    EventEmitterModule.forRoot(),
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: DuplicateEntryException,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
