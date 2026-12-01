/**
 * Amount typed by hand: "6", "6,5", "6,50" or "6.50". Null for anything else, including an empty field,
 * negatives and more than two decimals ("1.234" could mean 1234 or 1,23), so it's never guessed.
 */
export const parseMoney = (text: string): number | null => {
  const clean = text.trim();
  if (!/^(\d+([.,]\d{0,2})?|[.,]\d{1,2})$/.test(clean)) return null;
  return Number(clean.replace(',', '.'));
};

/** Amount as shown in an input: "6,50" (comma, like the rest of the app). */
export const toMoneyInput = (n: number): string => n.toFixed(2).replace('.', ',');
