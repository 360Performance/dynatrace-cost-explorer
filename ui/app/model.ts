export type Dim = "both" | "cc" | "pr";

export interface Row {
  day: string; // yyyy-mm-dd (UTC)
  feature: string;
  unit: string;
  cc: string;
  pr: string;
  dim: Dim;
  usage: number;
  cost: number;
}

export interface Filters {
  cc: Set<string>;
  pr: Set<string>;
  feature: Set<string>;
}

export const NOT_SPLIT = "(not split)";

export function emptyFilters(): Filters {
  return { cc: new Set(), pr: new Set(), feature: new Set() };
}

export function parseRows(records: readonly (Record<string, unknown> | null)[]): Row[] {
  const out: Row[] = [];
  for (const r of records) {
    if (!r) continue;
    const dim = r.dim === "cc" || r.dim === "pr" ? r.dim : "both";
    out.push({
      day: String(r.day).slice(0, 10),
      feature: String(r.feature),
      unit: typeof r.unit === "string" ? r.unit : "",
      cc: String(r.cc),
      pr: String(r.pr),
      dim,
      usage: Number(r.usage) || 0,
      cost: Number(r.cost) || 0,
    });
  }
  return out;
}

export type View = "cc" | "pr";

/** Rows that belong to one dimension view: both + the dimension's own split rows. */
function inView(r: Row, view: View): boolean {
  return r.dim === "both" || r.dim === view;
}

export interface Selection {
  /** which dimension the totals are based on */
  view: View;
  /** cost center + product selected together: split-only rows can't satisfy both and are left out */
  combined: boolean;
}

export function selection(f: Filters): Selection {
  return { view: f.pr.size > 0 && f.cc.size === 0 ? "pr" : "cc", combined: f.cc.size > 0 && f.pr.size > 0 };
}

/** Rows passing the filters; `skip` leaves one filter out so a breakdown keeps showing its alternatives. */
export function filterRows(rows: Row[], f: Filters, view: View, skip?: keyof Filters): Row[] {
  return rows.filter((r) => {
    if (!inView(r, view)) return false;
    if (skip !== "feature" && f.feature.size && !f.feature.has(r.feature)) return false;
    if (skip !== "cc" && f.cc.size && !(r.dim !== "pr" && f.cc.has(r.cc))) return false;
    if (skip !== "pr" && f.pr.size && !(r.dim !== "cc" && f.pr.has(r.pr))) return false;
    return true;
  });
}

export function sumBy<T>(rows: T[], key: (r: T) => string, val: (r: T) => number): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + val(r));
  return m;
}

export function ranked(m: Map<string, number>, limit = Infinity): [string, number][] {
  return [...m.entries()].filter((e) => e[1] > 0.00005).sort((a, b) => b[1] - a[1]).slice(0, limit);
}

// ---------- dates (all UTC, yyyy-mm-dd) ----------
const DAY = 86_400_000;
export const toDay = (d: Date): string => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number): string => toDay(new Date(Date.parse(day + "T00:00:00Z") + n * DAY));
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY);

export interface RangePreset {
  label: string;
  /** first and last day, inclusive */
  from: string;
  to: string;
}

/**
 * Timeframes offered by the date picker, all in whole days (UTC). "This ..." periods run up to today, so averages per day
 * are not diluted by days that have not happened yet.
 */
export function rangePresets(today: string): RangePreset[] {
  const d = new Date(today + "T00:00:00Z");
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const day = (yy: number, mm: number, dd: number): string => toDay(new Date(Date.UTC(yy, mm, dd)));
  const monday = bucket(today, "week");
  const qStart = Math.floor(m / 3) * 3;
  const last = (n: number): RangePreset => ({ label: `Last ${n} days`, from: addDays(today, -(n - 1)), to: today });
  return [
    last(7),
    last(14),
    last(30),
    last(90),
    { label: "This week", from: monday, to: today },
    { label: "Last week", from: addDays(monday, -7), to: addDays(monday, -1) },
    { label: "This month", from: day(y, m, 1), to: today },
    { label: "Last month", from: day(y, m - 1, 1), to: day(y, m, 0) },
    { label: "This quarter", from: day(y, qStart, 1), to: today },
    { label: "Last quarter", from: day(y, qStart - 3, 1), to: day(y, qStart, 0) },
    { label: "Last 12 months", from: day(y, m - 11, 1), to: today },
    { label: "Year to date", from: day(y, 0, 1), to: today },
    { label: "Last year", from: day(y - 1, 0, 1), to: day(y - 1, 11, 31) },
  ];
}

export type Granularity = "day" | "week" | "month";

export function bucket(day: string, g: Granularity): string {
  if (g === "day") return day;
  if (g === "month") return day.slice(0, 7) + "-01";
  const wd = (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7; // Monday start
  return addDays(day, -wd);
}

export function bucketEnd(start: string, g: Granularity): string {
  if (g === "day") return addDays(start, 1);
  if (g === "week") return addDays(start, 7);
  const d = new Date(start + "T00:00:00Z");
  return toDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)));
}

/** The period of equal length directly before [from, to] (inclusive days). */
export function previousPeriod(from: string, to: string): { from: string; to: string } {
  const len = daysBetween(from, to) + 1;
  return { from: addDays(from, -len), to: addDays(from, -1) };
}

// ---------- formatting ----------
/**
 * Currency formatting with three documented regimes:
 * - |x| >= 100: whole units, no decimals (e.g. $4,227).
 * - 0.005 <= |x| < 100 (and exact 0): two decimals (e.g. $57.36, $0.00).
 * - 0 < |x| < 0.005: up to three significant digits (e.g. $0.0034, $0.000123).
 *   Tiny amounts used to round to "$0.00" while their bar still had width, which
 *   read as a broken tile (task t_d4629242); significant digits keep every
 *   non-zero row distinguishable down to any magnitude.
 */
export function money(x: number, currency: string): string {
  const a = Math.abs(x);
  if (a !== 0 && a < 0.005) {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumSignificantDigits: 3 }).format(x);
  }
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: a >= 100 ? 0 : 2 }).format(x);
}

export function compact(x: number): string {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(x);
}

export function pct(x: number): string {
  return `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(Math.abs(x) < 0.1 ? 1 : 0)}%`;
}
