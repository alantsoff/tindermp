import { ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let query: jest.Mock;
  let controller: HealthController;

  beforeEach(() => {
    jest.useFakeTimers();
    query = jest.fn();
    controller = new HealthController({ $queryRaw: query } as unknown as PrismaService);
  });

  afterEach(() => jest.useRealTimers());

  it('reports healthy after a database round trip and clears the timer', async () => {
    query.mockResolvedValue([{ '?column?': 1 }]);
    await expect(controller.getHealth()).resolves.toEqual({
      status: 'ok', service: 'match-api', timestamp: expect.any(String),
    });
    expect(query).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('returns a fixed diagnostic without exposing database details', async () => {
    query.mockRejectedValue(new Error('postgres://private:password@db.example'));
    const error = await controller.getHealth().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).getResponse()).toEqual({
      status: 'degraded', error: 'db_unavailable',
      timestamp: expect.any(String), service: 'match-api',
    });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('bounds a stalled database query to two seconds', async () => {
    query.mockReturnValue(new Promise(() => undefined));
    const pending = controller.getHealth().catch((err: unknown) => err);
    await jest.advanceTimersByTimeAsync(2000);
    const error = await pending;
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).getResponse()).toEqual({
      status: 'degraded', error: 'db_timeout',
      timestamp: expect.any(String), service: 'match-api',
    });
    expect(jest.getTimerCount()).toBe(0);
  });
});
