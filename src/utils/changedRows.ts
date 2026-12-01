/**
 * Throws if an update or delete changed nothing. Supabase reports success for 0 rows, for example when
 * the entry no longer exists or the account may not change it. The query must end in `.select('id')`.
 */
export const requireChanged = (rows: unknown[] | null): void => {
  if (!rows || rows.length === 0) {
    throw new Error('nothing was changed. The entry may have been deleted on another device, or this account may not be allowed to change it.');
  }
};
