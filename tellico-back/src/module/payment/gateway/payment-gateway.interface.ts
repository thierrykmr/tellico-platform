export const PAYMENT_GATEWAY = 'PAYMENT_GATEWAY';

export interface ChargeRequest {
  amountCents: number;
  currency: string;
  paymentMethod: string;
  idempotencyKey: string;
  metadata?: Record<string, string | number>;
}

export interface ChargeResult {
  success: boolean;
  providerReference: string | null;
  failureReason?: string;
}

export interface RefundResult {
  success: boolean;
  providerReference: string | null;
  failureReason?: string;
}

export interface PaymentGateway {
  charge(request: ChargeRequest): Promise<ChargeResult>;
  refund(providerReference: string, amountCents: number): Promise<RefundResult>;
}
