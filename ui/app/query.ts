import type { Rate } from "./features";

const BASE = `fetch dt.system.events
| filter event.kind == "BILLING_USAGE_EVENT"
| filter not (event.type == "Metrics - Ingest & Process" and isNotNull(monitoring_source) and monitoring_source != "other")
| filter not (event.type == "Traces - Ingest & Process" and isNotNull(licensing_type) and startsWith(licensing_type, "fullstack"))`;

/** Usage in the feature's unit; events without a mapping count one unit per event unless they carry a known usage field. */
const USAGE =
  'if(isNull(p.feature) and isNull(u), 1.0, else: if(mo == "count", 1.0, else: if(mo == "gib", u / 1073741824, ' +
  'else: if(mo == "gibday", u / 1073741824 / 24, else: u))))';

/** Event type -> feature, unit, usage mode and price per unit, as an inline lookup table (rate card prices). */
const lookup = (rates: Rate[]): string =>
  "[ data " +
  rates
    .map(
      (r) =>
        `record(event.type="${r.eventType}", feature="${r.feature}", unit="${r.unit}", mode="${r.mode}", rate=${r.rate.toFixed(12)})`,
    )
    .join(", ") +
  " ]";

/** Left join: event types without a mapping are kept as "Unmapped: <event.type>" with usage but no price. */
const join = (rates: Rate[]): string => `| lookup ${lookup(rates)}, sourceField:event.type, lookupField:event.type, prefix:"p."
| fieldsAdd fe = coalesce(p.feature, concat("Unmapped: ", event.type)), un = coalesce(p.unit, "units"), mo = coalesce(p.mode, "raw"), ra = coalesce(p.rate, 0.0)`;

const SUMMARY = `| fieldsAdd day = bin(timestamp, 1d), cost = usage * ra
| summarize usage = sum(usage), cost = sum(cost), by:{day, feature = fe, unit = un, cc, pr}`;

/**
 * Daily cost rows by feature, cost center and product, priced with the given rates.
 *
 * Most events carry one cost center and one product ("both" rows). Log retention and metrics ingest carry lists
 * per dimension instead; those are expanded separately and know only one dimension ("cc" / "pr" rows, the other
 * reads "(not split)"). Each dimension on its own is complete: both + cc covers the cost center view, both + pr the
 * product view.
 */
export function buildCostQuery(rates: Rate[]): string {
  const JOIN = join(rates);
  return `${BASE}
| filter isNull(arraySize(dt.cost.costcenter))
${JOIN}
| fieldsAdd u = coalesce(toDouble(billed_gibibyte_hours), toDouble(billed_host_hours), toDouble(billed_pod_hours), toDouble(billed_bytes), toDouble(ingested_bytes), toDouble(data_points), toDouble(billed_invocations), toDouble(billed_http_request_count), toDouble(billed_sessions), toDouble(billed_property_sessions), toDouble(billed_replay_sessions), toDouble(billed_synthetic_action_count), toDouble(billed_test_result_ingestion_count), toDouble(billed_container_hours), toDouble(billed_msu_hours), toDouble(\`database-instance-hours\`), toDouble(usage.quantity.billable))
| fieldsAdd usage = ${USAGE}
| fieldsAdd cc = coalesce(dt.cost.costcenter, "unallocated"), pr = coalesce(dt.cost.product, "unallocated")
${SUMMARY}
| fieldsAdd dim = "both"
| append [ ${splitQuery("costcenter", "cc", JOIN)} ]
| append [ ${splitQuery("product", "pr", JOIN)} ]`;
}

function splitQuery(field: "costcenter" | "product", dim: "cc" | "pr", JOIN: string): string {
  const own = dim;
  const other = dim === "cc" ? 'pr = "(not split)"' : 'cc = "(not split)"';
  return `${BASE}
| filter isNotNull(arraySize(dt.cost.${field}))
${JOIN}
| fieldsAdd x = dt.cost.${field}
| expand x
| fieldsAdd k = x[key], u = toDouble(coalesce(x[billed_bytes], x[data_points]))
| fieldsAdd usage = ${USAGE}
| fieldsAdd ${own} = if(k == "unassigned", "unallocated", else: k), ${other}
${SUMMARY}
| fieldsAdd dim = "${dim}"`;
}
