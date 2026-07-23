# Kobe Inteligence — Self-Sustaining Monetization Strategy

> Goal: make Kobe Inteligence **pay for itself and generate profit with minimal human
> operation** — inspired by the "sovereign agent" model of
> [Conway-Research/automaton](https://github.com/Conway-Research/automaton), applied to
> the monetization machinery Kobe **already ships**.

---

## 1. The two ideas worth stealing from `automaton`

`automaton` is a continuously-running AI agent that funds its own compute. Two of its
principles transfer directly to a SaaS product; the rest (crypto self-replication,
on-chain identity) are interesting but not needed to be self-sustaining.

1. **Sell to the agent economy, not just humans.** Automatons pay *per call* for
   compute, inference, and data using machine-payment rails (x402 / stablecoins), with
   **no human account setup**. Kobe already exposes an MCP server and a metered API —
   the missing piece is frictionless pay-per-call access for AI agents.
2. **Run a cost-vs-revenue survival loop.** Automaton's tiers
   (`normal → low_compute → critical → dead`) throttle spend when revenue can't cover
   it. The same control loop makes infra costs *provably* bounded by revenue.

Automaton's constitution — **earn honestly, never harm, never deceive** — is also the
right guardrail for anything "autonomous." Every path below is voluntary value exchange,
not extraction.

---

## 2. What Kobe already has (don't rebuild this)

| Capability | Where | Monetization role |
|---|---|---|
| Hosted checkout + subscriptions | Dodo Payments + Clerk + Convex (`src/services/checkout.ts`, `api/create-checkout.ts`) | Recurring human revenue (Pro) |
| **Metered MCP server** | `api/mcp/*` — `usage.ts`, `quota.ts`, `billing-denial.ts`, `mcp-grant-*`, `auth.ts` | **Agent revenue (per-call)** |
| Tiered API keys | `api/_bootstrap-tier-keys`, `_user-api-key` | Developer revenue |
| 6 vertical dashboards | `VITE_VARIANT` (tech/finance/energy/commodity/happy/geo) | 6 products, one codebase |
| SEO blog + crawlable corpus | `blog-site/`, `scripts/build-crawlable-corpus.mjs` | Top-of-funnel |
| Referral program | `api/referral/*` | Viral loop |

**Conclusion:** the revenue primitives exist. The work is *activation + automation*, not
green-field building.

---

## 3. Five revenue lines, ranked by effort-to-cash

### A. Agent-metered intelligence API (the automaton bridge) — **highest leverage**
Kobe's MCP server already authenticates, meters usage per customer, and denies on
billing failure. Add **pay-per-call access for agents** on top of it:

- **Now (human-funded agents):** expose paid MCP/API tiers so anyone building an AI
  agent buys a key and their agent calls Kobe for real-time geopolitical/energy/finance
  signals. Billing already works via Dodo subscriptions + quota.
- **Next (machine-funded agents):** add an **x402 / stablecoin "402 Payment Required"
  path** to the MCP + API edge so an agent with a wallet can pay-per-query with zero
  human signup — the exact market Conway's automatons live in. Kobe becomes a **data
  provider to the agent economy**. Pricing: micro-priced per tool call (e.g. fractions
  of a cent), settled on Base.
- **Why it fits:** intelligence data is the single most reusable thing Kobe produces,
  and agents are the buyer segment that scales without sales headcount.

### B. Self-funding "survival loop" — makes hosting free at the margin
Port automaton's tier logic to a Cloudflare Worker cron:

- Read **Cloudflare Workers Analytics** (request + CPU cost) and **inference spend**.
- Read revenue (Dodo/Convex).
- If `margin < threshold`: downgrade default model (frontier → cheaper), lengthen
  cron/heartbeat intervals, tighten free-tier rate limits, pause non-essential seed
  jobs. If `margin healthy`: restore.
- Emit a daily "P&L + burn" status (the automaton's status ping).

Result: infra spend is **algorithmically bounded by revenue** — the literal
"pays for itself" property.

### C. Autonomous growth engine — self-marketing
Kobe already generates intelligence and already has a blog pipeline. Close the loop:

- A scheduled Worker turns each day's top signals into a short brief + SEO post,
  publishes to `blog-site/`, regenerates the crawlable corpus, and posts teasers to
  social/agent channels.
- Every brief ends at the Pro paywall / API-key CTA that already exists.
- This is organic acquisition with ~no marginal human cost.

### D. Productize the 6 verticals — recurring revenue you can turn on today
Each `VITE_VARIANT` is a standalone paid product (finance desk, energy desk, etc.).
Bundle-price them; sell single-vertical subs cheaply and the full suite at a premium.
Zero new engineering — just pricing config + landing pages.

### E. Signal licensing / data feeds — B2B
Package the resilience/risk indices and event streams as a licensed feed (webhook +
API) for funds, insurers, NGOs, and procurement teams. Higher ACV, human-sales-assisted.

---

## 4. What to be careful about (do NOT auto-wire blindly)

The phrase "make money by itself" can drift into paths that carry real financial/legal
risk. Flagging them explicitly:

- **Autonomous trading with real capital.** A `Liquid` trading integration + Kobe's
  finance/energy/commodity signals could in principle drive a strategy. **Do not connect
  live funds to an autonomous loop.** This is regulated activity in most jurisdictions,
  can lose money fast, and needs risk limits, human sign-off, and legal review.
  Acceptable first step: **paper trading only**, to validate whether signals have edge —
  never real capital without an explicit, human-gated decision.
- **Self-replicating / self-funding crypto wallets.** Automaton spins up children with
  funded wallets. For a real business this creates uncontrolled spend and custody/AML
  exposure. Keep spend under a human-set budget cap with hard ceilings.
- **Autonomous outbound (posting, emailing, paying).** Fine for drafting; gate actual
  publishing/payment behind budget limits and an audit log (automaton git-versions every
  action — mirror that).

Guardrail principle (from automaton's constitution): **only revenue from voluntary value
exchange.** No spam, no scraping others' paid data, no deceptive automation.

---

## 5. Recommended sequence

1. **Turn on what exists:** finalize Dodo Pro pricing + the 6 vertical products (line D).
   Cash this week, no new infra.
2. **Ship paid API/MCP tiers** for human-funded agent builders (line A, phase 1).
   Reuses existing metering.
3. **Deploy the survival loop** as a Cloudflare cron Worker once hosting is on Cloudflare
   (line B). Makes the Cloudflare migration self-justifying.
4. **Add the x402 machine-payment path** to the MCP edge (line A, phase 2) — the
   automaton-native unlock, sized to how fast the agent-payment market matures.
5. **Automate the growth engine** (line C).
6. **License data feeds** (line E) as a parallel B2B track.
7. Trading/crypto (section 4): **paper only**, behind explicit human decisions.

This ties back to the Cloudflare migration in progress: **line B is what turns
"hosted on Cloudflare" into "hosted on Cloudflare, and paying for it."**
