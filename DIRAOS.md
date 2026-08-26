# DiraOS 2050

**Track Tanzania. Understand Tanzania. Simulate Tanzania.**

DiraOS turns the Tanzania National Development Vision 2050 (*Dira ya Taifa ya
Maendeleo 2050*) from a 78-page document into a working execution system.

It exists to answer five questions, continuously:

1. Where are we now?
2. Where should we be by now?
3. Are we moving fast enough to reach 2050?
4. What opportunities is the gap creating?
5. What happens if Tanzania makes a particular investment or policy decision?

The Vision itself asks for this. Dira 2050 calls for implementation based on
measurable results, phased priorities and institutional coordination, and
explicitly proposes a digital Monitoring, Evaluation and Learning system using
AI, GIS and real-time data analytics. DiraOS is that layer, built on the World
Monitor platform.

---

## The central design decision: provenance is part of the data model

A national reporting system fails the moment a model estimate is mistaken for a
measurement. So in DiraOS every number carries where it came from, in the type
system, not in a footnote:

| Provenance | Meaning |
|---|---|
| `dira-2050` | Stated in the Vision document. Authoritative. |
| `official` | Published by NBS, BoT, MoFP, TRA, TANESCO, TCRA. |
| `nowcast` | Produced by the DiraOS nowcast model from higher-frequency proxies. |
| `simulated` | Produced by the simulation engine under stated assumptions. |
| `seed-estimate` | Placeholder carried so the engines run before real feeds exist. |

This propagates all the way to the UI: official values and modelled values are
styled differently, the aggregate reports what share of the picture is modelled,
and any screen resting on placeholders shows a seed-data banner.

> **Current status: every baseline in this repository is a `seed-estimate`.**
> The 2050 *targets* are real and come from the Vision. The *baselines* and
> national levels are order-of-magnitude placeholders so the system is
> demonstrable end to end. They are not statistics and must be replaced before
> any DiraOS output informs a decision. See [Wiring real data](#wiring-real-data).

---

## Architecture

```
                    ┌─────────────────────────────────┐
                    │        Dira 2050 encoded         │
                    │  goals · targets · drivers ·     │
                    │  sectors · regions               │
                    └────────────────┬────────────────┘
                                     │
                    ┌────────────────▼────────────────┐
                    │     National digital twin        │
                    │  35 nodes, 70 elasticity edges   │
                    └────────────────┬────────────────┘
                                     │
        ┌────────────────────────────┼────────────────────────────┐
        ▼                            ▼                            ▼
   ┌─────────┐                 ┌──────────┐                ┌────────────┐
   │  TRACK  │                 │  THINK   │                │  SIMULATE  │
   │         │                 │          │                │            │
   │trajectory                 │opportunity                │ simulator  │
   │nowcast  │                 │          │                │ budget     │
   └────┬────┘                 └─────┬────┘                └──────┬─────┘
        │                            │                            │
        │                            │                            ▼
        │                            │                    ┌────────────┐
        │                            │                    │  REHEARSE  │
        │                            │                    │            │
        │                            │                    │ behaviour  │
        │                            │                    │ ← MiroFish │
        │                            │                    └──────┬─────┘
        │                            │                            │
        └────────────────────────────┼────────────────────────────┘
                                     ▼
                    ┌─────────────────────────────────┐
                    │   cycle · copilot · panels       │
                    └─────────────────────────────────┘
```

### The twin is the load-bearing idea

`src/config/dira/twin.ts` encodes Tanzania's economy as a directed graph: 35
indicator nodes joined by ~70 edges, each carrying an elasticity (a 1% change
here produces an *x*% change there), a lag in years, and a written rationale.

This one structure is why scenario simulation, project appraisal, policy testing
and budget optimisation are not four separate systems. They differ only in which
node gets shocked and by how much:

| Question | Node shocked |
|---|---|
| +5,000 MW of generation | `energy.generation` |
| A new railway | `transport.freight_capacity` |
| Agricultural productivity +30% | `agriculture.productivity` |
| Digital government by 2035 | `digital.gov_services` |
| TZS 10tn budget | every channel node, searched |

A shock propagates along the edges, damped by elasticity and gated by lag, until
it reaches the nodes the Dira 2050 targets are measured on. The propagation
walks acyclic paths only, which both guarantees termination on a graph that
genuinely contains feedback loops (tax revenue funds energy, which grows GDP,
which raises tax revenue) and stops one mechanism being counted twice in a
chain.

Every result carries the causal path that produced it, so the system can always
answer *why*:

```
Installed generation capacity → Manufacturing output → GDP
```

---

## The engines

### TRACK — `trajectory.ts`, `nowcast.ts`

**Trajectory** draws the required path from the 2025 baseline to the 2050 target
— geometric for compounding quantities like GDP, arithmetic for bounded rates
like literacy — and compares the latest observation against it. It reports the
gap, the status, the pace achieved, the pace now required, and the probability
of arriving.

The probability model expresses the projection as a fraction of the required
journey and reads it off a normal distribution whose spread *narrows as the
deadline approaches*. Early on, almost any shortfall is recoverable; by 2049 the
projection is close to destiny. A target one full gap short of trajectory with
25 years left is roughly a 1-sigma miss.

One guard worth knowing about: annualising a growth rate over a window of days
produces nonsense (a 5% move one day after baseline implies a CAGR of billions of
percent). Below a six-month window the engine reports `paceMeasurable: false`
and projects from the *planned* pace instead — using the level evidence it has
without inventing momentum it does not.

**Nowcast** exists because Tanzania cannot publish GDP, poverty and life
expectancy monthly. A dashboard that waits for them is always reporting last
year. So DiraOS carries two numbers per target — the official measurement and a
model estimate built from proxies that *are* frequent: tax collections,
electricity consumption, port throughput, mobile money volumes.

The two are never merged. Confidence multiplies four independent penalties:

- **coverage** — how much of the proxy set reported
- **freshness** — how stale each reading is against its own publication lag
- **dispersion** — how much the proxies disagree with each other
- **anchor age** — how long since the official release being extrapolated from

A nowcast only displaces the official figure on screen when it is both confident
and genuinely more current.

### THINK — `opportunity.ts`

Colouring a target red says almost nothing. This engine takes the next step:
this target is behind, *these* bottlenecks are why, and closing them in *this
region* is a sized, investable proposition.

Dira 2050 says priority sectors should be assessed on their ability to generate
jobs, exports and GDP, their linkages with other sectors, and their value
addition. DiraOS scores on exactly those five criteria rather than inventing its
own — so a high-scoring opportunity is high-scoring in the Vision's own terms.

Four of the five are **measured, not asserted**: the intervention is run through
the twin and the effect read off the employment, export and GDP nodes, with
linkage breadth taken from how far the shock travels. Only value addition is a
property of the intervention type.

Scores are then weighted by urgency — an opportunity relieving an off-track
target scores above the same opportunity aimed at something already on track.
That is what makes the engine gap-driven rather than a static sector ranking.

### SIMULATE — `simulator.ts`, `budget.ts`

**Simulator** applies levers to the twin and reports, per target, the baseline
2050 projection, the scenario projection, and the change in probability of
arriving. Values are clamped to natural bounds so no shock can push a share of
population above 100%.

**Budget** answers "given TZS 10 trillion, where should it go?" The search is
greedy on marginal impact: the budget is cut into chunks and each goes to
whichever channel buys the most additional Vision progress *given everything
allocated so far*. Because every channel has diminishing returns and an
absorptive cap, a channel that wins the first chunk stops winning once
saturated, and the portfolio spreads on its own.

Greedy is deliberate over a global search: with concave returns and an additive
objective it lands at or near the optimum, it is fast enough for an interactive
UI, and — unlike a black-box optimiser — every chunk placed can be explained to
a finance ministry.

### REHEARSE — `behaviour.ts`, `rehearsal.ts`, `mirofish-client.ts`

The twin has a blind spot, and it is not a small one: it says what an
intervention does *if it lands*. It has no representation of whether it lands
at all. Farmers may not switch crops. Citizens may not use the digital channel.
A policy can be economically optimal in the twin and fail entirely on adoption.

So DiraOS vendors [MiroFish](mirofish/VENDORED.md) — an agent-based social
simulation engine (AGPL-3.0, powered by CAMEL-AI's OASIS). A plan is rehearsed
against a population of LLM agents with personalities and memory, and their
response becomes a **realisation coefficient** that modulates the planned lever.

```
DiraOS twin      →  what the intervention does, if it lands as planned
MiroFish agents  →  whether it lands as planned
```

**Why it is a delta model.** The obvious coupling — multiply the lever by the
adoption rate — is wrong. The twin's elasticities are empirical priors that
*already* embed a typical adoption response, so multiplying again counts it
twice and makes every intervention look weaker than the evidence says. Instead
the model measures deviation from the adoption already assumed: a population
adopting at the reference rate returns exactly 1.0 and changes nothing. Only
unusual enthusiasm or unusual resistance moves a plan.

Three further properties matter:

- **Salience gates the signal.** A population that barely engaged has not told
  you much, so their response barely moves the plan.
- **Confidence damps the adjustment.** Small panels, short runs and split
  opinion pull the coefficient back toward 1.0. An uncertain signal must not
  swing a decision.
- **A missing rehearsal is never a negative one.** Unrehearsed levers pass
  through untouched, and a deployment without MiroFish behaves exactly as it
  did before.

`rehearsal.ts` runs each scenario twice — as planned and as expected to be
received — and ranks options by **delivered** impact rather than planned
impact. The interesting output is `rankingChanges()`: the plans that look best
on the twin alone but are not what the population will actually deliver.

MiroFish is **optional**. It is a Python service reached over HTTP; nothing in
`src/` imports from the vendored tree, so upstream updates cannot break the
TypeScript build.

### MOBILISE — `market-gap.ts`, `opportunity-book.ts`, `connectors.ts`

DiraOS has two equal sides. Everything above asks whether institutions are
delivering Dira 2050. This side asks what Tanzanian businesses could build,
produce, supply and export in order to get there — which is closer to what the
Vision calls for, since it treats private delivery as central to
implementation rather than incidental to it.

**The identity.** For any product, apparent domestic demand is an accounting
identity:

```
demand = domestic production + imports − exports ± inventory change
```

From it fall three opportunities, which overlap and so cannot simply be added:
import substitution, export headroom, and public demand already budgeted but
not yet awarded. The engine nets the overlap — public buyers are part of
domestic demand, so the procurement gap is only additive to the extent it is
not already inside the substitutable imports.

**The distinction that makes it honest.** The naive version of this engine
reads every import as a missed opportunity, and tells a country importing jet
engines that it has a jet-engine industry waiting to be built. That is worse
than useless: it sends capital at things the country cannot competitively
make.

So no import becomes an opportunity until it passes a feasibility screen —
local inputs, technology accessibility, existing skills, achievable scale.
Below the floor the substitutable share is **zero**, not a smaller number, and
the market is reported as *not viable* however large the import bill. A
moderately feasible product is partly substitutable rather than wholly.

Opportunities are then scored on the Vision's own prioritisation framework —
jobs, exports, GDP, inter-sector linkages, value addition — with the
market-facing criteria measured from the gap and only the Dira criteria
supplied by judgement. Every score returns its per-criterion contributions,
because a ranking a ministry cannot interrogate is one it will not act on.

**Books.** Each ministry, region and sector gets an opportunity book. Regional
books scale the national gap by population *and* by whether the region has an
existing base in the sector — the same opportunity is genuinely worth
different amounts in different places.

**Lifecycle.** Every opportunity carries a stage from `negotiated` through
`financed`, `planned`, `upcoming`, `open`, `awarded` to `implementing`. The
commercially valuable window is the pre-tender one, which is why the lifecycle
is modelled at all rather than only listing open tenders.

**Connectors.** `connectors.ts` declares the sources — NeST (OCDS), UN
Comtrade, FAOSTAT, NBS supply/use tables, IATI, World Bank procurement — as
data, with normalisers that convert each native format into common records.
The normalisers are pure and tested; **no connector is live**, and
`connectorReadiness()` reports that honestly so a gap built on zero sources
cannot look like one built on six.

`classification.ts` is the least glamorous file here and one of the most
important: without an HS↔CPC↔ISIC↔UNSPSC↔CPV crosswalk, a tender for HDPE
pipes, the import line for HDPE pipes and the factory that could make them are
three unrelated rows in three unrelated systems.

### The execution structure — `institutions.ts`, `regions.ts`

A KPI dashboard tells you a target is off track. It cannot tell you *whose*
target it is or *where* it is failing. Two axes fix that:

```
DIRA 2050 → Goal → Target/KPI
                     │
           ┌─────────┴─────────┐
      Institution           Region
           │                   │
      Dept/Agency          District/LGA
           │                   │
           └─────────┬─────────┘
                  Project
                     │
               Monthly result
```

- **Government axis** — the Government Portal reports 325 MDAs. That census is
  recorded by category, and `censusCoverage()` reports how much of it DiraOS
  has actually loaded, so a register covering a fraction of the state cannot
  be mistaken for a complete one. Responsibility links are many-to-many with
  roles (lead, implementer, contributor, data provider, oversight): a solar
  irrigation programme is led by Agriculture, contributed to by Energy and
  Water, implemented by regional government. Forcing one owner per target is
  what makes accountability frameworks unusable.
- **Geographic axis** — 31 regions, 26 Mainland and 5 Zanzibar, following the
  NBS/OCGS statistical structure rather than the Portal's Mainland-only
  administrative listing, because that is the structure the Dira indicators
  are measured on.

### Operating layer — `cycle.ts`, `copilot.ts`

**Cycle** runs the monthly national loop: collect, validate, nowcast,
recalculate, detect opportunities, detect risks, simulate, report. It produces
the monthly report with a headline trajectory score, movement counts against
last month, risks graded by probability, and the GDP forecast.

The monthly cadence is a DiraOS design choice. Dira 2050 structures
implementation around a 25-year plan feeding five-year and annual plans; DiraOS
adds a faster operational layer beneath them so drift is visible in weeks rather
than at the next five-year review.

**Copilot** routes natural-language questions to the right engine. It is
deliberately a *deterministic intent router*, not an LLM call — routing and
assembling a cited, factual answer is something a rule set does reliably,
cheaply, offline and, critically for a government system, reproducibly. The same
question returns the same numbers every time and nothing is invented.

An LLM layer belongs *on top*: paraphrasing questions into these intents and
rendering the structured answer into fluent English or Kiswahili. The numbers
stay the engines' work.

---

## Screens

All six panels ship **disabled by default** — DiraOS is a national execution
surface, not global situational awareness. Enable them in panel settings.

| Panel | Answers |
|---|---|
| Command Centre | Where the Vision stands against where it should |
| Goals & KPIs | Every target: baseline, current, required now, P(2050) |
| Will We Reach 2050? | Probability, shortfall, acceleration needed, arrival year |
| Investment Opportunities | Gaps converted into scored, sized propositions |
| Simulator | Preset scenarios and their effect on the targets |
| Budget Simulator | Optimised allocation versus an even split |
| Behavioural Rehearsal | How much of each plan the population will actually deliver |
| Opportunity & Demand | What Tanzania needs, who supplies it, and what the gap is worth |

---

## Wiring real data

DiraOS is built to receive real data; nothing about the engines assumes
placeholders. In rough priority order:

1. **Target baselines** — `src/config/dira/vision.ts`. Replace each
   `seed-estimate` baseline with the official series and set
   `provenance: 'official'`. This alone makes the TRACK layer real.
2. **Observation feed** — `src/services/dira/store.ts`. Call `setObservation()`
   from NBS/BoT/TRA releases instead of `loadSeedObservations()`.
3. **National levels** — `src/config/dira/baseline-levels.ts`. Population,
   workforce, exports, generation capacity. These convert modelled percentages
   into jobs and megawatts.
4. **Nowcast proxies** — feed `ProxyReading`s from the high-frequency series
   already declared per target.
5. **Regional constraints** — `src/config/dira/regions.ts`. Severities are
   currently judgement calls; replace with sector-survey data.
6. **Twin elasticities** — `src/config/dira/twin.ts`. The highest-value
   calibration task: replacing structural priors with coefficients estimated on
   Tanzanian time series. Until then, treat simulation output as a *ranking of
   interventions*, not as forecasts.
7. **Data connectors** — `src/services/dira/connectors.ts`. In order of value:
   NeST first (the only source of budgeted-but-unawarded domestic demand), then
   UN Comtrade (import substitution needs trade lines), then FAOSTAT, NBS,
   IATI and World Bank procurement.
8. **Budget conversion rates** — `src/services/dira/budget.ts`. How much
   physical capacity a shilling buys. The weakest assumption in the system;
   replace with unit costs from real project appraisals.

### What still needs checking against the source document

- **The four national goals** carry `officialWordingVerified: false`. Their
  exact official wording needs transcribing from the PDF; the current labels are
  working groupings for the targets, not quotations.
- **The three pillars** are not yet encoded.
- **The food-production target** is a DiraOS operationalisation. Dira 2050
  states it qualitatively ("among the world's leading food producers"); the
  index and its 4× level are DiraOS assumptions and should be ratified by the
  Ministry of Agriculture.

---

## Working on it

```bash
npm ci                                   # install
npx tsx --test tests/dira-*.test.mts     # 352 DiraOS tests
npm run typecheck                        # tsc --noEmit, strict
npm run lint:boundaries                  # layering rules
npm run lint:safe-html                   # XSS gate
npx vite build                           # bundle
```

### Layout

```
src/types/dira.ts              Domain types (types layer — config may import it)
src/types/dira-behaviour.ts    Behavioural-layer types
src/types/dira-structure.ts    Institution, region and lifecycle types
src/types/dira-market.ts       Market data shapes
src/config/dira/
  vision.ts                    Goals, targets, strategic drivers, sectors
  twin.ts                      The national digital twin
  regions.ts                   28 regions with constraints and strengths
  baseline-levels.ts           National constants for unit conversion
  institutions.ts              325-MDA census and responsibility links
  classification.ts            HS/CPC/ISIC/UNSPSC/CPV crosswalk
  product-markets.ts           Seed markets (placeholders, clearly labelled)
src/services/dira/
  trajectory.ts nowcast.ts     TRACK
  opportunity.ts               THINK
  simulator.ts budget.ts       SIMULATE
  behaviour.ts rehearsal.ts   REHEARSE (+ mirofish-client.ts, rehearsal-store.ts)
  market-gap.ts               MOBILISE (+ opportunity-book.ts, connectors.ts)
  cycle.ts copilot.ts store.ts Operating layer
src/components/Dira*Panel.ts   Screens
src/components/dira/format.ts  Shared formatting
src/styles/dira.css            Panel styles
tests/dira-*.test.mts          Engine tests
mirofish/                      Vendored agent simulator (see VENDORED.md)
```

### Possible next steps

- A dedicated `dira` site variant. Deliberately not done here: `SITE_VARIANTS`
  is coupled to the desktop one-binary contract, `/api/download`, per-variant
  Vercel config, favicons and themes, and `tests/desktop-one-binary-model` fails
  if they drift. It is a self-contained piece of work rather than a line change.
- **Opportunity map** — the regional data carries coordinates ready for the
  existing deck.gl layer system.
- **Ministry dashboards** — targets already carry goal ownership; institutional
  assignment and project tracking are the missing pieces.
- **Project simulator UI** — the engine already accepts arbitrary levers via
  `leverFromPhysicalUnits()`; only the input form is missing.
- **Kiswahili UI** — every target, goal, driver and sector already carries a
  `labelSw`.

---

## Provenance of this work

Built on [World Monitor](https://github.com/koala73/worldmonitor) (AGPL-3.0-only),
which supplies the panel framework, GIS engine, AI services and edge API layer.
This derived work remains under AGPL-3.0-only; see `LICENSE`.

Dira 2050 content is from the Tanzania National Development Vision 2050,
National Planning Commission, 2025.
