import React, { useEffect, useMemo, useState } from "react";
import { useDql } from "@dynatrace-sdk/react-hooks";
import { documentsClient } from "@dynatrace-sdk/client-document";
import { settingsObjectsClient } from "@dynatrace-sdk/client-classic-environment-v2";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { Button } from "@dynatrace/strato-components/buttons";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Paragraph } from "@dynatrace/strato-components/typography";
import { Select, Switch } from "@dynatrace/strato-components/forms";
import { TimeframeSelector } from "@dynatrace/strato-components/filters";
import { DataTable, type DataTableColumnDef as TableColumn } from "@dynatrace/strato-components/tables";
import { MessageContainer, ProgressCircle } from "@dynatrace/strato-components/content";
import { TimeseriesChart, type Timeseries } from "@dynatrace/strato-components/charts";
import { RefreshIcon } from "@dynatrace/strato-icons";

import { useAppContext } from "./../AppContext";
import { addDays, bucket, bucketEnd, compact, money, ranked, sumBy, toDay, type Granularity } from "./../model";
import {
  QUERY_TYPES,
  SYSTEM_APP,
  buildQueryUsageQuery,
  detectorTag,
  docKey,
  gibText,
  parseQueryRows,
  type QueryRow,
  type QueryTypeKey,
} from "./../queryUsage";
import { BarList } from "./../components/BarList";
import { Panel } from "./../components/Panel";

const SERIES_COLORS = [1, 2, 3, 4, 5, 6, 7, 8].map(
  (n) => Colors.Charts.Categorical[`Color0${n}` as "Color01"].Default,
);
const OTHER = "Other";
const OTHER_COLOR = Colors.Border.Neutral.Default;
const TABLE_LIMIT = 500;

interface Filters {
  application: Set<string>;
  document: Set<string>;
  user: Set<string>;
}
const emptyFilters = (): Filters => ({ application: new Set(), document: new Set(), user: new Set() });

/** Anomaly detectors are Settings objects; a name is their title. */
async function detectorName(id: string): Promise<string> {
  const res = await settingsObjectsClient.getSettingsObjectByObjectId({ objectId: id });
  const title = (res.value as { title?: unknown } | undefined)?.title;
  return typeof title === "string" ? title : "";
}

/**
 * id -> name of the dashboards, notebooks and workflows the user may see, and of anomaly detectors
 * (others stay shown by id, an empty name marks an id that could not be resolved).
 */
function useDocumentNames(docs: { kind: string; id: string }[]): Map<string, string> {
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const wanted = docs.map((d) => `${d.kind}/${d.id}`).join(",");
  useEffect(() => {
    const list = (wanted ? wanted.split(",") : []).map((k) => ({ kind: k.slice(0, k.indexOf("/")), id: k.slice(k.indexOf("/") + 1) }));
    const missing = list.filter((d) => !names.has(d.id));
    if (!missing.length) return;
    let cancelled = false;
    void (async () => {
      const found = new Map<string, string>();
      const plain = missing.filter((d) => d.kind !== "detector").map((d) => d.id);
      // ids are ~40 characters and a filter may have 1024: ask in chunks
      for (let i = 0; i < plain.length; i += 20) {
        const chunk = plain.slice(i, i + 20);
        try {
          const res = await documentsClient.listDocuments({
            filter: `id in (${chunk.map((id) => `'${id.replace(/'/g, "")}'`).join(", ")})`,
            pageSize: 100,
          });
          for (const d of res.documents) found.set(d.id, d.name);
        } catch {
          // no permission to list documents, or the filter was rejected: the page keeps working with ids
        }
      }
      await Promise.all(
        missing
          .filter((d) => d.kind === "detector")
          .map(async (d) => {
            try {
              found.set(d.id, await detectorName(d.id));
            } catch {
              // no settings permission, or the detector was deleted
            }
          }),
      );
      // remember asked ids too, so ids that cannot be resolved are not asked for again
      for (const d of missing) if (!found.has(d.id)) found.set(d.id, "");
      if (!cancelled) setNames((prev) => new Map([...prev, ...found]));
    })();
    return () => {
      cancelled = true;
    };
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  return names;
}

/** Who runs the billed queries: applications, documents (dashboards, notebooks, workflows) and users. */
export const QueryUsage = () => {
  const { prices } = useAppContext();
  const [typeKey, setTypeKey] = useState<QueryTypeKey>("logs");
  const [range, setRange] = useState(() => ({ from: addDays(toDay(new Date()), -13), to: toDay(new Date()) }));
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [gran, setGran] = useState<Granularity>("day");
  const [hideSystem, setHideSystem] = useState(false);
  const [metric, setMetric] = useState<"cost" | "gib">("cost");

  const type = QUERY_TYPES.find((t) => t.key === typeKey) ?? QUERY_TYPES[0];
  const rate = prices.live ? (prices.rates.find((r) => r.eventType === type.eventType)?.rate ?? 0) : 0;
  const priced = rate > 0;
  const by = priced && metric === "cost" ? "cost" : "gib";
  const value = (r: QueryRow): number => (by === "cost" ? r.gib * rate : r.gib);
  const fmt = (v: number): string => (by === "cost" ? money(v, prices.currency) : gibText(v));

  const query = useMemo(() => buildQueryUsageQuery(type.eventType), [type.eventType]);
  const { data, error, isLoading, refetch } = useDql({
    query,
    defaultTimeframeStart: `${range.from}T00:00:00Z`,
    defaultTimeframeEnd: `${addDays(range.to, 1)}T00:00:00Z`,
    maxResultRecords: 1_000_000,
    maxResultBytes: 100 * 1024 * 1024,
  });

  const all = useMemo(() => parseQueryRows((data?.records ?? []) as Record<string, unknown>[]), [data]);
  const base = useMemo(() => all.filter((r) => !(hideSystem && r.application === SYSTEM_APP)), [all, hideSystem]);

  /** rows passing the filters; `skip` leaves one filter out so its breakdown keeps showing the alternatives */
  const pass = (skip?: keyof Filters) =>
    base.filter(
      (r) =>
        (skip === "application" || !filters.application.size || filters.application.has(r.application)) &&
        (skip === "document" || !filters.document.size || filters.document.has(docKey(r))) &&
        (skip === "user" || !filters.user.size || filters.user.has(r.user)),
    );
  const rows = pass();

  const toggle = (k: keyof Filters) => (v: string) =>
    setFilters((f) => {
      const s = new Set(f[k]);
      if (s.has(v)) s.delete(v);
      else s.add(v);
      return { ...f, [k]: s };
    });
  const setFilter = (k: keyof Filters, values: string[]) => setFilters((f) => ({ ...f, [k]: new Set(values) }));
  const anyFilter = filters.application.size + filters.document.size + filters.user.size > 0;

  // ---------- breakdowns ----------
  const byApp = ranked(sumBy(pass("application"), (r) => r.application, value), 15);
  const byDoc = ranked(sumBy(pass("document").filter((r) => r.docId), docKey, value), 15);
  const byUser = ranked(sumBy(pass("user"), (r) => r.user, value), 15);

  // names are looked up for the biggest consumers only: there can be hundreds of dashboards and detectors
  const topDocs = useMemo(
    () =>
      ranked(sumBy(all.filter((r) => r.docId), docKey, (r) => r.gib), 60).map(([k]) => ({ kind: k.slice(0, k.indexOf("/")), id: k.slice(k.indexOf("/") + 1) })),
    [all],
  );
  const names = useDocumentNames(topDocs);
  const docLabel = (key: string): string => {
    const [kind, ...rest] = key.split("/");
    const id = rest.join("/");
    const name = names.get(id);
    const what = kind === "detector" ? "anomaly detector" : kind;
    // detector ids look alike: show the tag of the Settings object when the title is not available
    return name ? `${name} (${what})` : `${kind === "detector" ? `…${detectorTag(id)}` : id} (${what})`;
  };

  const total = rows.reduce((s, r) => s + value(r), 0);
  const queries = rows.reduce((s, r) => s + r.queries, 0);
  const people = new Set(rows.filter((r) => !r.user.startsWith("service ")).map((r) => r.user)).size;
  const topApp = ranked(sumBy(rows, (r) => r.application, value), 1)[0];

  // ---------- over time, stacked by application ----------
  const appRank = useMemo(() => ranked(sumBy(rows, (r) => r.application, value)).map((e) => e[0]), [rows, by, rate]); // eslint-disable-line react-hooks/exhaustive-deps
  const series: Timeseries[] = useMemo(() => {
    const top = new Set(appRank.slice(0, SERIES_COLORS.length));
    const per = new Map<string, Map<string, number>>();
    for (const r of rows) {
      const name = top.has(r.application) ? r.application : OTHER;
      const b = bucket(r.day, gran);
      const m = per.get(name) ?? new Map<string, number>();
      m.set(b, (m.get(b) ?? 0) + value(r));
      per.set(name, m);
    }
    const starts: string[] = [];
    for (let d = bucket(range.from, gran); d <= range.to; d = bucketEnd(d, gran)) starts.push(d);
    return [...per.entries()]
      .sort((a, b) => (a[0] === OTHER ? 1 : b[0] === OTHER ? -1 : appRank.indexOf(a[0]) - appRank.indexOf(b[0])))
      .map(([name, m]) => ({
        name,
        unit: by === "cost" ? prices.currency : "GiB",
        datapoints: starts.map((s) => ({ start: new Date(s + "T00:00:00Z"), end: new Date(bucketEnd(s, gran) + "T00:00:00Z"), value: m.get(s) ?? 0 })),
      }));
  }, [rows, gran, appRank, range, by, rate]); // eslint-disable-line react-hooks/exhaustive-deps
  const palette = useMemo(() => {
    const p: Record<string, string> = { [OTHER]: OTHER_COLOR };
    appRank.slice(0, SERIES_COLORS.length).forEach((a, i) => (p[a] = SERIES_COLORS[i]));
    return p;
  }, [appRank]);

  // ---------- detail table ----------
  const table = useMemo(() => {
    const m = new Map<string, { application: string; document: string; user: string; queries: number; gib: number }>();
    for (const r of rows) {
      const k = `${r.application}\u0000${docKey(r)}\u0000${r.user}`;
      const e = m.get(k) ?? { application: r.application, document: docKey(r), user: r.user, queries: 0, gib: 0 };
      e.queries += r.queries;
      e.gib += r.gib;
      m.set(k, e);
    }
    const sum = [...m.values()].reduce((s, e) => s + e.gib, 0) || 1;
    return [...m.values()]
      .sort((a, b) => b.gib - a.gib)
      .slice(0, TABLE_LIMIT)
      .map((e) => ({
        application: e.application,
        document: e.document ? docLabel(e.document) : "–",
        user: e.user,
        queries: e.queries,
        scanned: e.gib,
        scannedText: gibText(e.gib),
        cost: e.gib * rate,
        share: e.gib / sum,
      }));
  }, [rows, rate, names]); // eslint-disable-line react-hooks/exhaustive-deps
  type TableRow = (typeof table)[number];
  const columns: TableColumn<TableRow>[] = [
    { id: "application", header: "Application", accessor: "application" },
    { id: "document", header: "Document", accessor: "document", width: { type: "auto" } },
    { id: "user", header: "User", accessor: "user" },
    { id: "queries", header: "Queries", accessor: "queries", alignment: "right", cell: ({ value: v }: { value: number }) => <>{compact(v)}</> },
    { id: "scanned", header: "Scanned", accessor: "scanned", alignment: "right", cell: ({ rowData }: { rowData: TableRow }) => <>{rowData.scannedText}</> },
    ...(priced
      ? [{ id: "cost", header: "Cost", accessor: "cost", alignment: "right" as const, cell: ({ value: v }: { value: number }) => <>{money(v, prices.currency)}</> }]
      : []),
    { id: "share", header: "Share", accessor: "share", alignment: "right", cell: ({ value: v }: { value: number }) => <>{(v * 100).toFixed(1)}%</> },
  ];

  const kpi = (label: string, v: string, sub?: string) => (
    <Panel style={{ padding: 14 }}>
      <Paragraph style={{ color: Colors.Text.Neutral.Default, fontSize: 12 }}>{label}</Paragraph>
      <div style={{ fontSize: 26, fontWeight: 600, fontVariantNumeric: "tabular-nums", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v}</div>
      <div style={{ fontSize: 12, color: Colors.Text.Neutral.Default, minHeight: 18 }}>{sub}</div>
    </Panel>
  );

  const options = useMemo(
    () => ({
      application: [...new Set(base.map((r) => r.application))].sort(),
      document: [...new Set(base.filter((r) => r.docId).map(docKey))].sort(),
      user: [...new Set(base.map((r) => r.user))].sort(),
    }),
    [base],
  );

  return (
    <Flex flexDirection="column" gap={16} padding={16}>
      <Flex justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={8}>
        <div>
          <Heading level={1}>Query usage</Heading>
          <Paragraph style={{ color: Colors.Text.Neutral.Default }}>
            Who runs the billed {type.label.toLowerCase()} queries: applications, documents, anomaly detectors and users. Data of this tenant only.
            {priced ? ` Cost is scanned data times the rate card price (${prices.label}).` : ""}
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
        <Select<QueryTypeKey> value={typeKey} onChange={(v) => v && (setTypeKey(v), setFilters(emptyFilters()))}>
          <Select.Trigger width="200px" />
          <Select.Content>
            {QUERY_TYPES.map((t) => (
              <Select.Option key={t.key} value={t.key}>{t.label} queries</Select.Option>
            ))}
          </Select.Content>
        </Select>
        {(["application", "document", "user"] as const).map((k) => (
          <Select<string, true> key={k} multiple value={[...filters[k]]} onChange={(v) => setFilter(k, v)}>
            <Select.Trigger placeholder={k === "application" ? "Application" : k === "document" ? "Document / detector" : "User"} width="240px" />
            <Select.Content width="min(560px, 90vw)">
              <Select.Filter />
              {options[k].map((o) => (
                <Select.Option key={o} value={o}>{k === "document" ? docLabel(o) : o}</Select.Option>
              ))}
            </Select.Content>
          </Select>
        ))}
        <Button onClick={() => setFilters(emptyFilters())} disabled={!anyFilter}>Reset filters</Button>
        <Switch value={hideSystem} onChange={setHideSystem}>Hide Davis anomaly detection</Switch>
        {priced && (
          <Flex gap={4}>
            {(["cost", "gib"] as const).map((m) => (
              <Button key={m} variant={by === m ? "accent" : "default"} onClick={() => setMetric(m)}>{m === "cost" ? "Cost" : "Scanned data"}</Button>
            ))}
          </Flex>
        )}
      </Flex>

      {error && <MessageContainer variant="critical"><MessageContainer.Description>{error.message}</MessageContainer.Description></MessageContainer>}
      {isLoading && (
        <Flex alignItems="center" gap={8}>
          <ProgressCircle /> <Paragraph>Loading billing usage events…</Paragraph>
        </Flex>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        {priced
          ? kpi("Query cost", money(rows.reduce((s, r) => s + r.gib * rate, 0), prices.currency), gibText(rows.reduce((s, r) => s + r.gib, 0)) + " scanned")
          : kpi("Scanned data", gibText(rows.reduce((s, r) => s + r.gib, 0)))}
        {kpi("Queries", compact(queries))}
        {kpi("Users", String(people), "excluding service users")}
        {kpi("Top application", topApp ? topApp[0] : "–", topApp && total > 0 ? `${((topApp[1] / total) * 100).toFixed(0)}% of ${by === "cost" ? "cost" : "scanned data"}` : undefined)}
      </div>

      <Panel
        title={`${by === "cost" ? "Cost" : "Scanned data"} by application over time`}
        actions={
          <Flex gap={4}>
            {(["day", "week", "month"] as const).map((g) => (
              <Button key={g} variant={gran === g ? "accent" : "default"} onClick={() => setGran(g)}>{g[0].toUpperCase() + g.slice(1)}</Button>
            ))}
          </Flex>
        }
      >
        <TimeseriesChart data={series} variant="bar" colorPalette={palette} height={300} loading={isLoading} />
      </Panel>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 12 }}>
        <Panel title="By application">
          <BarList items={byApp} selected={filters.application} format={fmt} onToggle={toggle("application")} colorOf={(k) => palette[k] ?? OTHER_COLOR} />
        </Panel>
        <Panel title="By document or anomaly detector">
          <BarList items={byDoc} selected={filters.document} format={fmt} onToggle={toggle("document")} label={docLabel} />
        </Panel>
        <Panel title="By user">
          <BarList items={byUser} selected={filters.user} format={fmt} onToggle={toggle("user")} />
        </Panel>
      </div>

      <Panel title={`Top consumers${table.length >= TABLE_LIMIT ? ` (first ${TABLE_LIMIT})` : ""}`}>
        <DataTable data={table} columns={columns} sortable>
          <DataTable.TableActions />
        </DataTable>
      </Panel>
    </Flex>
  );
};
