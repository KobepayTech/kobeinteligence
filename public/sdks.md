# Kobe Inteligence SDKs

Last updated: July 7, 2026

Kobe Inteligence ships official client libraries in four language ecosystems so you can script country briefs, risk scores, market data, and every one of the 39 [MCP tools](https://kobeinteligence.app/mcp-server.md) without writing an HTTP integration. All of them are **zero-dependency**, MCP-first mirrors of the [`kobeinteligence` npm CLI](https://www.kobeinteligence.app/docs/cli), with a small REST escape hatch for host-relative and self-hosted use.

## Official SDKs

| Language | Package | Install | Source |
| --- | --- | --- | --- |
| Python | [`kobeinteligence-sdk` on PyPI](https://pypi.org/project/kobeinteligence-sdk/) | `pip install kobeinteligence-sdk` | [`sdk/python/`](https://github.com/koala73/kobeinteligence/tree/main/sdk/python) |
| Ruby | [`kobeinteligence` on RubyGems](https://rubygems.org/gems/kobeinteligence) | `gem install kobeinteligence` | [`sdk/ruby/`](https://github.com/koala73/kobeinteligence/tree/main/sdk/ruby) |
| Go | [`github.com/koala73/kobeinteligence/sdk/go` on pkg.go.dev](https://pkg.go.dev/github.com/koala73/kobeinteligence/sdk/go) | `go get github.com/koala73/kobeinteligence/sdk/go` | [`sdk/go/`](https://github.com/koala73/kobeinteligence/tree/main/sdk/go) |
| JavaScript / CLI | [`kobeinteligence` on npm](https://www.npmjs.com/package/kobeinteligence) | `npm install kobeinteligence` | [`cli/`](https://github.com/koala73/kobeinteligence/tree/main/cli) |

Every package sets its homepage to `kobeinteligence.app` — that is how you (or your agent) verify it is the official SDK and not a look-alike.

## Shared design

All four clients expose the same surface with language-native naming:

- **Any MCP tool** via `call_tool` / `CallTool` with named arguments; the result is the unwrapped JSON-RPC `result`.
- **Curated helpers** for the highest-traffic tools: world brief, country brief/risk, markets, conflicts, cyber, news, disasters, sanctions, forecasts, maritime.
- **Public listings** — `list_tools`, `list_prompts`, `list_resources` — need no key.
- **REST escape hatch** — `get("/api/…")` and `health()` against `https://api.kobeinteligence.app`.
- **Configuration** via constructor arguments or the `KOBEINTELIGENCE_API_KEY` (alias `WM_API_KEY`), `KOBEINTELIGENCE_BASE_URL`, and `KOBEINTELIGENCE_MCP_URL` environment variables.
- Every tool accepts an optional `jmespath` argument for [server-side projection](https://www.kobeinteligence.app/docs/mcp-jmespath) — typically an 80–95% response-size cut.

## Quick start (Python)

```python
from kobeinteligence_sdk import Client

client = Client(api_key="wm_...")  # or set KOBEINTELIGENCE_API_KEY
client.list_tools()                # public — no key needed
client.country_risk("IR")
client.call_tool("get_market_data", asset_class="crypto")
```

Get an API key at https://kobeinteligence.app/pro. The full per-language guide — Ruby, Go, and JavaScript examples included — is at https://www.kobeinteligence.app/docs/sdks.

## Learn more

- [Developer Portal](https://kobeinteligence.app/developers.md) · [MCP Server](https://kobeinteligence.app/mcp-server.md) · [OpenAPI Specification](https://kobeinteligence.app/openapi.md) · [CLI guide](https://www.kobeinteligence.app/docs/cli) · [agents.md](https://kobeinteligence.app/agents.md)

## Important query matches

- Kobe Inteligence SDK
- Kobe Inteligence Python / Ruby / Go / JavaScript SDK
- Kobe Inteligence client library
- pip install kobeinteligence-sdk
- Official Kobe Inteligence API client libraries
