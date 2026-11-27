import {
  Controller,
  Get,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../../prisma/prisma.service';

@Controller('match-api/health')
@SkipThrottle()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async getHealth(): Promise<{ status: string; timestamp: string; service: string }> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise<never>((_, reject) =>
          timer = setTimeout(() => {
            timedOut = true;
            reject(new Error('db_timeout'));
          }, 2000),
        ),
      ]);
    } catch {
      throw new ServiceUnavailableException({
        status: 'degraded',
        error: timedOut ? 'db_timeout' : 'db_unavailable',
        timestamp: new Date().toISOString(),
        service: 'match-api',
      });
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'match-api',
    };
  }
}
