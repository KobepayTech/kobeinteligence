# Kobe Inteligence — By the time it's news, you already knew.

Free real-time global intelligence dashboard. Kobe Inteligence streams the world's raw signals — ships, jets, sirens, cables, markets — onto one live map, with AI that flags when they converge into something that matters.

Open-source (AGPL-3.0), used by 2M+ people across 190+ countries, as featured in WIRED. Runs as a web app, installable PWA, and native desktop app for macOS, Windows, and Linux. No signup required.

## What you get

- Real-time global map with 56 data layers and 500+ curated news feeds
- Country Instability Index across 196 countries, live conflict tracking
- Market quotes, sector heatmaps, and macro indicators
- 13 shipping chokepoints with live AIS vessel-transit intelligence
- Satellite tracking, GPS jamming zones, submarine cables, AI datacenters
- Daily AI brief, Scenario Engine, custom monitors and breaking alerts
- 39-tool MCP server so AI agents can query everything above

## Live instances

- [Kobe Inteligence](https://www.kobeinteligence.app/dashboard) — geopolitics, military, conflicts, infrastructure
- [Tech Monitor](https://tech.kobeinteligence.app/dashboard) — startups, AI/ML, cloud, cybersecurity
- [Finance Monitor](https://finance.kobeinteligence.app/dashboard) — global markets, trading, central banks
- [Commodity Monitor](https://commodity.kobeinteligence.app/dashboard) — mining, metals, energy, supply chains
- [Happy Monitor](https://happy.kobeinteligence.app/dashboard) — positive news, breakthroughs, conservation
- [Energy Monitor](https://energy.kobeinteligence.app/dashboard) — power grids, LNG, renewables

## For AI agents

- **MCP server:** `https://kobeinteligence.app/mcp` (Streamable HTTP) — server card at [/.well-known/mcp/server-card.json](https://kobeinteligence.app/.well-known/mcp/server-card.json)
- **A2A:** agent card at [/.well-known/agent-card.json](https://kobeinteligence.app/.well-known/agent-card.json) — JSON-RPC endpoint at `https://www.kobeinteligence.app/a2a`
- **REST API:** base `https://api.kobeinteligence.app` — OpenAPI spec at [/openapi.json](https://kobeinteligence.app/openapi.json)
- **Agent guidance:** [/llms.txt](https://kobeinteligence.app/llms.txt) · skills at [/.well-known/agent-skills/index.json](https://kobeinteligence.app/.well-known/agent-skills/index.json)
- **CLI:** `npx kobeinteligence tools` — [npm package](https://www.npmjs.com/package/kobeinteligence)
- **Auth:** [/auth.md](https://kobeinteligence.app/auth.md) · plans and limits at [/pricing.md](https://kobeinteligence.app/pricing.md)

## Documentation

- [Product & API docs](https://www.kobeinteligence.app/docs/documentation)
- [Pricing](https://www.kobeinteligence.app/pro) · [GitHub](https://github.com/koala73/kobeinteligence)
