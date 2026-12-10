import { useMemo, useState } from "react";
import { useAppFunction } from "@dynatrace-sdk/react-hooks";
import { FEATURES, type Rate } from "./features";

/** Result of the backend function api/rates.function.ts */
interface RatesResult {
  ok: boolean;
  configured: boolean;
  error?: string;
  currency?: string;
  quote?: string;
  fetchedAt?: string;
  cached?: boolean;
  prices?: Record<string, number>;
}

export interface Prices {
  /** every feature with its price per unit; the price is 0 while the rate card is not available */
  rates: Rate[];
  currency: string;
  loading: boolean;
  /** true when the rate card was read, so costs can be shown; otherwise the app shows usage only */
  live: boolean;
  /** one line for the header */
  label: string;
  /** why the rate card is not in use (not configured, request failed) */
  problem?: string;
  /** credentials are saved but the rate card could not be read */
  configured: boolean;
  refresh: () => void;
}

export function usePrices(): Prices {
  const [nonce, setNonce] = useState(0);
  const fn = useAppFunction<RatesResult>({
    name: "rates",
    data: nonce > 0 ? { refresh: true, nonce } : {},
    responseType: "json",
  });

  return useMemo(() => {
    const res = fn.data;
    const base = { loading: fn.isLoading && !res, refresh: () => setNonce((n) => n + 1) };
    if (res?.ok && res.prices) {
      const live = res.prices;
      return {
        ...base,
        rates: FEATURES.map((f) => ({ ...f, rate: live[f.capability] ?? 0 })),
        currency: res.currency ?? "USD",
        live: true,
        configured: true,
        label: `Rate card${res.quote ? ` ${res.quote}` : ""} last fetched ${new Date(res.fetchedAt ?? Date.now()).toLocaleString()}`,
      };
    }
    return {
      ...base,
      rates: FEATURES.map((f) => ({ ...f, rate: 0 })),
      currency: "USD",
      live: false,
      configured: res?.configured ?? false,
      problem: res?.error ?? (fn.error ? fn.error.message : undefined),
      label: "Rate card not available: showing usage only",
    };
  }, [fn.data, fn.error, fn.isLoading]);
}
