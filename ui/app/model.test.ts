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

  it("shows non-zero amounts below 0.005 as <0.01 instead of €0.00 or extra decimals", () => {
    expect(m(0.0049)).toBe("<€0.01");
    expect(m(0.000123)).toBe("<€0.01");
    expect(m(4.2e-7)).toBe("<€0.01");
    expect(m(-0.0034)).toBe(">-€0.01");
  });

  it("formats negatives symmetrically and honors the currency argument", () => {
    expect(m(-1234.5)).toBe("-€1,235");
    expect(money(4227, "USD")).toBe("$4,227");
    expect(money(0.0034, "USD")).toBe("<$0.01");
  });
});
