# MiroFish — vendored

Upstream: <https://github.com/666ghj/MiroFish>
Vendored commit: `b5b53acc57189a4a42e44a23e149dc655c98fe82`
License: AGPL-3.0 (see `LICENSE`) — same licence as the rest of this
repository, so no compatibility work was needed.

## Why this is here

MiroFish is an agent-based social simulation engine: it builds a knowledge
graph from seed material, generates a population of LLM agents with
personalities and memory, and lets them interact so that collective behaviour
emerges. It is powered by [OASIS](https://github.com/camel-ai/oasis) from the
CAMEL-AI team.

DiraOS needed exactly this, and did not have it.

The DiraOS national digital twin (`src/config/dira/twin.ts`) is a **macro,
top-down** model: elasticities describe how a change in one aggregate
propagates to another. It can tell you that agro-processing capacity moving
10% lifts GDP by *x*%. What it structurally cannot tell you is whether
Tanzanians will *use* the cold chain, whether farmers will switch crops,
whether citizens will adopt the digital services, or whether a policy is
publicly acceptable enough to survive delivery.

That is a real blind spot, not a cosmetic one: a policy can be economically
optimal in the twin and still fail on adoption.

MiroFish supplies the **micro, bottom-up** half. A DiraOS scenario is
rehearsed against a simulated population; the population's response becomes a
*realisation coefficient* that modulates the twin's levers.

```
DiraOS twin        →  what the intervention does, if it lands as planned
MiroFish agents    →  whether it lands as planned
```

See `src/services/dira/behaviour.ts` for the coupling model and
`src/services/dira/mirofish-client.ts` for the transport.

## Kept intact on purpose

The tree is vendored **unmodified** so upstream changes remain pullable:

```bash
git remote add mirofish https://github.com/666ghj/MiroFish.git
git fetch mirofish
# diff/merge into mirofish/ as needed
```

Nothing in `src/` imports from this directory. The integration is over HTTP
against the service's own API, so a version bump here cannot break the
TypeScript build.

`.github/` was not vendored — upstream CI workflows are not ours to run.

## Running it

MiroFish is a Python 3.11–3.12 Flask service plus its own frontend, and it is
**optional**. DiraOS runs without it; scenarios simply have no behavioural
layer, and `src/services/dira/behaviour.ts` falls back to a neutral
realisation of 1.0.

```bash
cd mirofish
cp .env.example .env      # LLM_API_KEY, LLM_BASE_URL, LLM_MODEL_NAME, ZEP_API_KEY
npm run setup:all
npm run dev               # backend on :5001, its own frontend on :3000
```

Or `docker compose up -d` from this directory.

Point DiraOS at it with `VITE_MIROFISH_BASE_URL` (defaults to
`http://localhost:5001`).

## Cost and scope warnings

- Every agent turn is an LLM call. Upstream advises staying under 40 rounds
  while getting a feel for it; a large population over many rounds gets
  expensive quickly.
- It needs a Zep Cloud key for graph memory.
- The simulation is a **closed sandbox**. Agents interact only with each other
  inside the simulated platforms; nothing is posted to any real service. Keep
  it that way — the value here is rehearsal, and the DiraOS integration treats
  every output as `simulated` provenance for exactly that reason.
