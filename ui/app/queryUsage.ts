import { toDay } from "./model";

/** Billing usage events that record one entry per executed query, with the same client fields. */
export const QUERY_TYPES = [
  { key: "logs", label: "Logs", eventType: "Log Management & Analytics - Query" },
  { key: "events", label: "Events", eventType: "Events - Query" },
  { key: "traces", label: "Traces", eventType: "Traces - Query" },
  { key: "files", label: "Files", eventType: "Files - Query" },
  { key: "dem", label: "Digital Experience", eventType: "Digital Experience Monitoring - Query" },
] as const;

export type QueryTypeKey = (typeof QUERY_TYPES)[number]["key"];

/** Queries by Davis anomaly detection run on behalf of the platform, not of a person. */
export const SYSTEM_APP = "Davis anomaly detection";

/**
 * Scanned (billed) bytes per day, application, document and user.
 *
 * The caller is only known from `client.source`: the URL of the Dynatrace UI page that ran the query
 * (.../ui/dashboard/<id>, .../ui/notebook/<id>, .../ui/apps/<app>/dashboard/<id>) or the name of an internal service.
 * Davis anomaly detectors name themselves in the client context (`dt.task.id`, the id of their Settings object).
 */
export function buildQueryUsageQuery(eventType: string): string {
  return `fetch dt.system.events
| filter event.kind == "BILLING_USAGE_EVENT" and event.type == "${eventType}"
| fieldsAdd src = coalesce(client.source, ""), isc = coalesce(client.internal_service_context, "")
| parse client.client_context, "JSON:ctx"
| fieldsAdd p = splitString(src, "/")
| fieldsAdd isApp = p[4] == "apps"
| fieldsAdd dtype = if(p[3] == "ui", if(isApp, p[6], else: p[4])), did = if(p[3] == "ui", if(isApp, p[7], else: p[5]))
| fieldsAdd did = splitString(splitString(did, "?")[0], "#")[0]
| fieldsAdd application = if(startsWith(src, "http"),
    if(dtype == "dashboard", "Dashboards", else: if(dtype == "notebook", "Notebooks", else: if(dtype == "workflows", "Workflows", else: if(isApp, concat("App: ", p[5]), else: "Dynatrace UI")))),
    else: if(startsWith(isc, "dt.davis") or startsWith(src, "dt.statistics"), "${SYSTEM_APP}",
      else: if(src == "" and isNotNull(ctx[app]), concat("API client: ", ctx[app]), else: if(src == "", "Other / API", else: src))))
| fieldsAdd taskId = ctx[\`dt.task.id\`]
| fieldsAdd docKind = if(in(dtype, {"dashboard", "notebook", "workflows"}), dtype, else: if(application == "${SYSTEM_APP}" and isNotNull(taskId), "detector"))
| fieldsAdd docId = if(docKind == "detector", taskId, else: if(isNotNull(docKind), did))
| fieldsAdd usr = if(endsWith(user.email, "@service.sso.dynatrace.com"), concat("service ", substring(user.id, from: 0, to: 8)), else: coalesce(user.email, user.id, "unknown"))
| summarize queries = count(), gib = sum(toDouble(billed_bytes)) / 1073741824, by:{day = bin(timestamp, 1d), application, docKind, docId, usr}`;
}

export interface QueryRow {
  day: string;
  application: string;
  /** dashboard | notebook | workflows | detector (a Davis anomaly detector, id = Settings object id); empty otherwise */
  docKind: string;
  docId: string;
  user: string;
  queries: number;
  gib: number;
}

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);

export function parseQueryRows(records: readonly (Record<string, unknown> | null)[]): QueryRow[] {
  const out: QueryRow[] = [];
  for (const r of records) {
    if (!r) continue;
    out.push({
      day: toDay(new Date(String(r.day))),
      application: str(r.application, "Other / API"),
      docKind: str(r.docKind),
      docId: str(r.docId),
      user: str(r.usr, "unknown"),
      queries: Number(r.queries) || 0,
      gib: Number(r.gib) || 0,
    });
  }
  return out;
}

/** Key of a document across kinds; "" for callers that are not documents. */
export const docKey = (r: Pick<QueryRow, "docKind" | "docId">): string => (r.docId ? `${r.docKind}/${r.docId}` : "");

/** Short, distinguishing tag of a detector id: the Settings object id wraps a UUID in base64 and shares its first and last characters. */
export function detectorTag(id: string): string {
  try {
    const raw = atob(id.replace(/-/g, "+").replace(/_/g, "/"));
    const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/.exec(raw);
    if (uuid) return uuid[0].slice(-12);
  } catch {
    // not base64: fall through
  }
  return id.slice(-8);
}

export function gibText(v: number): string {
  if (v >= 1024 ** 2) return `${(v / 1024 ** 2).toFixed(2)} PiB`;
  if (v >= 1024) return `${(v / 1024).toFixed(2)} TiB`;
  return `${v.toFixed(v >= 100 ? 0 : 2)} GiB`;
}
