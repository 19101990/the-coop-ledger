import { describe, expect, it, vi } from 'vitest';
import { NO_SESSION_MESSAGE, signedInFetch } from './signedInFetch';

const DATA_URL = 'https://example.supabase.co/rest/v1/sales?select=*';
const AUTH_URL = 'https://example.supabase.co/auth/v1/token';
const bearer = (token: string) => ({ headers: new Headers({ Authorization: `Bearer ${token}` }) });

const setup = () => {
  const send = vi.fn(async () => new Response('[]'));
  return { send, guarded: signedInFetch('public-key', send as unknown as typeof fetch) };
};

describe('signedInFetch', () => {
  it('refuses data requests that only carry the public key', async () => {
    const { send, guarded } = setup();
    const response = await guarded(DATA_URL, bearer('public-key'));
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ message: NO_SESSION_MESSAGE });
    expect(send).not.toHaveBeenCalled();
  });

  it('sends data requests made with a session', async () => {
    const { send, guarded } = setup();
    expect((await guarded(DATA_URL, bearer('user-token'))).status).toBe(200);
    expect(send).toHaveBeenCalledOnce();
  });

  it('never blocks signing in', async () => {
    const { send, guarded } = setup();
    await guarded(AUTH_URL, bearer('public-key'));
    expect(send).toHaveBeenCalledOnce();
  });
});
