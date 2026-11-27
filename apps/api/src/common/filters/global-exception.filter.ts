import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';

type LogLevel = 'error' | 'warn' | 'silent';

interface Translated {
  status: number;
  body: unknown;
  logLevel: LogLevel;
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('GlobalExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const { status, body, logLevel } = this.translate(exception);

    if (logLevel === 'error') {
      this.logger.error(
        JSON.stringify({
          method: req.method,
          path: req.path,
          status,
          name: exception instanceof Error ? exception.name : 'unknown',
          message: exception instanceof Error ? exception.message : String(exception),
          prismaCode: this.prismaCode(exception),
        }),
        exception instanceof Error ? exception.stack : undefined,
      );
    } else if (logLevel === 'warn') {
      this.logger.warn(
        JSON.stringify({
          method: req.method,
          path: req.path,
          status,
          prismaCode: this.prismaCode(exception),
        }),
      );
    }

    res.status(status).json(body);
  }

  private prismaCode(e: unknown): string | undefined {
    return e instanceof Prisma.PrismaClientKnownRequestError ? e.code : undefined;
  }

  private translate(exception: unknown): Translated {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      return {
        status,
        body: typeof response === 'string'
          ? { statusCode: status, message: response }
          : response,
        logLevel: status >= 500 ? 'error' : 'silent',
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return {
          status: HttpStatus.CONFLICT,
          body: { statusCode: 409, message: 'unique_violation' },
          logLevel: 'warn',
        };
      }
      if (exception.code === 'P2025') {
        return {
          status: HttpStatus.NOT_FOUND,
          body: { statusCode: 404, message: 'not_found' },
          logLevel: 'warn',
        };
      }
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { statusCode: 500, message: 'internal_server_error' },
      logLevel: 'error',
    };
  }
}
