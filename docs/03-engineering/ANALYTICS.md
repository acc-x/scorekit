# Analytics

ScoreKit uses PostHog for product analytics. The implementation is `apps/web/src/lib/analytics.ts`; this document mirrors that code. If the tracking changes, update this file in the same PR.

## Configuration

| Setting | Value |
|---|---|
| Platform | PostHog |
| Accelerator X project | `135921` |
| Browser host | `https://eu.i.posthog.com` by default |
| Public key env var | `NEXT_PUBLIC_POSTHOG_PROJECT_KEY` |
| Host override env var | `NEXT_PUBLIC_POSTHOG_HOST` |
| Persistence | `memory` (cookieless) |
| Autocapture | Off |
| Automatic pageviews/pageleaves | Off |
| Session recording and surveys | Off |
| Person profiles | `never` |

Analytics is initialised lazily when the first quiz funnel event is captured. If `NEXT_PUBLIC_POSTHOG_PROJECT_KEY` is unset, tracking is disabled and the quiz continues normally.

## Events

| Event | When it fires | Custom properties |
|---|---|---|
| `quiz_started` | The respondent continues from the first quiz intro into the first question. Fires once per mounted quiz attempt; a reload or remount is a new attempt because answers are not persisted. | `template_id`, `quiz_attempt_id`, attribution properties below |
| `quiz_completed` | A submitted assessment has successfully been accepted by `/api/report/create` at the email gate. This means submitted, not merely reaching the end of the questionnaire. It does not depend on webhook or email delivery succeeding. Fires once per `quiz_attempt_id`. | `template_id`, `quiz_attempt_id` when a start is known, attribution properties below |

## Attribution

`apps/web/src/components/AttributionCapture.tsx` stores first-touch attribution in `sessionStorage` when the app loads, because memory-only PostHog persistence would otherwise lose landing-page UTM parameters before completion. Both events include:

- `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term` when present on the entry URL
- `referrer_source`: the referring hostname, or `direct` when there is no referrer
- `referrer_url` and `referring_domain` when a referrer exists

PostHog also adds its standard event properties such as current URL, browser, device and bot classification.

## Privacy and interpretation

- Do not add respondent answers, lead fields, email addresses, names, companies or free text to event properties.
- Memory persistence means there are no analytics cookies and no reliable cross-session identity. Trust aggregate event counts and same-browser-session funnels; treat unique-user and retention figures as approximate.
- Filter bot traffic for human-facing reporting.
