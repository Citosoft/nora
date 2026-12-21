import type { CumulativeSpendMeter } from "@main/types/execution/turnSpend.types";

/** Spend shares can only be told apart after a known starting total: 0 for a fresh session, null when resuming one. */
export function createCumulativeSpendMeter(startingTotal: number | null, startingCurrency: string | null = null): CumulativeSpendMeter {
  let start = startingTotal;
  let startCurrency = startingCurrency;
  let latest: { total: number; currency: string } | null = null;
  return {
    observe(total, currency) {
      if (Number.isFinite(total) && total >= 0) latest = { total, currency: currency.toUpperCase() };
    },
    settle() {
      if (!latest) return undefined;
      const known = start !== null && latest.total >= start && (startCurrency === null || startCurrency === latest.currency);
      // A fresh session starts at zero in whatever currency the runtime reports first.
      const amount = known && start !== null ? latest.total - start : null;
      start = latest.total;
      startCurrency = latest.currency;
      const currency = latest.currency;
      latest = null;
      return amount !== null && /^[A-Z]{3}$/.test(currency) ? { amount, currency } : undefined;
    }
  };
}
