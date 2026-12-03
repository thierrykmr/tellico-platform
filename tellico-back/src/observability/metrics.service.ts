import { Injectable } from '@nestjs/common';
import {
  Counter,
  Histogram,
  Registry,
  collectDefaultMetrics,
} from 'prom-client';

@Injectable()
export class MetricsService {
  private readonly registry: Registry;
  private readonly httpRequestsTotal: Counter<string>;
  private readonly httpRequestDurationSeconds: Histogram<string>;
  private readonly ordersPlacedTotal: Counter<string>;
  private readonly paymentsProcessedTotal: Counter<string>;

  constructor() {
    this.registry = new Registry();
    this.registry.setDefaultLabels({
      service: process.env.OTEL_SERVICE_NAME || 'tellico-core',
    });

    if (process.env.NODE_ENV !== 'test') {
      collectDefaultMetrics({ register: this.registry });
    }

    this.httpRequestsTotal = new Counter({
      name: 'tellico_http_requests_total',
      help: 'Total number of HTTP requests handled by Tellicoo Core',
      labelNames: ['method', 'route', 'status_code'],
      registers: [this.registry],
    });

    this.httpRequestDurationSeconds = new Histogram({
      name: 'tellico_http_request_duration_seconds',
      help: 'HTTP request duration in seconds',
      labelNames: ['method', 'route', 'status_code'],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
      registers: [this.registry],
    });

    this.ordersPlacedTotal = new Counter({
      name: 'tellico_orders_placed_total',
      help: 'Total number of orders placed successfully',
      registers: [this.registry],
    });

    this.paymentsProcessedTotal = new Counter({
      name: 'tellico_payments_processed_total',
      help: 'Total number of payments processed grouped by status',
      labelNames: ['status'],
      registers: [this.registry],
    });
  }

  observeHttpRequest(
    method: string,
    route: string,
    statusCode: number,
    durationSeconds: number,
  ): void {
    const labels = {
      method: method.toUpperCase(),
      route,
      status_code: String(statusCode),
    };
    this.httpRequestsTotal.inc(labels);
    this.httpRequestDurationSeconds.observe(labels, durationSeconds);
  }

  incrementOrdersPlaced(): void {
    this.ordersPlacedTotal.inc();
  }

  incrementPaymentsProcessed(status: string): void {
    this.paymentsProcessedTotal.inc({ status });
  }

  getContentType(): string {
    return this.registry.contentType;
  }

  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }
}
