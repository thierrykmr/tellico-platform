import {
  HealthCheckService,
  TypeOrmHealthIndicator,
} from '@nestjs/terminus';
import { Test, TestingModule } from '@nestjs/testing';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;
  let healthCheckService: { check: jest.Mock };
  let dbIndicator: { pingCheck: jest.Mock };

  beforeEach(async () => {
    healthCheckService = {
      check: jest.fn((indicators: Array<() => Promise<any>>) =>
        Promise.all(indicators.map((fn) => fn())).then(() => ({
          status: 'ok',
          details: { database: { status: 'up' } },
        })),
      ),
    };
    dbIndicator = {
      pingCheck: jest.fn().mockResolvedValue({ database: { status: 'up' } }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: HealthCheckService, useValue: healthCheckService },
        { provide: TypeOrmHealthIndicator, useValue: dbIndicator },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('returns ok on liveness probe', () => {
    const result = controller.liveness();
    expect(result.status).toBe('ok');
    expect(result.timestamp).toBeDefined();
  });

  it('pings database on readiness probe', async () => {
    const result = await controller.readiness();
    expect(dbIndicator.pingCheck).toHaveBeenCalledWith('database');
    expect(result.status).toBe('ok');
  });
});
