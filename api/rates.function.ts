import { appSettingsObjectsClient } from "@dynatrace-sdk/client-app-settings-v2";
import { stateClient } from "@dynatrace-sdk/client-state";

/**
 * Reads the account's rate card from the Account Management API and returns the price per capability valid today.
 *
 * The OAuth client comes from the app settings (schema rate-card-access); its secret is only readable here, in the
 * app's own backend function. The result is cached in app state so most calls never leave the tenant.
 * Needs the hosts sso.dynatrace.com and api.dynatrace.com under Settings > General > External requests.
 */
const SCHEMA_ID = "rate-card-access";
const CACHE_KEY = "rate-card-v1";
const CACHE_HOURS = 6;
const SSO_URL = "https://sso.dynatrace.com/sso/oauth2/token";
const API_URL = "https://api.dynatrace.com";

interface Access {
  clientId: string;
  clientSecret: string;
  accountUrn: string;
}

export interface RatesResult {
  /** false when the settings are missing or the call failed; `error` says why */
  ok: boolean;
  configured: boolean;
  error?: string;
  currency?: string;
  quote?: string;
  fetchedAt?: string;
  cached?: boolean;
  /** price per unit by rate card capability key */
  prices?: Record<string, number>;
}

interface RateCardCapability {
  key: string;
  price: string;
  startTime: string;
  endTime: string;
}
interface RateCard {
  quoteNumber?: string | null;
  currencyCode: string;
  capabilities: RateCardCapability[];
}

async function readAccess(): Promise<Access | undefined> {
  const res = await appSettingsObjectsClient.getEffectiveAppSettingsValues({ schemaId: SCHEMA_ID });
  const v = res.items[0]?.value as Partial<Access> | undefined;
  // copy and paste often adds spaces or a line break; the token endpoint answers any such mistake with a bare HTTP 400
  const clientId = v?.clientId?.trim();
  const clientSecret = v?.clientSecret?.trim();
  const accountUrn = v?.accountUrn?.trim();
  if (!clientId || !clientSecret || !accountUrn) return undefined;
  if (/^[*•●·\u2022-]+$/.test(clientSecret)) {
    throw new Error("The stored client secret looks masked, not real. Open the settings and enter the secret again.");
  }
  return { clientId, clientSecret, accountUrn };
}

/** The error part of a failed response, so the UI can say why (e.g. invalid scope, wrong client). Never contains our secret. */
async function errorBody(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 300);
  } catch {
    return "";
  }
}

/** Length and format of the saved values, never the values: shows e.g. a truncated secret or a wrong client ID. */
export function describe(a: Access): string {
  const secretOk = /^dt0s02\.[A-Z0-9]{8}\.[A-Z0-9]{64}$/.test(a.clientSecret);
  const idOk = /^dt0s02\.[A-Z0-9]{8}$/.test(a.clientId);
  const urnOk = /^urn:dtaccount:[0-9a-fA-F-]{36}$/.test(a.accountUrn);
  return `client id ${a.clientId.length} chars${idOk ? "" : " (unexpected format)"}, secret ${a.clientSecret.length} chars${secretOk ? " (format ok)" : " (unexpected format)"}, account URN ${urnOk ? "format ok" : "unexpected format"}`;
}

const form = (o: Record<string, string>): string =>
  Object.entries(o)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");

async function fetchRates(a: Access): Promise<RatesResult> {
  const tokenRes = await fetch(SSO_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({
      grant_type: "client_credentials",
      client_id: a.clientId,
      client_secret: a.clientSecret,
      scope: "account-uac-read",
      resource: a.accountUrn,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`Token request failed: HTTP ${tokenRes.status} ${await errorBody(tokenRes)} (received: ${describe(a)})`.replace(/\s+/g, " "));
  }
  const { access_token: token } = (await tokenRes.json()) as { access_token: string };

  const account = a.accountUrn.split(":").pop() ?? "";
  const cardsRes = await fetch(`${API_URL}/sub/v1/accounts/${account}/rate-cards`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (!cardsRes.ok) throw new Error(`Rate card request failed: HTTP ${cardsRes.status} ${await errorBody(cardsRes)}`.trim());
  const cards = (await cardsRes.json()) as RateCard[];
  return pickToday(cards, new Date().toISOString().slice(0, 10));
}

/** For each capability the entry valid on `day`; cards with a quote number and a later start win. */
export function pickToday(cards: RateCard[], day: string): RatesResult {
  const best = new Map<string, { price: number; start: string; quoted: boolean; quote?: string }>();
  for (const card of cards) {
    for (const c of card.capabilities) {
      if (c.startTime.slice(0, 10) > day || c.endTime.slice(0, 10) < day) continue;
      const cand = { price: Number(c.price), start: c.startTime, quoted: !!card.quoteNumber, quote: card.quoteNumber ?? undefined };
      const cur = best.get(c.key);
      const better = !cur || (cand.quoted !== cur.quoted ? cand.quoted : cand.start > cur.start);
      if (better) best.set(c.key, cand);
    }
  }
  const prices: Record<string, number> = {};
  let quote: string | undefined;
  for (const [k, v] of best) {
    prices[k] = v.price;
    quote ??= v.quote;
  }
  return { ok: true, configured: true, currency: cards[0]?.currencyCode, quote, fetchedAt: new Date().toISOString(), prices };
}

async function readCache(account: string): Promise<RatesResult | undefined> {
  try {
    const s = await stateClient.getAppState({ key: CACHE_KEY });
    const c = JSON.parse(s.value) as { account: string; result: RatesResult };
    return c.account === account ? { ...c.result, cached: true } : undefined;
  } catch {
    return undefined; // no cache yet
  }
}

async function writeCache(account: string, result: RatesResult): Promise<void> {
  try {
    await stateClient.setAppState({
      key: CACHE_KEY,
      body: { value: JSON.stringify({ account, result }), validUntilTime: new Date(Date.now() + CACHE_HOURS * 3_600_000).toISOString() },
    });
  } catch (e) {
    console.warn("could not cache the rate card", e instanceof Error ? e.message : e);
  }
}

export default async function (payload: unknown = undefined): Promise<RatesResult> {
  const refresh = (payload as { refresh?: boolean } | undefined)?.refresh === true;
  try {
    const access = await readAccess();
    if (!access) return { ok: false, configured: false, error: "Rate card access is not configured yet." };
    if (!refresh) {
      const cached = await readCache(access.accountUrn);
      if (cached) return cached;
    }
    const result = await fetchRates(access);
    await writeCache(access.accountUrn, result);
    return result;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("rate card fetch failed:", msg);
    return { ok: false, configured: true, error: msg };
  }
}
