import React, { useMemo, useState } from "react";
import { useDql } from "@dynatrace-sdk/react-hooks";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Paragraph } from "@dynatrace/strato-components/typography";
import { Select, ToggleButtonGroup } from "@dynatrace/strato-components/forms";
import { DataTable, type DataTableColumnDef as TableColumn } from "@dynatrace/strato-components/tables";
import { MessageContainer } from "@dynatrace/strato-components/content";
import { ProgressCircle } from "@dynatrace/strato-components/content";
import {
  TimeseriesChart,
  // Strato exports the Sankey chart only with a leading underscore (not yet stable); revisit when it is promoted
  _SankeyChart as SankeyChart,
  TreeMap,
  Sparkline,
  type Timeseries,
} from "@dynatrace/strato-components/charts";

import { buildCostQuery } from "./../query";
import { useAppContext } from "./../AppContext";
import {
  type Filters,
  type Granularity,
  type Row,
  NOT_SPLIT,
  addDays,
  bucket,
  bucketEnd,
  compact,
  daysBetween,
  emptyFilters,
  filterRows,
  money,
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
import { LeftAlignedLegend } from "./../components/LeftAlignedLegend";
import { FilterRow } from "./../components/FilterRow";

const SERIES_COLORS = [1, 2, 3, 4, 5, 6, 7, 8].map(
  (n) => Colors.Charts.Categorical[`Color0${n}` as "Color01"].Default,
);
const OTHER = "Other features";
const OTHER_COLOR = Colors.Border.Neutral.Default;

export const Costs = () => {
  const { prices } = useAppContext();
  const [range, setRange] = useState(() => ({ from: addDays(toDay(new Date()), -29), to: toDay(new Date()) }));
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [gran, setGran] = useState<Granularity>("day");
  const query = useMemo(() => buildCostQuery(prices.rates), [prices.rates]);
  const [groupBy, setGroupBy] = useState<"cc" | "pr">("cc");

  const prev = useMemo(() => previousPeriod(range.from, range.to), [range]);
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

  // feature colours follow the entity: ranked once over the whole loaded period, never by the current filter
  const featureRank = useMemo(() => ranked(sumBy(all.filter((r) => r.dim !== "pr"), (r) => r.feature, (r) => r.cost)).map((e) => e[0]), [all]);
  const colorOf = (feature: string): string => {
    const i = featureRank.indexOf(feature);
    return i >= 0 && i < SERIES_COLORS.length ? SERIES_COLORS[i] : OTHER_COLOR;
  };

  const sel = selection(filters);
  const rows = useMemo(() => filterRows(cur, filters, sel.view), [cur, filters, sel.view]);
  const prevRows = useMemo(() => filterRows(before, filters, sel.view), [before, filters, sel.view]);
  const money$ = (x: number) => money(x, prices.currency);
  // dimension-based views (Sankey, treemap, heat table, top KPI) follow the Group by switch; the totals above keep the
  // filter-driven view, which stays complete when only one dimension is filtered
  const groupRows = useMemo(() => filterRows(cur, filters, groupBy), [cur, filters, groupBy]);
  const keyOf = (r: Row): string => (groupBy === "pr" ? r.pr : r.cc);
  const dimName = groupBy === "pr" ? "product" : "cost center";
  const dimNames = groupBy === "pr" ? "products" : "cost centers";

  const days = daysBetween(range.from, range.to) + 1;
  const total = rows.reduce((a, r) => a + r.cost, 0);
  const prevTotal = prevRows.reduce((a, r) => a + r.cost, 0);
  const delta = prevTotal > 0 ? total / prevTotal - 1 : undefined;
  const byFeature = ranked(sumBy(rows, (r) => r.feature, (r) => r.cost));
  const byKey = ranked(sumBy(groupRows, keyOf, (r) => r.cost));
  const groupTotal = groupRows.reduce((a, r) => a + r.cost, 0);
  const groupGap = total - groupTotal; // cost that cannot be attributed to the grouping dimension under the current filters
  const lastWeek = rows.filter((r) => r.day > addDays(range.to, -7)).reduce((a, r) => a + r.cost, 0);

  // ---------- options and toggles ----------
  const options = useMemo(() => {
    const uniq = (f: (r: Row) => string, keep: (r: Row) => boolean) => [...new Set(all.filter(keep).map(f))].sort();
    return {
      cc: uniq((r) => r.cc, (r) => r.dim !== "pr"),
      pr: uniq((r) => r.pr, (r) => r.dim !== "cc"),
      feature: featureRank,
    };
  }, [all, featureRank]);
  const setFilter = (k: keyof Filters, values: string[]) => setFilters((f) => ({ ...f, [k]: new Set(values) }));
  const toggle = (k: keyof Filters) => (v: string) =>
    setFilters((f) => {
      const s = new Set(f[k]);
      if (s.has(v)) s.delete(v);
      else s.add(v);
      return { ...f, [k]: s };
    });
  const anyFilter = filters.cc.size + filters.pr.size + filters.feature.size > 0;

  // ---------- cost over time, stacked by feature ----------
  const series: Timeseries[] = useMemo(() => {
    const top = new Set(featureRank.slice(0, SERIES_COLORS.length));
    const per = new Map<string, Map<string, number>>();
    for (const r of rows) {
      const name = top.has(r.feature) ? r.feature : OTHER;
      const b = bucket(r.day, gran);
      const m = per.get(name) ?? new Map<string, number>();
      m.set(b, (m.get(b) ?? 0) + r.cost);
      per.set(name, m);
    }
    const starts: string[] = [];
    for (let d = bucket(range.from, gran); d <= range.to; d = bucketEnd(d, gran)) starts.push(d);
    return [...per.entries()]
      .sort((a, b) => (a[0] === OTHER ? 1 : b[0] === OTHER ? -1 : featureRank.indexOf(a[0]) - featureRank.indexOf(b[0])))
      .map(([name, m]) => ({
        name,
        datapoints: starts.map((s) => ({ start: new Date(s + "T00:00:00Z"), end: new Date(bucketEnd(s, gran) + "T00:00:00Z"), value: m.get(s) ?? 0 })),
      }));
  }, [rows, gran, featureRank, range]);
  const palette = useMemo(() => {
    const p: Record<string, string> = { [OTHER]: OTHER_COLOR };
    featureRank.slice(0, SERIES_COLORS.length).forEach((f, i) => (p[f] = SERIES_COLORS[i]));
    return p;
  }, [featureRank]);

  // ---------- cost over time, stacked by cost center or product (follows Group by) ----------
  const otherKeys = `Other ${dimNames}`;
  // like the features, colours follow the entity: ranked once over the whole loaded period, never by the current filter
  const keyRank = useMemo(() => {
    const key = (r: Row) => (groupBy === "pr" ? r.pr : r.cc);
    return ranked(sumBy(all.filter((r) => r.dim !== (groupBy === "pr" ? "cc" : "pr")), key, (r) => r.cost)).map((e) => e[0]);
  }, [all, groupBy]);
  const keySeries: Timeseries[] = useMemo(() => {
    const key = (r: Row) => (groupBy === "pr" ? r.pr : r.cc);
    const top = new Set(keyRank.slice(0, SERIES_COLORS.length));
    const per = new Map<string, Map<string, number>>();
    for (const r of groupRows) {
      const name = top.has(key(r)) ? key(r) : otherKeys;
      const b = bucket(r.day, gran);
      const m = per.get(name) ?? new Map<string, number>();
      m.set(b, (m.get(b) ?? 0) + r.cost);
      per.set(name, m);
    }
    const starts: string[] = [];
    for (let d = bucket(range.from, gran); d <= range.to; d = bucketEnd(d, gran)) starts.push(d);
    return [...per.entries()]
      .sort((a, b) => (a[0] === otherKeys ? 1 : b[0] === otherKeys ? -1 : keyRank.indexOf(a[0]) - keyRank.indexOf(b[0])))
      .map(([name, m]) => ({
        name,
        datapoints: starts.map((s) => ({ start: new Date(s + "T00:00:00Z"), end: new Date(bucketEnd(s, gran) + "T00:00:00Z"), value: m.get(s) ?? 0 })),
      }));
  }, [groupRows, groupBy, gran, keyRank, range, otherKeys]);
  const keyPalette = useMemo(() => {
    const p: Record<string, string> = { [otherKeys]: OTHER_COLOR };
    keyRank.slice(0, SERIES_COLORS.length).forEach((k, i) => (p[k] = SERIES_COLORS[i]));
    return p;
  }, [keyRank, otherKeys]);
  const granButtons = (
    <Flex gap={4}>
      {(["day", "week", "month"] as const).map((g) => (
        <Button key={g} variant={gran === g ? "accent" : "default"} onClick={() => setGran(g)}>{g[0].toUpperCase() + g.slice(1)}</Button>
      ))}
    </Flex>
  );

  // ---------- sankey: cost center -> feature ----------
  const sankey = useMemo(() => {
    const top = new Set(ranked(sumBy(groupRows, keyOf, (r) => r.cost), 12).map((e) => e[0]));
    const m = sumBy(groupRows.filter((r) => r.cost > 0), (r) => `${top.has(keyOf(r)) ? keyOf(r) : `Other ${dimNames}`}\u0000${r.feature}`, (r) => r.cost);
    return [...m.entries()].map(([k, v]) => {
      const [from, to] = k.split("\u0000");
      return { from, to: `${to} ` /* keep feature ids apart from cost center ids */, cost: v };
    });
  }, [groupRows, groupBy]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- treemap: grouping dimension -> feature ----------
  const tree = useMemo(() => {
    const top = new Set(ranked(sumBy(groupRows, keyOf, (r) => r.cost), 14).map((e) => e[0]));
    const groups = new Map<string, Map<string, number>>();
    for (const r of groupRows) {
      if (r.cost <= 0) continue;
      const p = top.has(keyOf(r)) ? keyOf(r) : `Other ${dimNames}`;
      const g = groups.get(p) ?? new Map<string, number>();
      g.set(r.feature, (g.get(r.feature) ?? 0) + r.cost);
      groups.set(p, g);
    }
    const nodes = [...groups.entries()].map(([name, g]) => ({
      name,
      value: [...g.values()].reduce((a, b) => a + b, 0),
      nodes: [...g.entries()].map(([f, v]) => ({ name: f, value: v })),
    }));
    return { tree: { value: nodes.reduce((a, n) => a + n.value, 0), nodes } };
  }, [groupRows, groupBy]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- grouping dimension x feature heat table ----------
  const heat = useMemo(() => {
    const ccs = ranked(sumBy(groupRows, keyOf, (r) => r.cost), 12).map((e) => e[0]);
    const feats = ranked(sumBy(groupRows, (r) => r.feature, (r) => r.cost), 8).map((e) => e[0]);
    const cell = sumBy(groupRows, (r) => `${keyOf(r)}\u0000${r.feature}`, (r) => r.cost);
    const max = Math.max(0.0001, ...ccs.flatMap((c) => feats.map((f) => cell.get(`${c}\u0000${f}`) ?? 0)));
    return { ccs, feats, cell, max };
  }, [groupRows, groupBy]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- feature table ----------
  const featureTable = useMemo(() => {
    const usage = sumBy(rows, (r) => r.feature, (r) => r.usage);
    const unit = new Map(rows.map((r) => [r.feature, r.unit] as const));
    const prevCost = sumBy(prevRows, (r) => r.feature, (r) => r.cost);
    const daily = sumBy(rows, (r) => `${r.feature}\u0000${r.day}`, (r) => r.cost);
    // usage is binned per UTC day, so today's bucket is still filling up and would show as a drop at the end of the line
    const yesterday = addDays(toDay(new Date()), -1);
    const trendDays = range.to > yesterday && daysBetween(range.from, yesterday) >= 1 ? daysBetween(range.from, yesterday) + 1 : days;
    const trendOf = (feature: string): Timeseries[] => [
      {
        name: feature,
        datapoints: Array.from({ length: trendDays }, (_, i) => {
          const d = addDays(range.from, i);
          return { start: new Date(d + "T00:00:00Z"), end: new Date(addDays(d, 1) + "T00:00:00Z"), value: daily.get(`${feature}\u0000${d}`) ?? 0 };
        }),
      },
    ];
    return byFeature.map(([feature, cost]) => ({
      feature,
      cost,
      share: total > 0 ? cost / total : 0,
      usage: usage.get(feature) ?? 0,
      unit: unit.get(feature) ?? "",
      avg: cost / days,
      trend: trendOf(feature),
      change: (prevCost.get(feature) ?? 0) > 0 ? cost / (prevCost.get(feature) ?? 1) - 1 : null,
    }));
  }, [rows, prevRows, byFeature, total, days, range.from, range.to]);
  type FeatureRow = (typeof featureTable)[number];
  const columns: TableColumn<FeatureRow>[] = [
    { id: "feature", header: "Feature", accessor: "feature", width: { type: "auto" } },
    { id: "cost", header: "Cost", accessor: "cost", alignment: "right", sortType: "number" as const, cell: ({ value }: { value: number }) => <>{money$(value)}</> },
    { id: "share", header: "Share", accessor: "share", alignment: "right", sortType: "number" as const, cell: ({ value }: { value: number }) => <>{`${(value * 100).toFixed(1)}%`}</> },
    { id: "usage", header: "Usage", accessor: "usage", alignment: "right", width: { type: "auto" }, sortType: "number" as const, cell: ({ value }: { value: number }) => <>{compact(value)}</> },
    { id: "unit", header: "Unit", accessor: "unit", alignment: "left", width: { type: "auto" } },
    {
      id: "avg",
      header: "Cost",
      accessor: "avg",
      alignment: "right",
      sortType: "number" as const,
      width: { type: "auto" },
      cell: ({ value, rowData }: { value: number; rowData: FeatureRow }) => (
        <Flex alignItems="center" justifyContent="flex-end" gap={12}>
          <div style={{ width: 120, height: 32 }}>
            <Sparkline data={rowData.trend} variant="bar" color={Colors.Charts.Categorical.Color01.Default} width="100%" height="100%" />
          </div>
          <div style={{ minWidth: 88, textAlign: "right" }}>{money$(value)} /day</div>
        </Flex>
      ),
    },
    { id: "change", header: "vs previous period", accessor: "change", alignment: "right", sortType: "number" as const, cell: ({ value }: { value: number | null }) => <>{value === null ? "–" : pct(value)}</> },
  ];

  const exportCsv = () => {
    const lines = ["feature,cost,share,usage,unit,avg_per_day,change_vs_previous"].concat(
      featureTable.map((r: FeatureRow) => [`"${r.feature}"`, r.cost.toFixed(4), r.share.toFixed(4), r.usage, `"${r.unit}"`, r.avg.toFixed(4), r.change === null ? "" : r.change.toFixed(4)].join(",")),
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = `dynatrace-costs-${range.from}_${range.to}.csv`;
    a.click();
  };

  const kpi = (label: string, value: string, sub?: React.ReactNode) => (
    <Panel style={{ padding: 14 }}>
      <Paragraph style={{ color: Colors.Text.Neutral.Default, fontSize: 12 }}>{label}</Paragraph>
      <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: -0.5, fontVariantNumeric: "tabular-nums", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={value}>{value}</div>
      <div style={{ fontSize: 12, color: Colors.Text.Neutral.Default, minHeight: 18 }}>{sub}</div>
    </Panel>
  );
  const deltaText =
    delta === undefined ? undefined : (
      <span style={{ color: delta > 0.02 ? Colors.Text.Critical.Default : delta < -0.02 ? Colors.Text.Success.Default : undefined }}>
        {pct(delta)} vs previous {days} days ({money$(prevTotal)})
      </span>
    );
  const topFeature = byFeature[0];
  const topKey = byKey[0];

  return (
    <>
      <FilterRow info={<>Calculated from billing usage events × rate card. Data of this tenant only. {prices.label}.</>} range={range} onRangeChange={setRange} onRefresh={() => void refetch()} loading={isLoading}>
        {(["cc", "pr", "feature"] as const).map((k) => (
          <Select<string, true> key={k} multiple value={[...filters[k]]} onChange={(v) => setFilter(k, v)}>
            <Select.Trigger placeholder={k === "cc" ? "Cost center" : k === "pr" ? "Product" : "Feature"} width="150px" />
            <Select.Content width="min(520px, 90vw)">
              <Select.Filter />
              {options[k].map((o) => (
                <Select.Option key={o} value={o}>{o}</Select.Option>
              ))}
            </Select.Content>
          </Select>
        ))}
        <Flex gap={4} alignItems="center">
          <Paragraph>Group by</Paragraph>
          <ToggleButtonGroup name="group-by" aria-label="Group by" value={groupBy} onChange={(v) => (v === "cc" || v === "pr") && setGroupBy(v)}>
            <ToggleButtonGroup.Item value="cc">Cost center</ToggleButtonGroup.Item>
            <ToggleButtonGroup.Item value="pr">Product</ToggleButtonGroup.Item>
          </ToggleButtonGroup>
        </Flex>
        <Button onClick={() => setFilters(emptyFilters())} disabled={!anyFilter}>Reset filters</Button>
      </FilterRow>

      <Flex flexDirection="column" gap={16} padding={16}>

        {error && <MessageContainer variant="critical"><MessageContainer.Description>{error.message}</MessageContainer.Description></MessageContainer>}
        {sel.combined && (
          <MessageContainer variant="warning">
            <MessageContainer.Description>
              Cost center and product combined: log retention and metrics ingest are only reported per cost center or per product, so they are left out of this combination.
            </MessageContainer.Description>
          </MessageContainer>
        )}
        {!sel.combined && groupGap > Math.max(0.5, total * 0.005) && (
          <MessageContainer variant="warning">
            <MessageContainer.Description>
              {`The ${dimName} views leave out ${money$(groupGap)}: log retention and metrics ingest are only reported per ${groupBy === "pr" ? "cost center" : "product"} while that filter is active.`}
            </MessageContainer.Description>
          </MessageContainer>
        )}
        {isLoading && (
          <Flex alignItems="center" gap={8}>
            <ProgressCircle /> <Paragraph>Loading billing usage events…</Paragraph>
          </Flex>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
          {kpi("Total cost", money$(total), deltaText)}
          {kpi("Average per day", money$(total / days), `${days} days`)}
          {kpi("Run rate (last 7 days × 30)", money$((lastWeek / 7) * 30), "if usage continues as last week")}
          {kpi("Top feature", topFeature ? topFeature[0] : "–", topFeature && total > 0 ? `${money$(topFeature[1])} · ${((topFeature[1] / total) * 100).toFixed(0)}%` : undefined)}
          {kpi(`Top ${dimName}`, topKey ? topKey[0] : "–", topKey && total > 0 ? `${money$(topKey[1])} · ${((topKey[1] / total) * 100).toFixed(0)}%` : undefined)}
        </div>

        <Panel
          title="Cost over time by feature"
          actions={granButtons}
        >
          <LeftAlignedLegend>
            <TimeseriesChart data={series} variant="bar" colorPalette={palette} height={320} loading={isLoading}>
              <TimeseriesChart.YAxis formatter={money$} />
            </TimeseriesChart>
          </LeftAlignedLegend>
        </Panel>

        <Panel title={`Cost over time by ${dimName}`} actions={granButtons}>
          <LeftAlignedLegend>
            <TimeseriesChart data={keySeries} variant="bar" colorPalette={keyPalette} height={320} loading={isLoading}>
              <TimeseriesChart.YAxis formatter={money$} />
            </TimeseriesChart>
          </LeftAlignedLegend>
        </Panel>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 12 }}>
          <Panel title="By feature">
            <BarList items={byFeature} selected={filters.feature} format={money$} onToggle={toggle("feature")} colorOf={colorOf} />
          </Panel>
          <Panel title="By cost center">
            <BarList items={ranked(sumBy(filterRows(cur, filters, "cc", "cc"), (r) => r.cc, (r) => r.cost), 20)} selected={filters.cc} format={money$} onToggle={toggle("cc")} />
          </Panel>
          <Panel title="By product">
            <BarList items={ranked(sumBy(filterRows(cur, filters, "pr", "pr"), (r) => r.pr, (r) => r.cost), 20)} selected={filters.pr} format={money$} onToggle={toggle("pr")} />
          </Panel>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))", gap: 12 }}>
          <Panel title={`Where the cost goes: ${dimName} → feature`}>
            {sankey.length ? <SankeyChart edges={sankey} fromAccessor="from" toAccessor="to" valueAccessor="cost" height={420} /> : <Paragraph>No data.</Paragraph>}
          </Panel>
          <Panel title={`${dimNames[0].toUpperCase() + dimNames.slice(1)} and their features`}>
            {tree.tree.nodes.length ? <TreeMap data={tree} height={420} labelsDisplay="clusters-and-values" /> : <Paragraph>No data.</Paragraph>}
          </Panel>
        </div>

        <Panel title={`${dimName[0].toUpperCase() + dimName.slice(1)} × feature`}>
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", fontVariantNumeric: "tabular-nums", width: "100%" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: 6 }}>{dimName[0].toUpperCase() + dimName.slice(1)}</th>
                  {heat.feats.map((f) => (
                    <th key={f} title={f} style={{ textAlign: "right", verticalAlign: "bottom", padding: 6 }}>
                      <div style={{ width: 120, marginLeft: "auto", lineHeight: 1.25 }}>{f}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {heat.ccs.map((c) => (
                  <tr key={c}>
                    <td style={{ padding: 6, whiteSpace: "nowrap" }}>{c === NOT_SPLIT ? c : c}</td>
                    {heat.feats.map((f) => {
                      const v = heat.cell.get(`${c}\u0000${f}`) ?? 0;
                      return (
                        <td key={f} title={`${c} · ${f}: ${money$(v)}`} style={{ textAlign: "right", padding: 6, background: v > 0 ? `color-mix(in srgb, ${Colors.Charts.Categorical.Color01.Default} ${Math.round((v / heat.max) * 70)}%, transparent)` : undefined }}>
                          {v > 0.005 ? money$(v) : ""}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Feature details" actions={<Button onClick={exportCsv}>Export CSV</Button>}>
          <DataTable data={featureTable} columns={columns} sortable fullWidth variant={{ verticalAlignment: "center" }}>
            <DataTable.TableActions />
          </DataTable>
        </Panel>
      </Flex>
    </>
  );
};
