import React, { useMemo, useState } from "react";
import { useDql } from "@dynatrace-sdk/react-hooks";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Paragraph } from "@dynatrace/strato-components/typography";
import { Select } from "@dynatrace/strato-components/forms";
import { TimeframeSelector } from "@dynatrace/strato-components/filters";
import { DataTable, type DataTableColumnDef as TableColumn } from "@dynatrace/strato-components/tables";
import { MessageContainer, ProgressCircle } from "@dynatrace/strato-components/content";
import { TimeseriesChart, type Timeseries } from "@dynatrace/strato-components/charts";
import { RefreshIcon } from "@dynatrace/strato-icons";

import { buildCostQuery } from "./../query";
import { useAppContext } from "./../AppContext";
import {
  type Filters,
  type Granularity,
  type Row,
  addDays,
  bucket,
  bucketEnd,
  compact,
  daysBetween,
  emptyFilters,
  filterRows,
  parseRows,
  pct,
  previousPeriod,
  ranked,
  selection,
  sumBy,
  toDay,
} from "./../model";
import { BarList } from "./../components/BarList";
import { Panel } from "./../components/Panel";
import { SetupBanner } from "./../components/SetupBanner";

/**
 * Usage-only view, shown until the rate card is connected. Usage is measured in a different unit per feature
 * (host-hours, GiB, data points, ...), so it cannot be added up across features: the page lists usage per feature
 * and lets you look at one feature over time and by cost center / product.
 */
export const Usage = () => {
  const { prices, openPrices } = useAppContext();
  const [range, setRange] = useState(() => ({ from: addDays(toDay(new Date()), -29), to: toDay(new Date()) }));
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [gran, setGran] = useState<Granularity>("day");
  const [picked, setPicked] = useState<string | null>(null);

  const prev = useMemo(() => previousPeriod(range.from, range.to), [range]);
  const query = useMemo(() => buildCostQuery(prices.rates), [prices.rates]);
  const { data, error, isLoading, refetch } = useDql({
    query,
    defaultTimeframeStart: `${prev.from}T00:00:00Z`,
    defaultTimeframeEnd: `${addDays(range.to, 1)}T00:00:00Z`,
    maxResultRecords: 1_000_000,
    maxResultBytes: 100 * 1024 * 1024,
  });

  const all = useMemo(() => parseRows((data?.records ?? []) as Record<string, unknown>[]), [data]);
  const cur = useMemo(() => all.filter((r) => r.day >= range.from && r.day <= range.to), [all, range]);
  const before = useMemo(() => all.filter((r) => r.day >= prev.from && r.day <= prev.to), [all, prev]);
  const sel = selection(filters);
  const rows = useMemo(() => filterRows(cur, filters, sel.view), [cur, filters, sel.view]);
  const prevRows = useMemo(() => filterRows(before, filters, sel.view), [before, filters, sel.view]);
  const days = daysBetween(range.from, range.to) + 1;

  const options = useMemo(() => {
    const uniq = (f: (r: Row) => string, keep: (r: Row) => boolean) => [...new Set(all.filter(keep).map(f))].sort();
    return { cc: uniq((r) => r.cc, (r) => r.dim !== "pr"), pr: uniq((r) => r.pr, (r) => r.dim !== "cc"), feature: uniq((r) => r.feature, () => true) };
  }, [all]);
  const setFilter = (k: keyof Filters, values: string[]) => setFilters((f) => ({ ...f, [k]: new Set(values) }));
  const toggle = (k: keyof Filters) => (v: string) =>
    setFilters((f) => {
      const s = new Set(f[k]);
      if (s.has(v)) s.delete(v);
      else s.add(v);
      return { ...f, [k]: s };
    });
  const anyFilter = filters.cc.size + filters.pr.size + filters.feature.size > 0;

  // ---------- usage per feature ----------
  const table = useMemo(() => {
    const usage = sumBy(rows, (r) => r.feature, (r) => r.usage);
    const before = sumBy(prevRows, (r) => r.feature, (r) => r.usage);
    const unit = new Map(rows.map((r) => [r.feature, r.unit] as const));
    const activeDays = new Map<string, Set<string>>();
    for (const r of rows) (activeDays.get(r.feature) ?? activeDays.set(r.feature, new Set()).get(r.feature))?.add(r.day);
    return ranked(usage).map(([feature, u]) => ({
      feature,
      unit: unit.get(feature) ?? "",
      usage: u,
      usageText: `${compact(u)} ${unit.get(feature) ?? ""}`,
      avgText: `${compact(u / days)} ${unit.get(feature) ?? ""}`,
      activeDays: activeDays.get(feature)?.size ?? 0,
      change: (before.get(feature) ?? 0) > 0 ? u / (before.get(feature) ?? 1) - 1 : null,
    })).sort((a, b) => a.feature.localeCompare(b.feature));
  }, [rows, prevRows, days]);
  type TableRow = (typeof table)[number];
  const current = picked && table.some((t) => t.feature === picked) ? picked : table[0]?.feature;
  const currentUnit = table.find((t) => t.feature === current)?.unit ?? "";

  const series: Timeseries[] = useMemo(() => {
    if (!current) return [];
    const m = sumBy(rows.filter((r) => r.feature === current), (r) => bucket(r.day, gran), (r) => r.usage);
    const starts: string[] = [];
    for (let d = bucket(range.from, gran); d <= range.to; d = bucketEnd(d, gran)) starts.push(d);
    return [{
      name: current,
      unit: currentUnit,
      datapoints: starts.map((s) => ({ start: new Date(s + "T00:00:00Z"), end: new Date(bucketEnd(s, gran) + "T00:00:00Z"), value: m.get(s) ?? 0 })),
    }];
  }, [rows, current, gran, range, currentUnit]);

  const forFeature: Filters = { ...filters, feature: new Set(current ? [current] : []) };
  const byCc = ranked(sumBy(filterRows(cur, forFeature, "cc", "cc"), (r) => r.cc, (r) => r.usage), 20);
  const byPr = ranked(sumBy(filterRows(cur, forFeature, "pr", "pr"), (r) => r.pr, (r) => r.usage), 20);
  const fmt = (v: number) => `${compact(v)} ${currentUnit}`;

  const columns: TableColumn<TableRow>[] = [
    { id: "feature", header: "Feature", accessor: "feature" },
    { id: "usageText", header: "Usage", accessor: "usageText", alignment: "right" },
    { id: "avgText", header: "Avg / day", accessor: "avgText", alignment: "right" },
    { id: "activeDays", header: "Active days", accessor: "activeDays", alignment: "right" },
    { id: "change", header: "vs previous period", accessor: "change", alignment: "right", cell: ({ value }: { value: number | null }) => <>{value === null ? "–" : pct(value)}</> },
  ];

  const kpi = (label: string, value: string, sub?: string) => (
    <Panel style={{ padding: 14 }}>
      <Paragraph style={{ color: Colors.Text.Neutral.Default, fontSize: 12 }}>{label}</Paragraph>
      <div style={{ fontSize: 26, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      <div style={{ fontSize: 12, color: Colors.Text.Neutral.Default, minHeight: 18 }}>{sub}</div>
    </Panel>
  );

  return (
    <Flex flexDirection="column" gap={16} padding={16}>
      <SetupBanner prices={prices} onSetup={openPrices} />

      <Flex justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={8}>
        <div>
          <Heading level={1}>Overview</Heading>
          <Paragraph style={{ color: Colors.Text.Neutral.Default }}>
            Usage from billing usage events. Data of this tenant only. {prices.label}.
          </Paragraph>
        </div>
        <Flex gap={4} alignItems="center">
          <TimeframeSelector
            value={{ from: `${range.from}T00:00:00.000Z`, to: `${addDays(range.to, 1)}T00:00:00.000Z` }}
            onChange={(v) => {
              if (v) setRange({ from: v.from.absoluteDate.slice(0, 10), to: toDay(new Date(Date.parse(v.to.absoluteDate) - 1)) });
            }}
          />
          <Button onClick={() => void refetch()} disabled={isLoading} aria-label="Refresh" title="Refresh">
            <Button.Prefix>
              <RefreshIcon />
            </Button.Prefix>
          </Button>
        </Flex>
      </Flex>

      <Flex gap={8} flexWrap="wrap" alignItems="center">
        {(["cc", "pr", "feature"] as const).map((k) => (
          <Select<string, true> key={k} multiple value={[...filters[k]]} onChange={(v) => setFilter(k, v)}>
            <Select.Trigger placeholder={k === "cc" ? "Cost center" : k === "pr" ? "Product" : "Feature"} width="220px" />
            <Select.Content width="min(520px, 90vw)">
              <Select.Filter />
              {options[k].map((o) => (
                <Select.Option key={o} value={o}>{o}</Select.Option>
              ))}
            </Select.Content>
          </Select>
        ))}
        <Button onClick={() => setFilters(emptyFilters())} disabled={!anyFilter}>Reset filters</Button>
      </Flex>

      {error && <MessageContainer variant="critical"><MessageContainer.Description>{error.message}</MessageContainer.Description></MessageContainer>}
      {isLoading && (
        <Flex alignItems="center" gap={8}>
          <ProgressCircle /> <Paragraph>Loading billing usage events…</Paragraph>
        </Flex>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        {kpi("Features with usage", String(table.length))}
        {kpi("Cost centers", String(new Set(rows.filter((r) => r.dim !== "pr").map((r) => r.cc)).size))}
        {kpi("Products", String(new Set(rows.filter((r) => r.dim !== "cc").map((r) => r.pr)).size))}
        {kpi("Days", String(days), `${range.from} → ${range.to}`)}
      </div>

      <Panel title="Usage by feature">
        <DataTable data={table} columns={columns} sortable>
          <DataTable.TableActions />
        </DataTable>
      </Panel>

      <Panel
        title={current ? `${current}: usage over time` : "Usage over time"}
        actions={
          <Flex gap={8} alignItems="center">
            <Select<string> value={current ?? null} onChange={(v) => setPicked(v)}>
              <Select.Trigger placeholder="Feature" width="240px" />
              <Select.Content width="min(420px, 90vw)">
                {table.map((t) => (
                  <Select.Option key={t.feature} value={t.feature}>{t.feature}</Select.Option>
                ))}
              </Select.Content>
            </Select>
            {(["day", "week", "month"] as const).map((g) => (
              <Button key={g} variant={gran === g ? "accent" : "default"} onClick={() => setGran(g)}>{g[0].toUpperCase() + g.slice(1)}</Button>
            ))}
          </Flex>
        }
      >
        <TimeseriesChart data={series} variant="bar" height={300} loading={isLoading} />
      </Panel>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 12 }}>
        <Panel title={`${current ?? "Feature"} by cost center`}>
          <BarList items={byCc} selected={filters.cc} format={fmt} onToggle={toggle("cc")} />
        </Panel>
        <Panel title={`${current ?? "Feature"} by product`}>
          <BarList items={byPr} selected={filters.pr} format={fmt} onToggle={toggle("pr")} />
        </Panel>
      </div>
    </Flex>
  );
};
