# ScoreKit

Build a branded, explainable assessment. A respondent answers questions, sees a scored report in their browser and can download a PDF. Each deployment selects one instrument. Scores come from a deterministic calculation you can inspect and test.

**Start here** · [Run a demo](#run-a-demo) · [Understand the scores](docs/03-engineering/SCORING-MODEL.md) · [Add an assessment](docs/06-template-authoring/README.md) · [Contribute](CONTRIBUTING.md) · [Deploy](docs/04-ops/DEPLOYMENT.md)

## Run a demo

Use Node 22 and pnpm 10.18.3. Install pnpm with `npm install --global pnpm@10.18.3` if your environment needs it. These commands assume a POSIX shell. Start in a fresh checkout with no provider configuration or local env files.

```sh
git clone https://github.com/acc-x/scorekit.git
cd scorekit
pnpm install --frozen-lockfile
SCOREKIT_DEMO=1 pnpm dev --hostname 127.0.0.1
```

Open [the local quiz](http://127.0.0.1:3000/quiz) on the port printed by Next. Use fictional answers. Complete the questions or use **Fill test data & submit** in development, then choose **View demo report**. Read the report, reload it and download the PDF. The demo uses a synthetic identity. It runs on loopback, with delivery, lead forwarding and measurement switched off. Reports stay in the development server's memory for up to 15 minutes. Stopping the process loses them. Never use real client data here.

To try the individual instrument, stop the first server and run the following.

```sh
SCOREKIT_DEMO=1 SCOREKIT_TEMPLATE_ID=ai-capability NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID=ai-capability pnpm dev --hostname 127.0.0.1
```

| Instrument | Questions | Example from the checked-in answers |
|---|---|---|
| Organisation readiness, default | 24 diagnostic + 6 context | 65/120 · 54% · Emerging |
| Individual capability | 13 diagnostic + 4 context | 37/65 · 57% · Applying |

### Inspect a fixed example

With the matching server still running, run **one** command in a second terminal. These sample PDFs are independent of the answers you entered. Each command replaces the ignored local output `apps/web/test-output.pdf`.

```sh
# Readiness
NO_OPEN=1 pnpm --filter web test:pdf
# Capability
FIXTURE=test-fixtures/report-ai-capability.json NO_OPEN=1 pnpm --filter web test:pdf
```

For another port or prefix, set `PORT` and `NEXT_PUBLIC_BASE_PATH` in the second terminal too. If the two template IDs disagree, restart with matching values. If the demo refuses to start, use an empty checkout with no storage variables and the explicit loopback binding above. A normal installation requires a persistent store.

## How it works

1. A [question set](apps/web/src/lib/questions/) determines what is asked. [Core templates](packages/core/src/templates/) supply branding, pillar text, recommendations and optional band definitions.
2. The server checks the submitted diagnostic options, recalculates the score and confirms a saved report. Context answers do not add points. The [score guide](docs/03-engineering/SCORING-MODEL.md) explains the current levels and their limits.
3. The report page and PDF use the selected instrument. Hosted deployments use Upstash for cross-device links. A link grants access to its report. Keep it private.
4. The implemented transactional email provider is Brevo. Provider acceptance, inbox delivery and a confirmed commercial handoff are separate events. An optional webhook makes a best-effort request. A completed assessment alone cannot confirm a CRM record.

## Where to work

| Goal | Start with |
|---|---|
| Understand boundaries and data flow | [Architecture](docs/03-engineering/ARCHITECTURE.md) and [API](docs/03-engineering/API-SPEC.md) |
| Change a brand or question | [Authoring](docs/06-template-authoring/README.md) and [PDF drawing constraints](docs/05-open-source/PDF-RENDERER.md) |
| Verify a change | [Contributing](CONTRIBUTING.md) and [test reference](docs/03-engineering/TESTING.md) |
| Host an instance | [Deployment](docs/04-ops/DEPLOYMENT.md), [configuration](docs/04-ops/ENV-VARS.md) and [handover](docs/04-ops/HANDOVER.md) |
| Discuss an improvement | [Existing issues](https://github.com/acc-x/scorekit/issues) and [pull requests](https://github.com/acc-x/scorekit/pulls) |

## Licence and attribution

The code is available under [Apache 2.0](LICENSE). Before redistributing a branded fork, check the rights for fonts, logos, other third-party assets and customer wording separately. Supply your own identity, policy, links and sender. The bundled example does not authorise use of someone else's branding.
