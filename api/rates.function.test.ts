const fetchMock = jest.fn();
globalThis.fetch = fetchMock;

const getSettings = jest.fn();
const getState = jest.fn();
const setState = jest.fn();
jest.mock("@dynatrace-sdk/client-app-settings-v2", () => ({
  appSettingsObjectsClient: { getEffectiveAppSettingsValues: (...a: unknown[]) => getSettings(...a) },
}));
jest.mock("@dynatrace-sdk/client-state", () => ({
  stateClient: { getAppState: (...a: unknown[]) => getState(...a), setAppState: (...a: unknown[]) => setState(...a) },
}));

import ratesFunction, { pickToday } from "./rates.function";

const URN = "urn:dtaccount:00000000-0000-4000-8000-000000000000";
const access = { items: [{ value: { clientId: "id", clientSecret: "secret", accountUrn: URN } }] };
const json = (body: unknown, ok = true, status = 200) => ({ ok, status, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
const cards = [
  { quoteNumber: "Q-1", currencyCode: "USD", capabilities: [
    { key: "FULLSTACK_MONITORING", price: "0.007", startTime: "2026-03-31T00:00:00Z", endTime: "2029-03-31T23:59:59Z" },
    { key: "OLD", price: "9", startTime: "2020-01-01T00:00:00Z", endTime: "2021-01-01T00:00:00Z" },
  ] },
  { quoteNumber: null, currencyCode: "USD", capabilities: [
    { key: "FULLSTACK_MONITORING", price: "0.5", startTime: "2026-04-01T00:00:00Z", endTime: "2026-04-01T23:59:59Z" },
    { key: "COMPUTE", price: "0.0007", startTime: "2026-03-31T00:00:00Z", endTime: "2026-03-31T23:59:59Z" },
  ] },
];

describe("rates.function", () => {
  it("reports missing configuration without calling out", async () => {
    getSettings.mockResolvedValue({ items: [{ value: { clientId: "", clientSecret: "", accountUrn: "" } }] });
    const r = await ratesFunction();
    expect(r).toMatchObject({ ok: false, configured: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("trims spaces around the saved values before using them", async () => {
    getSettings.mockResolvedValue({ items: [{ value: { clientId: " id ", clientSecret: "secret\n", accountUrn: ` ${URN} ` } }] });
    getState.mockRejectedValue(new Error("404"));
    fetchMock.mockResolvedValueOnce(json({ access_token: "tok" })).mockResolvedValueOnce(json(cards));
    await ratesFunction({ refresh: true });
    const body = (fetchMock.mock.calls[0] as [string, { body: string }])[1].body;
    expect(body).toContain("client_id=id&");
    expect(body).toContain("client_secret=secret&");
  });

  it("says so when the stored secret looks masked", async () => {
    getSettings.mockResolvedValue({ items: [{ value: { clientId: "id", clientSecret: "••••••••••", accountUrn: URN } }] });
    const r = await ratesFunction({ refresh: true });
    expect(r).toMatchObject({ ok: false, configured: true, error: expect.stringContaining("masked") });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("serves the cache when it is for the same account", async () => {
    getSettings.mockResolvedValue(access);
    getState.mockResolvedValue({ value: JSON.stringify({ account: URN, result: { ok: true, configured: true, prices: { A: 1 } } }) });
    const r = await ratesFunction();
    expect(r).toMatchObject({ ok: true, cached: true, prices: { A: 1 } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fetches a token and the rate card, then caches the result", async () => {
    getSettings.mockResolvedValue(access);
    getState.mockRejectedValue(new Error("404"));
    fetchMock.mockResolvedValueOnce(json({ access_token: "tok" })).mockResolvedValueOnce(json(cards));
    const r = await ratesFunction({ refresh: true });
    expect(r.ok).toBe(true);
    expect(r.prices?.FULLSTACK_MONITORING).toBe(0.007);
    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0] as [string, { body: string }];
    expect(tokenUrl).toBe("https://sso.dynatrace.com/sso/oauth2/token");
    expect(tokenInit.body).toContain("grant_type=client_credentials");
    expect(tokenInit.body).toContain("scope=account-uac-read");
    expect(tokenInit.body).toContain(`resource=${encodeURIComponent(URN)}`);
    expect(fetchMock.mock.calls[1][0]).toBe("https://api.dynatrace.com/sub/v1/accounts/00000000-0000-4000-8000-000000000000/rate-cards");
    expect(setState).toHaveBeenCalledTimes(1);
  });

  it("turns HTTP and network failures into an error result", async () => {
    getSettings.mockResolvedValue(access);
    fetchMock.mockResolvedValueOnce(json({ error: "invalid_request", error_description: "scope not allowed" }, false, 400));
    const failed = await ratesFunction({ refresh: true });
    expect(failed).toMatchObject({ ok: false, configured: true, error: expect.stringContaining("HTTP 400") });
    expect(failed.error).toContain("scope not allowed"); // the reason from Dynatrace is passed on
    expect(failed.error).toContain("secret 6 chars (unexpected format)"); // shape only, never the value
    expect(failed.error).not.toContain("secret123");
    fetchMock.mockRejectedValueOnce(new Error("host not allowed"));
    expect(await ratesFunction({ refresh: true })).toMatchObject({ ok: false, error: "host not allowed" });
  });

  it("prefers the quoted card and only prices entries valid today", () => {
    const r = pickToday(cards, "2026-04-01");
    expect(r.prices).toEqual({ FULLSTACK_MONITORING: 0.007 });
    expect(r.quote).toBe("Q-1");
  });
});
