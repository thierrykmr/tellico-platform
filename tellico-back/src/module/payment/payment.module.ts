import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CartEntity } from '../cart/entities/cart.entity';
import { InvoiceEntity } from '../invoice/entities/invoice.entity';
import { PaymentController } from './controller/payment.controller';
import { PaymentEntity } from './entities/payment.entity';
import { MockPaymentGateway } from './gateway/mock-payment.gateway';
import { PAYMENT_GATEWAY } from './gateway/payment-gateway.interface';
import { PaymentService } from './service/payment.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentEntity, CartEntity, InvoiceEntity]),
  ],
  controllers: [PaymentController],
  providers: [
    PaymentService,
    {
      provide: PAYMENT_GATEWAY,
      useClass: MockPaymentGateway,
    },
  ],
  exports: [PaymentService],
})
export class PaymentModule {}
