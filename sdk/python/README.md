# kobeinteligence-sdk

Official Python SDK for the [Kobe Inteligence](https://kobeinteligence.app) global-intelligence API — country briefs, risk scores, conflict / cyber / market / news feeds, and every MCP tool, without writing an HTTP integration.

Stdlib-only (zero dependencies), MCP-first: the same design as the official [`kobeinteligence` npm CLI](https://www.npmjs.com/package/kobeinteligence). The [MCP server](https://www.kobeinteligence.app/docs/mcp-overview) is the live, documented agent surface; a small REST escape hatch rounds it out.

## Install

```sh
pip install kobeinteligence-sdk
```

## Quickstart

```python
from kobeinteligence_sdk import Client

client = Client(api_key="wm_...")  # or set KOBEINTELIGENCE_API_KEY

client.list_tools()                          # public — no key needed
client.country_risk("IR")                    # curated helper
client.conflict_events(country="IR", limit=5)
client.call_tool("get_market_data", asset_class="crypto")  # any MCP tool
client.get("/api/health")                    # raw REST GET
```

Data calls (`tools/call`) need a user API key — get one at [kobeinteligence.app/pro](https://www.kobeinteligence.app/pro). Listing tools, prompts, and resources is public.

## Server-side projection

Every tool accepts an optional `jmespath` argument that projects the response server-side (typically an 80–95% size cut):

```python
client.world_brief(jmespath="hotspots[].name")
```

See the [JMESPath guide](https://www.kobeinteligence.app/docs/mcp-jmespath) for worked examples.

## Errors

- `kobeinteligence_sdk.MCPError` — the MCP server returned a JSON-RPC error (`.code`, auth failures carry a key hint).
- `kobeinteligence_sdk.APIError` — a REST/transport failure (`.status`, `.body`).

Both derive from `kobeinteligence_sdk.KobeInteligenceError`.

## Configuration

| Constructor arg | Environment variable | Default |
| --- | --- | --- |
| `api_key` | `KOBEINTELIGENCE_API_KEY` (or `WM_API_KEY`) | — |
| `base_url` | `KOBEINTELIGENCE_BASE_URL` | `https://api.kobeinteligence.app` |
| `mcp_url` | `KOBEINTELIGENCE_MCP_URL` | `https://kobeinteligence.app/mcp` |
| `timeout` | — | `30.0` seconds |

The source lives in [`sdk/python/`](https://github.com/koala73/kobeinteligence/tree/main/sdk/python) in the main repository. Docs: [kobeinteligence.app/docs/sdks](https://www.kobeinteligence.app/docs/sdks). License: MIT (thin client; the Kobe Inteligence platform itself remains AGPL-3.0).
