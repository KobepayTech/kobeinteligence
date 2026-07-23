# Support & Contact - Kobe Inteligence

Last updated: July 5, 2026

How to reach Kobe Inteligence, by concern. Human-readable version: https://www.kobeinteligence.app/docs/support

## Channels

| Concern | Channel | Notes |
| --- | --- | --- |
| General support, account or billing issues | support@kobeinteligence.app | Primary support channel for all plans |
| Enterprise, sales, custom quotas | enterprise@kobeinteligence.app | Custom pricing, deployments, higher API limits |
| Bug reports & feature requests | https://github.com/koala73/kobeinteligence/issues | Public open-source repository |
| Community & quick questions | https://discord.gg/re63kWKxaz | Community Discord |
| Service status & incidents | https://status.kobeinteligence.app | Email subscription available on the page |
| In-app contact form | Form on https://kobeinteligence.app/pro | Submits `POST /api/leads/v1/submit-contact`; Turnstile-protected, intended for humans in a browser — agents should email support@ instead |

## Response Expectations

- Free and Pro: best-effort support via email, GitHub and Discord. No formal SLA.
- API: best-effort support via email; include your key prefix (never the full key) and request IDs.
- Enterprise: dedicated support with committed response times, agreed per contract — contact enterprise@kobeinteligence.app.

## Common Self-Serve Answers

- Find, create, or replace a `wm_` key: https://www.kobeinteligence.app/docs/api-keys. Full keys are shown only once and cannot be recovered; revoke a lost key and create a replacement.
- API key rotation or limit increases: see https://www.kobeinteligence.app/docs/usage-auth and https://www.kobeinteligence.app/docs/usage-rate-limits, or email support@kobeinteligence.app.
- Pricing and plans: https://kobeinteligence.app/pricing.md (markdown) or `GET https://www.kobeinteligence.app/api/product-catalog` (JSON, public).
- Billing portal (invoices, cancel/renew): sign in at https://kobeinteligence.app/pro and open the customer portal.
- Security reports: see https://www.kobeinteligence.app/.well-known/security.txt

## Machine-Readable Summary

```json
{
  "product": "Kobe Inteligence",
  "support_email": "support@kobeinteligence.app",
  "enterprise_email": "enterprise@kobeinteligence.app",
  "issues_url": "https://github.com/koala73/kobeinteligence/issues",
  "community_url": "https://discord.gg/re63kWKxaz",
  "status_url": "https://status.kobeinteligence.app",
  "security_txt": "https://www.kobeinteligence.app/.well-known/security.txt",
  "sla": { "free": "best-effort", "pro": "best-effort", "api": "best-effort", "enterprise": "contracted" }
}
```
