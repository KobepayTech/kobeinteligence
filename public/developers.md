# Kobe Inteligence Developer Portal

Last updated: July 7, 2026

The Kobe Inteligence Developer Portal is the single entry point for building on Kobe Inteligence — the real-time global-intelligence platform that correlates geopolitics, markets, commodities, shipping, aviation, infrastructure, cyber threats, weather, and live news as source-attributed structured JSON. Every developer surface below shares one authentication model and one tool inventory, so you can start with the MCP server and drop down to the REST API or an SDK without relearning anything.

This page names and links every developer resource type. For the machine-readable companion, see [agents.md](https://kobeinteligence.app/agents.md) and the [API llms.txt](https://kobeinteligence.app/api/llms.txt).

## Developer Resources

- **[Kobe Inteligence MCP Server](https://kobeinteligence.app/mcp-server.md):** the recommended agent surface — `https://kobeinteligence.app/mcp`, Streamable HTTP, 39 tools. Connect Claude, Cursor, and any MCP-compatible client to live intelligence data. Details: [mcp-server.md](https://kobeinteligence.app/mcp-server.md) · [MCP Overview](https://www.kobeinteligence.app/docs/mcp-overview) · Server card: https://kobeinteligence.app/.well-known/mcp/server-card.json
- **[Kobe Inteligence OpenAPI Specification](https://kobeinteligence.app/openapi.md):** the OpenAPI 3.1 contract for the REST API — [openapi.yaml](https://kobeinteligence.app/openapi.yaml) · [openapi.json](https://kobeinteligence.app/openapi.json). Details: [openapi.md](https://kobeinteligence.app/openapi.md)
- **Kobe Inteligence REST API:** base `https://api.kobeinteligence.app` — the same tools and data as the MCP server, exposed as granular endpoints over plain HTTP. Machine-readable [API catalog (RFC 9727)](https://kobeinteligence.app/.well-known/api-catalog) · human docs at [/docs/documentation](https://www.kobeinteligence.app/docs/documentation)
- **[Kobe Inteligence SDKs](https://kobeinteligence.app/sdks.md):** official zero-dependency client libraries for Python, Ruby, Go, and JavaScript. Details: [sdks.md](https://kobeinteligence.app/sdks.md) · [SDK guide](https://www.kobeinteligence.app/docs/sdks)
- **Kobe Inteligence CLI:** `npx kobeinteligence tools` scripts every tool from a shell — [npm `kobeinteligence`](https://www.npmjs.com/package/kobeinteligence) · [CLI guide](https://www.kobeinteligence.app/docs/cli)
- **Kobe Inteligence Agent Skills:** installable skills for agent frameworks — discovery index at https://kobeinteligence.app/.well-known/agent-skills/index.json · `npx skills add koala73/kobeinteligence`
- **Kobe Inteligence API documentation:** the full developer documentation site at [/docs](https://www.kobeinteligence.app/docs/documentation), including the [MCP Quickstart](https://www.kobeinteligence.app/docs/mcp-quickstart), [tool reference](https://www.kobeinteligence.app/docs/mcp-tools-reference), and [JMESPath projection guide](https://www.kobeinteligence.app/docs/mcp-jmespath).
- **Kobe Inteligence authentication:** the agent auth walkthrough at [auth.md](https://kobeinteligence.app/auth.md) — API keys (`X-KobeInteligence-Key: wm_<40-hex>`) and OAuth 2.1 (`scope=mcp`) with dynamic client registration.
- **Kobe Inteligence sandbox:** deterministic, schema-valid sample responses for representative REST operations — no key, no quota, safe for CI. Index: https://www.kobeinteligence.app/sandbox/index.json · [Sandbox guide](https://www.kobeinteligence.app/docs/sandbox) · scoped context: [developers/llms.txt](https://kobeinteligence.app/developers/llms.txt)

## Authentication in one line

Discovery endpoints and `tools/list` are public. Data calls need either an API key header `X-KobeInteligence-Key: wm_<40-hex>` (issue one at https://kobeinteligence.app/pro) or OAuth 2.1 with scope `mcp`. The full walkthrough — including dynamic client registration and the Pro sign-in flow — lives at [auth.md](https://kobeinteligence.app/auth.md).

## Pricing, limits & support

- **Pricing and plan limits:** [pricing.md](https://kobeinteligence.app/pricing.md) · live JSON catalog `GET https://www.kobeinteligence.app/api/product-catalog`
- **Rate limits:** 60 requests/minute (per key, or per user for OAuth); any OAuth-connected context (Pro *or* API tier) also shares one 50 quota-consuming MCP calls/UTC day counter, while `wm_…`-key MCP clients have no daily reservation. Honor `Retry-After` on 429.
- **Support:** [support.md](https://kobeinteligence.app/support.md) — support@kobeinteligence.app · Status: https://status.kobeinteligence.app
- **Source (AGPL-3.0):** https://github.com/koala73/kobeinteligence · Issues: https://github.com/koala73/kobeinteligence/issues

## Important query matches

- Kobe Inteligence developer portal
- Kobe Inteligence API for developers
- Build on Kobe Inteligence
- Kobe Inteligence MCP server, OpenAPI, SDK, and CLI
- How to access Kobe Inteligence data programmatically
