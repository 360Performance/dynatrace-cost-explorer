# Cost Explorer (Dynatrace app)

A Dynatrace AppEngine app that explores consumption and estimated costs from the tenant's billing usage events
(`fetch dt.system.events | filter event.kind == "BILLING_USAGE_EVENT"`), priced with the account rate card (usage only until it is connected).

Views: KPIs with change versus the previous period and a run rate, stacked cost over time (day/week/month),
clickable breakdowns by feature / cost center / product that act as filters, a cost center → feature Sankey, a
product → feature treemap, a cost center × feature heat table and a feature table with CSV export.
Filters (timeframe, cost center, product, feature) are applied in the browser, so they respond instantly.

## Install into a tenant

The app ID is `my.360performance.cost.explorer`, so it installs without signing. The installing user needs the
`app-engine:apps:install` permission for `my` apps (part of the default developer policy).

### Option 1: build and deploy from source

```sh
npm install
npm run deploy -- --environment-url https://<env-id>.apps.dynatrace.com
```

The first run opens a browser to sign in. Alternatively set `environmentUrl` in `app.config.json`.

### Option 2: install a release bundle

Each [release](https://github.com/360Performance/dynatrace-cost-explorer/releases) has a ready-built
`cost-explorer-<version>.zip`. `dt-app` has no command that installs a zip; the bundle is uploaded to the app registry
(`POST /platform/app-engine/registry/v1/apps`, scope `app-engine:apps:install`) with a platform token or OAuth token:

```sh
curl -X POST "https://<env-id>.apps.dynatrace.com/platform/app-engine/registry/v1/apps" \
  --header "Authorization: Bearer $DT_TOKEN" \
  --header "Content-Type: application/zip" \
  --data-binary @cost-explorer-<version>.zip
```

The response is `202 Accepted`; the install finishes in the background. Check it with
`GET /platform/app-engine/registry/v1/apps/my.360performance.cost.explorer` (`resourceStatus.status` becomes `OK`).
The `Content-Type` is not documented by Dynatrace and this upload has not been tried yet; if it is rejected, use
option 1.

To update, install the newer bundle the same way (the version in the bundle must be higher).

The app then shows up in the Dynatrace app launcher as "Cost Explorer". Users need permission to read
`storage:buckets:read` and `storage:system:read` (the scopes the app declares in `app.config.json`).
`npm run uninstall` removes it again. `npm start` runs it locally against the tenant with hot reload.

## Rate card (required for costs)

DQL cannot read the rate card, and prices differ between accounts, so the app has no built-in prices. The backend
function `api/rates.function.ts` reads the account's rate card from the Account Management API; the app builds its
query from those prices and caches them for 6 hours. Until the rate card is connected the app shows **usage only**
(per feature, in its own unit) with a banner explaining the setup, and it opens the settings dialog on first launch.

Per tenant, once:
- Create an OAuth client for a **service user** with the **account-viewer** permission (account level) and the scope
  **account-uac-read** (Account Management > Identity & access management > OAuth clients).
- Open the app, click the settings cog, and enter the client ID, the client secret and the account URN
  (`urn:dtaccount:<account-uuid>`). The secret is stored as an app setting of type `secret`: masked for users,
  readable only by the app's own function.
- Allow the hosts `sso.dynatrace.com` and `api.dynatrace.com` under **Settings > General > External requests**.

Restrict the `app-settings:objects:write` permission to admins in IAM: anyone with it can replace the stored secret.
`ui/app/features.ts` maps billing event types to features, units and rate card capabilities (no prices).
`npm run test:api` runs the function's unit tests.

## Notes

- One DQL query returns daily rows by feature, cost center and product for the selected period plus the previous
  period of equal length. Large timeframes (a year) return many rows; the first load of 30 days takes ~10 s.
- Log retention and metrics ingest are reported per cost center *or* per product by Dynatrace, so they drop out
  when both filters are combined (the app says so).
- The Sankey chart is only exported by Strato with a leading underscore (`_SankeyChart`, not yet stable).
