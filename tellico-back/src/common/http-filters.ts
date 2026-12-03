import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

/**
 * Global HTTP exception filter: translates MySQL duplicate-key errors (errno 1062)
 * into HTTP 409 Conflict and logs unexpected errors via NestJS structured Logger.
 */
@Catch()
export class DuplicateEntryException implements ExceptionFilter {
  private readonly logger = new Logger(DuplicateEntryException.name);

  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.httpAdapterHost;
    const ctx = host.switchToHttp();
    const request = ctx.getRequest();

    // Handle MySQL duplicate key violation (ER_DUP_ENTRY)
    const dbError = exception as { errno?: number };
    if (dbError?.errno === 1062) {
      httpAdapter.reply(
        ctx.getResponse(),
        {
          statusCode: HttpStatus.CONFLICT,
          message: 'Entry already exists',
          timestamp: new Date().toISOString(),
          path: httpAdapter.getRequestUrl(request),
        },
        HttpStatus.CONFLICT,
      );
      return;
    }

    const isHttpException = exception instanceof HttpException;
    const httpStatus = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    // Log server errors with stack trace and client errors as warnings
    if (httpStatus >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `Unhandled exception on ${request?.method ?? 'UNKNOWN'} ${httpAdapter.getRequestUrl(request)}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    } else {
      this.logger.warn(
        `HTTP ${httpStatus} on ${request?.method ?? 'UNKNOWN'} ${httpAdapter.getRequestUrl(request)}`,
      );
    }

    const exceptionResponse = isHttpException ? exception.getResponse() : null;
    const message =
      typeof exceptionResponse === 'object' &&
      exceptionResponse !== null &&
      'message' in exceptionResponse
        ? (exceptionResponse as { message: unknown }).message
        : isHttpException
          ? exception.message
          : 'Internal server error';

    httpAdapter.reply(
      ctx.getResponse(),
      {
        statusCode: httpStatus,
        message,
        timestamp: new Date().toISOString(),
        path: httpAdapter.getRequestUrl(request),
      },
      httpStatus,
    );
  }
}
