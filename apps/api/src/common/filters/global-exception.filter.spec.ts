import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { GlobalExceptionFilter } from './global-exception.filter';

function makeHost(statusFn: jest.Mock, jsonFn: jest.Mock) {
  return {
    switchToHttp: () => ({
      getResponse: () => ({ status: statusFn, json: jsonFn }),
      getRequest: () => ({ method: 'GET', path: '/test', url: '/test?token=private' }),
    }),
  } as never;
}

describe('GlobalExceptionFilter', () => {
  let filter: GlobalExceptionFilter;
  let statusMock: jest.Mock;
  let jsonMock: jest.Mock;

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    filter = new GlobalExceptionFilter();
    jsonMock = jest.fn();
    statusMock = jest.fn().mockReturnValue({ json: jsonMock });
  });

  afterEach(() => jest.restoreAllMocks());

  it('passes HttpException through unchanged', () => {
    filter.catch(new HttpException('forbidden', HttpStatus.FORBIDDEN), makeHost(statusMock, jsonMock));
    expect(statusMock).toHaveBeenCalledWith(403);
    expect(jsonMock).toHaveBeenCalledWith({ statusCode: 403, message: 'forbidden' });
  });

  it('preserves structured validation errors', () => {
    const body = { statusCode: 400, message: ['invalid field'], error: 'Bad Request' };
    filter.catch(new HttpException(body, 400), makeHost(statusMock, jsonMock));
    expect(jsonMock).toHaveBeenCalledWith(body);
  });

  it('maps Prisma P2002 to 409', () => {
    const err = new Prisma.PrismaClientKnownRequestError('unique', {
      code: 'P2002',
      clientVersion: '0',
    });
    filter.catch(err, makeHost(statusMock, jsonMock));
    expect(statusMock).toHaveBeenCalledWith(409);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'unique_violation' }),
    );
  });

  it('maps Prisma P2025 to 404', () => {
    const err = new Prisma.PrismaClientKnownRequestError('not found', {
      code: 'P2025',
      clientVersion: '0',
    });
    filter.catch(err, makeHost(statusMock, jsonMock));
    expect(statusMock).toHaveBeenCalledWith(404);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'not_found' }),
    );
  });

  it('maps unknown errors to 500', () => {
    filter.catch(new Error('boom'), makeHost(statusMock, jsonMock));
    expect(statusMock).toHaveBeenCalledWith(500);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'internal_server_error' }),
    );
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      expect.not.stringContaining('token=private'),
      expect.any(String),
    );
  });
});
