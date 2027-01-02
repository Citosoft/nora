/** One argument for a POSIX shell, whatever it contains. */
export const shellQuote = (value: string): string => `'${value.replace(/'/g, `'"'"'`)}'`;
