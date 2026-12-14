# Deploy one assessment

For an account-free trial, use the [loopback demo](../../README.md#run-a-demo). This page is for maintainers operating a hosted instance. Use a separate project and data store per client. Check the permitted brand, data purposes, retention, sender identity and integration owner before rollout.

## 1. Prepare a clean build

Use the pinned [Node version](../../.nvmrc) and [package manager](../../package.json). Point the Next.js host at `apps/web` with workspace files outside that directory included. Install from the committed lockfile. Run the [contributor checks](../../CONTRIBUTING.md). Do not upload a local env file or demo data.

## 2. Set the deployment contract

Choose one of the configurations below. Keep both template selectors identical. Restart after changes, and rebuild whenever public variables change. A preview and production each need their own verified settings.

```sh
# Standalone readiness instance
NEXT_PUBLIC_APP_URL=https://assess.example.com
SCOREKIT_TEMPLATE_ID=ai-readiness
NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID=ai-readiness
```

```sh
# Capability under a nested path
NEXT_PUBLIC_APP_URL=https://example.com/assess
NEXT_PUBLIC_BASE_PATH=/assess
SCOREKIT_TEMPLATE_ID=ai-capability
NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID=ai-capability
```

With a reverse proxy, forward the whole prefix including API requests, assets and framework files to the same application. Preserve the path once. Browser API paths, brand asset URLs and links must agree. Use [template authoring](../06-template-authoring/README.md) to register a new instrument before building.

## 3. Connect permitted services

- Configure a single complete Upstash REST credential pair through your host's secret store. A managed integration may expose the equivalent KV pair. Reports have a one-year store TTL. Confirm this fits your policy before accepting responses.
- For transactional delivery, verify your sending domain, sender and Brevo settings. No other email adapter is selected by the current factory.
- Leave analytics and the optional webhook off unless the owner has approved their destinations, data and purposes. Never configure a previous installation's receiver by default.
- Keep `SCOREKIT_DEMO` unset outside the local development run. [Environment reference](ENV-VARS.md).

## 4. Verify and recover

Test with a clean local checkout and fixtures first. Use an approved staging project, controlled address and fake business details for any provider-backed acceptance. Check heading, answer count, score, reload on a second browser, PDF heading and recipient. Check provider acceptance, actual inbox receipt and any authorised downstream acknowledgement separately. Never retry an ambiguous send automatically. Record the release identifier and result without the report URL or recipient.

If pages load but submission returns 404, compare the browser path, proxy rule and build-time prefix. For a storage error, retain the current submission reference and follow [recovery](READINESS-RECOVERY.md). For a version mismatch, restore the matching approved deployment and content together. Roll back to the last verified build and compatible configuration. Preserve existing records. See [handover](HANDOVER.md).
