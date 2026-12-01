import { describe, expect, it } from 'vitest';
import { supabaseConfigProblem } from './config';

const URL = 'https://example.supabase.co';

describe('supabaseConfigProblem', () => {
  it('accepts a web address and a key', () => {
    expect(supabaseConfigProblem(URL, 'key')).toBeNull();
    expect(supabaseConfigProblem('http://127.0.0.1:54321', 'key')).toBeNull();
  });

  it('names the missing setting', () => {
    expect(supabaseConfigProblem(undefined, 'key')).toContain('VITE_SUPABASE_URL');
    expect(supabaseConfigProblem(' ', 'key')).toContain('VITE_SUPABASE_URL');
    expect(supabaseConfigProblem(URL, undefined)).toContain('VITE_SUPABASE_ANON_KEY');
    expect(supabaseConfigProblem(URL, '')).toContain('VITE_SUPABASE_ANON_KEY');
  });

  it('rejects something that is not a web address', () => {
    expect(supabaseConfigProblem('example', 'key')).toContain('not a web address');
    expect(supabaseConfigProblem('ftp://example.com', 'key')).toContain('not a web address');
  });
});
