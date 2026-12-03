import { Injectable } from '@nestjs/common';
import {
  ChargeRequest,
  ChargeResult,
  PaymentGateway,
  RefundResult,
} from './payment-gateway.interface';

@Injectable()
export class MockPaymentGateway implements PaymentGateway {
  async charge(request: ChargeRequest): Promise<ChargeResult> {
    if (request.amountCents <= 0) {
      return {
        success: false,
        providerReference: null,
        failureReason: 'Payment amount must be greater than zero',
      };
    }

    return {
      success: true,
      providerReference: `mock_ch_${request.idempotencyKey.slice(0, 16)}`,
    };
  }

  async refund(
    providerReference: string,
    _amountCents: number,
  ): Promise<RefundResult> {
    return {
      success: true,
      providerReference: `mock_re_${providerReference}`,
    };
  }
}
