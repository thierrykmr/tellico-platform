import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { MetricsService } from './metrics.service';

@Injectable()
export class HttpMetricsInterceptor implements NestInterceptor {
  constructor(private readonly metricsService: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const route = req?.route?.path || req?.path || 'unknown';

    // Avoid self-scraping noise on /metrics
    if (route === '/metrics') {
      return next.handle();
    }

    const startHrTime = process.hrtime.bigint();
    const record = (statusCode: number) => {
      const elapsedSeconds =
        Number(process.hrtime.bigint() - startHrTime) / 1e9;
      this.metricsService.observeHttpRequest(
        req?.method || 'UNKNOWN',
        route,
        statusCode,
        elapsedSeconds,
      );
    };

    return next.handle().pipe(
      tap({
        next: () => record(res?.statusCode || 200),
        error: (err) => record(err?.status || err?.getStatus?.() || 500),
      }),
    );
  }
}
