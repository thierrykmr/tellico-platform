import { Controller, Get, Res } from '@nestjs/common';
import { Response } from 'express';
import { Registry, collectDefaultMetrics } from 'prom-client';

@Controller()
export class ObservabilityController {
  private readonly registry: Registry;

  constructor() {
    this.registry = new Registry();
    this.registry.setDefaultLabels({ service: 'tellico-catalog' });
    if (process.env.NODE_ENV !== 'test') {
      collectDefaultMetrics({ register: this.registry });
    }
  }

  @Get('health/live')
  liveness(): { status: string; service: string; timestamp: string } {
    return {
      status: 'ok',
      service: 'tellico-catalog',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('metrics')
  async metrics(@Res() res: Response): Promise<void> {
    res.setHeader('Content-Type', this.registry.contentType);
    res.send(await this.registry.metrics());
  }
}
