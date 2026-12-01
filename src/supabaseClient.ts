import { createClient } from '@supabase/supabase-js';
import { supabaseConfigProblem } from './utils/config';
import { signedInFetch } from './utils/signedInFetch';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** Set when the app can't run because its settings are missing; main.tsx then says so instead of a blank page. */
export const configProblem = supabaseConfigProblem(supabaseUrl, supabaseAnonKey);

// createClient throws on missing settings. The stand-ins are never used: the app isn't shown then.
export const supabase = createClient(configProblem ? 'http://localhost' : supabaseUrl, configProblem ? 'none' : supabaseAnonKey, {
  global: { fetch: signedInFetch(supabaseAnonKey) },
});