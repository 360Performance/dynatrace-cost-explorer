/// <reference types="jest" />
import { money } from "./model";

const m = (x: number) => money(x, "EUR");

describe("money", () => {
  it("drops decimals at or above 100", () => {
    expect(m(4227)).toBe("€4,227");
    expect(m(232)).toBe("€232");
    expect(m(100)).toBe("€100");
  });

  it("uses two decimals from 0.005 up to 100", () => {
    expect(m(99.99)).toBe("€99.99");
    expect(m(57.36)).toBe("€57.36");
    expect(m(2.45)).toBe("€2.45");
    expect(m(0.01)).toBe("€0.01");
    expect(m(0.005)).toBe("€0.01"); // boundary: half-expand rounds up at two decimals
  });

  it("keeps exact zero at two decimals", () => {
    expect(m(0)).toBe("€0.00");
  });

  it("shows up to three significant digits below 0.005 instead of collapsing to €0.00", () => {
    expect(m(0.0049)).toBe("€0.0049");
    expect(m(0.0034)).toBe("€0.0034");
    expect(m(0.000123)).toBe("€0.000123");
    expect(m(4.2e-7)).toBe("€0.00000042");
  });

  it("keeps every non-zero amount distinguishable and never renders €0.00 for non-zero", () => {
    const tiny = [0.0049, 0.0034, 0.002, 0.001, 0.0005, 0.0001, 0.00001, 1e-6];
    const seen = new Set(tiny.map(m));
    expect(seen.size).toBe(tiny.length);
    for (const t of tiny) expect(m(t)).not.toBe("€0.00");
  });

  it("formats negatives symmetrically and honors the currency argument", () => {
    expect(m(-0.0034)).toBe("-€0.0034");
    expect(m(-1234.5)).toBe("-€1,235");
    expect(money(4227, "USD")).toBe("$4,227");
    expect(money(0.0034, "USD")).toBe("$0.0034");
  });
});
