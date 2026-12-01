export const NO_SESSION_MESSAGE = 'your sign-in could not be confirmed. Check your connection, or sign in again.';

/**
 * `fetch` for the Supabase client that refuses data requests made without a session. When the session
 * can't be refreshed, Supabase falls back to the public key; row-level security then answers reads with
 * no rows and no error, which looks like real zeros. Only live mode asks for data, so a data request
 * with just the public key always means the session was lost.
 */
export const signedInFetch =
  (publicKey: string, send: typeof fetch = (...args) => fetch(...args)): typeof fetch =>
  async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const authorization = new Headers(init?.headers).get('Authorization');
    if (url.includes('/rest/v1/') && authorization === `Bearer ${publicKey}`) {
      return new Response(JSON.stringify({ message: NO_SESSION_MESSAGE, code: 'NO_SESSION' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return send(input, init);
  };
