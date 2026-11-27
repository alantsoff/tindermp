import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_TOKEN_KEY, matchAdminApi, setAdminToken } from './api';

describe('admin API error handling', () => {
  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    setAdminToken('existing-token');
  });

  afterEach(() => vi.unstubAllGlobals());

  function response(status: number, message: string | string[]) {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false, status, json: async () => ({ message }),
    }));
  }

  it('retains the existing token and reports a failed login accurately', async () => {
    response(401, 'invalid_credentials');
    await expect(matchAdminApi.login('123', 'wrong')).rejects.toThrow('invalid_credentials');
    expect(window.localStorage.getItem(ADMIN_TOKEN_KEY)).toBe('existing-token');
  });

  it('clears an expired token on an authenticated request', async () => {
    response(403, 'forbidden');
    await expect(matchAdminApi.me()).rejects.toThrow('admin_auth_required');
    expect(window.localStorage.getItem(ADMIN_TOKEN_KEY)).toBeNull();
  });

  it('preserves all validation messages', async () => {
    response(400, ['invalid telegramId', 'missing password']);
    await expect(matchAdminApi.login('', '')).rejects.toThrow('invalid telegramId, missing password');
  });

  it('reports the HTTP status when a proxy returns a non-JSON error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false, status: 502, json: async () => { throw new SyntaxError('invalid JSON'); },
    }));
    await expect(matchAdminApi.me()).rejects.toThrow('Request failed: 502');
  });
});
