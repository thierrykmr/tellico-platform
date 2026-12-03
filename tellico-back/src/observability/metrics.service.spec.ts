import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  let service: MetricsService;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    service = new MetricsService();
  });

  it('records HTTP RED metrics and exposes Prometheus text output', async () => {
    service.observeHttpRequest('GET', '/api/v1/carts/active', 200, 0.042);
    service.incrementOrdersPlaced();
    service.incrementPaymentsProcessed('CAPTURED');

    const output = await service.getMetrics();
    expect(output).toContain('tellico_http_requests_total');
    expect(output).toContain('route="/api/v1/carts/active"');
    expect(output).toContain('tellico_http_request_duration_seconds_bucket');
    expect(output).toContain('tellico_orders_placed_total');
    expect(output).toContain('tellico_payments_processed_total');
    expect(output).toContain('status="CAPTURED"');
  });
});
