/** How billing usage events map to features. Prices are not part of this file: they come from the account's rate card. */
export interface Feature {
  /** value of event.type in the billing usage events */
  eventType: string;
  /** rate card capability key, used to look up the price ("" = no rate card entry, usage only) */
  capability: string;
  feature: string;
  /** raw = field as is, gib = bytes to GiB, gibday = hourly bytes to GiB-days, count = one unit per event */
  mode: "raw" | "gib" | "gibday" | "count";
  unit: string;
}

/** A feature with its price per unit (0 while the rate card is not available, so only usage is meaningful). */
export interface Rate extends Feature {
  rate: number;
}

export const FEATURES: Feature[] = [
  {
    "eventType": "Full-Stack Monitoring",
    "capability": "FULLSTACK_MONITORING",
    "feature": "Full-Stack Monitoring",
    "mode": "raw",
    "unit": "memory-gibibyte-hours"
  },
  {
    "eventType": "Infrastructure Monitoring",
    "capability": "INFRASTRUCTURE_MONITORING",
    "feature": "Infrastructure Monitoring",
    "mode": "raw",
    "unit": "host-hours"
  },
  {
    "eventType": "Foundation & Discovery",
    "capability": "FOUNDATION_AND_DISCOVERY",
    "feature": "Foundation & Discovery",
    "mode": "raw",
    "unit": "host-hours"
  },
  {
    "eventType": "Kubernetes Platform Monitoring",
    "capability": "KUBERNETES_OPERATIONS",
    "feature": "Kubernetes Operations",
    "mode": "raw",
    "unit": "pod-hours"
  },
  {
    "eventType": "Log Management & Analytics - Ingest & Process",
    "capability": "LOG_MANAGEMENT_INGEST",
    "feature": "Log Ingest",
    "mode": "gib",
    "unit": "GiB"
  },
  {
    "eventType": "Log Management & Analytics - Retain",
    "capability": "LOG_MANAGEMENT_RETAIN",
    "feature": "Log Retain",
    "mode": "gibday",
    "unit": "GiB-days"
  },
  {
    "eventType": "Log Management & Analytics - Query",
    "capability": "LOG_MANAGEMENT_ANALYZE",
    "feature": "Log Query",
    "mode": "gib",
    "unit": "GiB"
  },
  {
    "eventType": "Events - Ingest & Process",
    "capability": "BUSINESS_EVENTS_INGEST",
    "feature": "Events Ingest",
    "mode": "gib",
    "unit": "GiB"
  },
  {
    "eventType": "Events - Retain",
    "capability": "BUSINESS_EVENTS_RETAIN",
    "feature": "Events Retain",
    "mode": "gibday",
    "unit": "GiB-days"
  },
  {
    "eventType": "Events - Query",
    "capability": "BUSINESS_EVENTS_ANALYZE",
    "feature": "Events Query",
    "mode": "gib",
    "unit": "GiB"
  },
  {
    "eventType": "Traces - Ingest & Process",
    "capability": "TRACE_INGEST",
    "feature": "Trace Ingest",
    "mode": "gib",
    "unit": "GiB"
  },
  {
    "eventType": "Traces - Query",
    "capability": "TRACE_QUERY",
    "feature": "Trace Query",
    "mode": "gib",
    "unit": "GiB"
  },
  {
    "eventType": "Metrics - Ingest & Process",
    "capability": "METRICS_INGEST",
    "feature": "Metrics Ingest",
    "mode": "raw",
    "unit": "metric data points"
  },
  {
    "eventType": "AppEngine Functions - Small",
    "capability": "COMPUTE",
    "feature": "AppEngine Functions",
    "mode": "raw",
    "unit": "invocations"
  },
  {
    "eventType": "Automation Workflow",
    "capability": "AUTOMATIONS",
    "feature": "Automation Workflows",
    "mode": "count",
    "unit": "workflow-hours"
  },
  {
    "eventType": "Security Posture Management",
    "capability": "SECURITY_POSTURE_MANAGEMENT",
    "feature": "Security Posture Management",
    "mode": "count",
    "unit": "host-hours"
  },
  {
    "eventType": "HTTP Monitor",
    "capability": "SYNTHETIC_MONITORING_HTTP",
    "feature": "Synthetic (HTTP)",
    "mode": "raw",
    "unit": "synthetic requests"
  },
  {
    "eventType": "Real User Monitoring",
    "capability": "USER_SESSIONS",
    "feature": "User Sessions",
    "mode": "raw",
    "unit": "sessions"
  },
  {
    "eventType": "Real User Monitoring Property",
    "capability": "USER_SESSION_PROPERTIES",
    "feature": "User Session Properties",
    "mode": "raw",
    "unit": "property-sessions"
  },
  {
    "eventType": "Runtime Vulnerability Analytics",
    "capability": "RUNTIME_VULNERABILITY_ANALYTICS",
    "feature": "Runtime Vulnerability Analytics",
    "mode": "raw",
    "unit": "GiB-hours"
  },
  {
    "eventType": "Runtime Application Protection",
    "capability": "RUNTIME_APPLICATION_PROTECTION",
    "feature": "Runtime Application Protection",
    "mode": "raw",
    "unit": "GiB-hours"
  },
  {
    "eventType": "Browser Monitor or Clickpath",
    "capability": "SYNTHETIC_MONITORING_BROWSER",
    "feature": "Synthetic (Browser)",
    "mode": "raw",
    "unit": "synthetic actions"
  },
  {
    "eventType": "Third-Party Synthetic API Ingestion",
    "capability": "SYNTHETIC_MONITORING_THIRD_PARTY",
    "feature": "Synthetic (Third-Party)",
    "mode": "raw",
    "unit": "test results"
  },
  {
    "eventType": "Real User Monitoring with Session Replay",
    "capability": "USER_SESSION_REPLAYS",
    "feature": "User Session Replays",
    "mode": "raw",
    "unit": "replay sessions"
  },
  {
    "eventType": "AI Units",
    "capability": "AI_FUNCTIONS",
    "feature": "AI Units",
    "mode": "raw",
    "unit": "AI units"
  },
  {
    "eventType": "AI Function Standard Call",
    "capability": "",
    "feature": "AI Function Calls",
    "mode": "raw",
    "unit": "invocations"
  },
  {
    "eventType": "Code Monitoring",
    "capability": "CODE_MONITORING",
    "feature": "Code Monitoring",
    "mode": "raw",
    "unit": "container-hours"
  },
  {
    "eventType": "Container Application Monitoring",
    "capability": "",
    "feature": "Container Application Monitoring",
    "mode": "raw",
    "unit": "container-hours"
  },
  {
    "eventType": "Database Monitoring",
    "capability": "DATABASE_MONITORING",
    "feature": "Database Monitoring",
    "mode": "raw",
    "unit": "database-instance-hours"
  },
  {
    "eventType": "Mainframe Monitoring",
    "capability": "MAINFRAME_MONITORING",
    "feature": "Mainframe Monitoring",
    "mode": "raw",
    "unit": "MSU-hours"
  },
  {
    "eventType": "Data Egress",
    "capability": "DATA_EGRESS",
    "feature": "Data Egress",
    "mode": "gib",
    "unit": "GiB"
  },
  {
    "eventType": "Metrics - Retain",
    "capability": "METRICS_EXTENDED_RETAIN",
    "feature": "Metrics Retain",
    "mode": "gibday",
    "unit": "GiB-days"
  },
  {
    "eventType": "Traces - Retain",
    "capability": "TRACE_RETAIN",
    "feature": "Traces Retain",
    "mode": "gibday",
    "unit": "GiB-days"
  },
  {
    "eventType": "Log Management & Analytics - Retain with Included Queries",
    "capability": "LOG_MANAGEMENT_RETAIN_QUERY_INCLUDED",
    "feature": "Log Management & Analytics - Retain with Included Queries",
    "mode": "gibday",
    "unit": "GiB-days"
  },
  {
    "eventType": "Files - Ingest & Process",
    "capability": "",
    "feature": "Files Ingest",
    "mode": "gib",
    "unit": "GiB"
  },
  {
    "eventType": "Files - Query",
    "capability": "",
    "feature": "Files Query",
    "mode": "gib",
    "unit": "GiB"
  },
  {
    "eventType": "Files - Retain",
    "capability": "",
    "feature": "Files Retain",
    "mode": "gibday",
    "unit": "GiB-days"
  },
  {
    "eventType": "Digital Experience Monitoring - Query",
    "capability": "",
    "feature": "Digital Experience Query",
    "mode": "gib",
    "unit": "GiB"
  },
  {
    "eventType": "Digital Experience Monitoring - Retain",
    "capability": "",
    "feature": "Digital Experience Retain",
    "mode": "gibday",
    "unit": "GiB-days"
  }
];
