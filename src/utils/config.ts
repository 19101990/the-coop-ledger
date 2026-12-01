/** What is wrong with the Supabase settings, or null if they look usable. */
export const supabaseConfigProblem = (url: string | undefined, key: string | undefined): string | null => {
  if (!url?.trim()) return 'VITE_SUPABASE_URL is missing.';
  try {
    if (!/^https?:$/.test(new URL(url).protocol)) return 'VITE_SUPABASE_URL is not a web address.';
  } catch {
    return 'VITE_SUPABASE_URL is not a web address.';
  }
  if (!key?.trim()) return 'VITE_SUPABASE_ANON_KEY is missing.';
  return null;
};
