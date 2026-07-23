# kobeinteligence (Go)

Official Go SDK for the [Kobe Inteligence](https://kobeinteligence.app) global-intelligence API — country briefs, risk scores, conflict / cyber / market / news feeds, and every MCP tool, without writing an HTTP integration.

Stdlib-only (zero dependencies), MCP-first: the same design as the official [`kobeinteligence` npm CLI](https://www.npmjs.com/package/kobeinteligence). The [MCP server](https://www.kobeinteligence.app/docs/mcp-overview) is the live, documented agent surface; a small REST escape hatch rounds it out.

## Install

```sh
go get github.com/koala73/kobeinteligence/sdk/go
```

## Quickstart

```go
package main

import (
	"context"
	"fmt"

	kobeinteligence "github.com/koala73/kobeinteligence/sdk/go"
)

func main() {
	ctx := context.Background()
	client := kobeinteligence.New("wm_...") // or "" to read KOBEINTELIGENCE_API_KEY

	tools, _ := client.ListTools(ctx) // public — no key needed
	fmt.Println(string(tools))

	risk, err := client.CountryRisk(ctx, "IR", nil) // curated helper
	if err != nil {
		panic(err)
	}
	fmt.Println(string(risk))

	// Any MCP tool:
	quotes, _ := client.CallTool(ctx, "get_market_data", kobeinteligence.Args{"asset_class": "crypto"})
	fmt.Println(string(quotes))

	// Raw REST GET:
	health, _ := client.Get(ctx, "/api/health", nil)
	fmt.Println(string(health))
}
```

Data calls (`tools/call`) need a user API key — get one at [kobeinteligence.app/pro](https://www.kobeinteligence.app/pro). Listing tools, prompts, and resources is public.

## Server-side projection

Every tool accepts an optional `jmespath` argument that projects the response server-side (typically an 80–95% size cut):

```go
brief, _ := client.WorldBrief(ctx, kobeinteligence.Args{"jmespath": "hotspots[].name"})
```

See the [JMESPath guide](https://www.kobeinteligence.app/docs/mcp-jmespath) for worked examples.

## Errors

- `*kobeinteligence.MCPError` — the MCP server returned a JSON-RPC error (`.Code`, auth failures carry a key hint).
- `*kobeinteligence.APIError` — a REST/transport failure (`.Status`, `.Body`).

Use `errors.As` to branch on them.

## Configuration

| Field | Environment variable | Default |
| --- | --- | --- |
| `APIKey` | `KOBEINTELIGENCE_API_KEY` (or `WM_API_KEY`) | — |
| `BaseURL` | `KOBEINTELIGENCE_BASE_URL` | `https://api.kobeinteligence.app` |
| `MCPURL` | `KOBEINTELIGENCE_MCP_URL` | `https://kobeinteligence.app/mcp` |
| `HTTPClient` | — | `http.Client` with a 30s timeout |

The source lives in [`sdk/go/`](https://github.com/koala73/kobeinteligence/tree/main/sdk/go) in the main repository and is versioned with `sdk/go/vX.Y.Z` tags. Docs: [kobeinteligence.app/docs/sdks](https://www.kobeinteligence.app/docs/sdks). License: MIT (thin client; the Kobe Inteligence platform itself remains AGPL-3.0).
