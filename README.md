# DexPaprika SDK

[![npm version](https://img.shields.io/npm/v/dexpaprika-sdk.svg)](https://www.npmjs.com/package/dexpaprika-sdk)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

The official JavaScript client library for the [DexPaprika API](https://api.dexpaprika.com), providing easy access to decentralized exchange data across multiple blockchain networks.

Developed and maintained by [Coinpaprika](https://coinpaprika.com).

## Installation

```bash
npm install dexpaprika-sdk
```

## Important: migration notices

**Breaking change in 1.9.0**: The API removed `GET /networks/{network}/dexes/{dex}/pools` (now HTTP 410). `pools.listByDex()` keeps its arguments but is backed by the unified search endpoint with a `dex_name` filter, so it returns the cursor-paginated shape `{ results, has_next_page, next_cursor }` instead of `{ pools, page_info }`.

```javascript
// Paging past the first page needs an API key (a free key reads 5 pages
// per search): https://console.dexpaprika.com. Dev and Pro keys use
// https://api-pro.dexpaprika.com as the base URL instead.
const client = new DexPaprikaClient('https://api.dexpaprika.com', {}, {
  apiKey: process.env.DEXPAPRIKA_API_KEY
});

// The call site is unchanged, the response shape is not:
const curvePools = await client.pools.listByDex('ethereum', 'curve', { limit: 10 });
console.log(curvePools.results.length, curvePools.has_next_page);

// Page with the cursor, not a page number:
if (curvePools.next_cursor) {
  const next = await client.pools.listByDex('ethereum', 'curve', {
    limit: 10,
    cursor: curvePools.next_cursor
  });
}
```

Rows are the search shape: read `volume_usd_24h`, `transactions_24h` and the
`price_change_percentage_*` fields. There is no bare `volume_usd` and no
`page_info`. The DEX argument accepts either the id (`curve`) or the display
name (`Curve`); pass the id, which is what `client.networks.getDexes()` returns
as `dex_id`.

Without an API key you get the first page; paging with cursor needs a key (a
free key reads 5 pages per search, register at https://console.dexpaprika.com;
Dev, Pro and Enterprise read every page). `isKeyRequiredForPaging(error)` and
`isPageLimitReached(error)` tell the two refusals apart. Change only `cursor`
between pages: with another filter, sort or limit the API answers 400
`invalid cursor`.

**Breaking changes in v1.6.0**: The API removed the per-network list/filter REST endpoints (now HTTP 410). `pools.listByNetwork()`, `pools.filter()`, `tokens.getTop()`, and `tokens.filter()` now call the unified search endpoints and return the cursor-paginated shape `{ results, has_next_page, next_cursor }`. Method signatures are unchanged; legacy sort/filter values are mapped internally. See the [CHANGELOG](./CHANGELOG.md) for field-level details.

```javascript
// Paging past the first page needs an API key (a free key reads 5 pages
// per search): https://console.dexpaprika.com. Dev and Pro keys use
// https://api-pro.dexpaprika.com as the base URL instead.
const client = new DexPaprikaClient('https://api.dexpaprika.com', {}, {
  apiKey: process.env.DEXPAPRIKA_API_KEY
});

// Cursor pagination (page is ignored on search endpoints):
const first = await client.pools.listByNetwork('ethereum', { limit: 10 });
console.log(first.results, first.has_next_page);
if (first.next_cursor) {
  const next = await client.pools.listByNetwork('ethereum', {
    limit: 10,
    cursor: first.next_cursor
  });
}
```

**Breaking changes in v1.4.0**: The global pools endpoint has been deprecated. All pool queries now require a network specification.

```javascript
// OLD (deprecated) - will throw DeprecatedEndpointError:
const pools = await client.pools.list();

// NEW (required) - specify network:
const ethereumPools = await client.pools.listByNetwork('ethereum');
const solanaPools = await client.pools.listByNetwork('solana');
```

## Usage

```javascript
import { DexPaprikaClient } from 'dexpaprika-sdk';

// Create client
const client = new DexPaprikaClient();

// Get supported networks
const networks = await client.networks.list();
console.log(networks);

// Get top pools on Ethereum (cursor-paginated search endpoint)
const pools = await client.pools.listByNetwork('ethereum', {
  limit: 10
});
console.log(pools.results);            // pool rows
console.log(pools.has_next_page, pools.next_cursor); // pagination

// Search for tokens
const results = await client.search.search('bitcoin');
console.log(`Found ${results.tokens.length} tokens`);
```

## Options Pattern API

The DexPaprika SDK uses an options pattern for API method parameters, which provides better flexibility, readability, and extensibility:

```javascript
import { DexPaprikaClient } from 'dexpaprika-sdk';

const client = new DexPaprikaClient();

// Get top pools with sorting and cursor pagination
const pools = await client.pools.listByNetwork('ethereum', {
  limit: 10,
  sort: 'desc',
  orderBy: 'volume_usd_24h' // legacy 'volume_usd' is also accepted and mapped
});

// Get pool details with options
const poolDetails = await client.pools.getDetails(
  'ethereum', 
  '0x88e6a0c2ddd26feeb64f039a2c41296fcb3f5640',
  { inversed: false }
);

// Get pools that contain a token (network-scoped /pools/search filter,
// cursor-paginated: rows under `results`, page via `cursor`)
const tokenPools = await client.tokens.getPools(
  'ethereum',
  '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', // WETH
  {
    limit: 5,
    sort: 'desc',
    orderBy: 'volume_usd_24h' // legacy 'volume_usd' is also accepted and mapped
  }
);

// Get OHLCV data with options
const ohlcv = await client.pools.getOHLCV(
  'ethereum',
  '0x88e6a0c2ddd26feeb64f039a2c41296fcb3f5640',
  {
    start: '-24h',   // last 24 hours; works without a key
    limit: 24,
    interval: '1h',
    inversed: false
  }
);
```

## Using an API key (optional)

**Most of the SDK works without a key.** No signup, no card.
`tokens.getMultiPrices()` is the exception: it needs a key, and a free one from
[console.dexpaprika.com](https://console.dexpaprika.com) is enough.

A free key raises both the monthly credit allowance and the per-minute request
limit. Current figures are on the [rate limits page](https://docs.dexpaprika.com/knowledge-base/rate-limits)
and the [pricing page](https://dexpaprika.com/api/pricing).

```ts
import { DexPaprikaClient } from 'dexpaprika-sdk';

// Explicit
const client = new DexPaprikaClient('https://api.dexpaprika.com', {}, {
  apiKey: 'api_your_key_here',
});

// Or leave it out and set DEXPAPRIKA_API_KEY in the environment
const client = new DexPaprikaClient();
```

An explicit `apiKey` beats the environment variable, and no key at all keeps the
previous keyless behaviour unchanged. In a browser bundle, where there is no
`process`, the environment is simply empty and the client stays keyless.

The key is sent as the entire `Authorization` value, with nothing in front of
it. You never write the header yourself, so this only matters when debugging
what went out.

**Dev and Pro customers** also pass the base URL, because the host does not change on its
own. Free keys are served from the default host and sending one to the Pro host
returns 403, so the switch has to be deliberate:

```ts
const client = new DexPaprikaClient('https://api-pro.dexpaprika.com', {}, {
  apiKey: 'api_your_pro_key',
});
```

**One gotcha worth knowing.** On the data endpoints a key the API cannot read is
ignored rather than rejected: the call returns `200` with real data and you are
quietly served as an anonymous caller. To confirm a key is landing, call `/usage`
and check the `plan` field; `keyless` means the key never arrived.

## Advanced Configuration

The SDK supports automatic retry with exponential backoff and response caching, both enabled by default:

```javascript
import { DexPaprikaClient } from 'dexpaprika-sdk';

// Custom configuration
const client = new DexPaprikaClient(
  'https://api.dexpaprika.com', // Default API URL
  {}, // Axios options (optional)
  {
    // Retry configuration (optional)
    retry: {
      maxRetries: 4,              // Maximum retry attempts
      delaySequenceMs: [100, 500, 1000, 5000], // Specific delay for each retry (in ms)
      retryableStatuses: [408, 429, 500, 502, 503, 504] // HTTP statuses to retry
    },
    // Cache configuration (optional)
    cache: {
      ttl: 5 * 60 * 1000,         // Time-to-live: 5 minutes
      maxSize: 1000,              // Maximum cache entries
      enabled: true               // Enable/disable caching
    }
  }
);

// Working with cache
const firstCall = await client.networks.list(); // Hits API
const secondCall = await client.networks.list(); // Uses cache

// Manual cache operations
client.clearCache();             // Clear all cached data
console.log(client.cacheSize);   // Get current cache size
client.setCacheEnabled(false);   // Temporarily disable caching
```

On a 429, the SDK honours how long the API asked it to wait: the `Retry-After`
header first (seconds), the response body's `retry_after` field when there is
no header, and the configured `delaySequenceMs` backoff when neither is usable.
An HTTP-date form of `Retry-After` is not parsed and falls back to the normal
backoff the same way. The accepted wait is clamped to 60 seconds, and only
replaces the local backoff when it is longer. A 404, and every other 4xx
besides 429, is never retried regardless of `retryableStatuses`.

## API Reference

For detailed API documentation, visit [docs.dexpaprika.com](https://docs.dexpaprika.com)

### Networks & DEXes

```js
// Networks
const networks = await client.networks.list();

// DEXes on a network
const dexes = await client.dexes.listByNetwork('ethereum', {
  limit: 10
});
```

### Pools & Transactions

```js
// Top pools on Ethereum (cursor-paginated; read results / has_next_page / next_cursor)
const topPools = await client.pools.listByNetwork('ethereum', {
  limit: 10,
  sort: 'desc',
  orderBy: 'volume_usd_24h'
});
console.log(`Got ${topPools.results.length} pools`);

// Fetch the next page with the returned cursor
if (topPools.has_next_page && topPools.next_cursor) {
  const nextPage = await client.pools.listByNetwork('ethereum', {
    limit: 10,
    cursor: topPools.next_cursor
  });
  console.log(`Next page: ${nextPage.results.length} pools`);
}

// Top pools on different networks
const solanaPools = await client.pools.listByNetwork('solana', { limit: 5 });
const fantomPools = await client.pools.listByNetwork('fantom', { limit: 5 });

// Pools on one DEX (cursor-paginated; the DEX travels as the dex_name filter)
const curvePools = await client.pools.listByDex('ethereum', 'curve', {
  limit: 10,
  orderBy: 'volume_usd_24h'
});
console.log(`Got ${curvePools.results.length} Curve pools`);

// Pool details
const poolDetails = await client.pools.getDetails(
  'ethereum',
  '0x88e6a0c2ddd26feeb64f039a2c41296fcb3f5640'
);

// Transactions need a Dev or Pro plan; keyless and free keys get 403 plan_required.
// Transactions from the last hour. `from` and `to` also take Unix seconds,
// RFC3339 or YYYY-MM-DD; the same shapes work for createdAfter / createdBefore
// on pools.filter() and tokens.filter().
const txs = await client.pools.getTransactions(
  'ethereum',
  '0x88e6a0c2ddd26feeb64f039a2c41296fcb3f5640',
  { limit: 20, from: '-1h' }
);
// Each row carries created_at, token symbols, volumes and USD prices
console.log(txs.transactions[0]?.created_at, txs.transactions[0]?.price_0_usd);
```

### OHLCV Data

For price charts:

```js
// Price history: hourly candles for the last 24 hours
const ohlcv = await client.pools.getOHLCV(
  'ethereum', 
  '0x88e6a0c2ddd26feeb64f039a2c41296fcb3f5640',
  {
    start: '-24h',
    interval: '1h',
    limit: 24
  }
);
```

`start` and `end` take a relative offset from now (`-24h`, `-7d`, `-90m`) as well as ISO dates and Unix timestamps. How far back you can go and how fine the candles can be depends on your plan: without a key, the last 24 hours at `1h` and longer; a free key opens 7 days at `10m` and longer; Dev 30 days at every interval; Pro unlimited. A request outside your plan throws an `ApiError` with status 403. Full table: [OHLCV limits by plan](https://docs.dexpaprika.com/knowledge-base/rate-limits#ohlcv-limits-by-plan).

### Token OHLCV Data

`tokens.getOHLCV()` returns the same kind of candle as `pools.getOHLCV()`, but
for a token rather than a single pool: USD open/high/low/close built from a
volume-weighted price across every pool the token trades in on the network,
with volume summed the same way. This endpoint needs a Dev or Pro plan, and
requests go to `api-pro.dexpaprika.com` with the key as the whole
`Authorization` value, not the default host. See "Using an API key" above for
how to point the client at that host, and
[the pricing page](https://dexpaprika.com/api/pricing) for current plan
details. Keyless and free keys get an `ApiError` with status 403.

```js
const client = new DexPaprikaClient('https://api-pro.dexpaprika.com', {}, {
  apiKey: 'api_your_dev_or_pro_key',
});

const tokenOhlcv = await client.tokens.getOHLCV(
  'ethereum',
  '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', // WETH
  {
    start: '-24h',
    interval: '1h',
    limit: 24
  }
);
```

There is no `inversed` option on this endpoint, unlike `pools.getOHLCV()`: a
token candle is already a single USD price series, so there is nothing to
invert. Full reference:
[Get OHLCV data for a token](https://docs.dexpaprika.com/api-reference/tokens/get-ohlcv-data-for-a-token).

### Technical Indicators

`pools.getIndicator()` and `tokens.getIndicator()` compute `rsi`, `ema`,
`macd`, `bbands` or `vwap` server-side from OHLCV candles. Only `indicator` is
required; every other option is left out of the request unless you set it, so
the API's own defaults apply (they come back on the response's `parameters`).
Sending a parameter the chosen indicator does not use, such as `fast_period`
with `indicator: 'rsi'`, is refused with HTTP 400.

```js
// RSI on a pool, keyless
const rsi = await client.pools.getIndicator(
  'ethereum',
  '0x88e6a0c2ddd26feeb64f039a2c41296fcb3f5640',
  {
    indicator: 'rsi',
    interval: '1h',
    start: '-6h',
  }
);
console.log(rsi.data[0].timestamp, rsi.data[0].value);

// macd reports macd/signal/histogram per point instead of value
const macd = await client.pools.getIndicator(
  'ethereum',
  '0x88e6a0c2ddd26feeb64f039a2c41296fcb3f5640',
  { indicator: 'macd', interval: '1h', start: '-6h', fast_period: 12, slow_period: 26, signal_period: 9 }
);
console.log(macd.data[0].macd, macd.data[0].signal, macd.data[0].histogram);
```

Pool indicators are available on every plan, with the same `interval` and
history limits as `pools.getOHLCV()`. Token indicators need a Dev, Pro or
Enterprise key: `tokens.getIndicator()` on a keyless or free call throws an
`ApiError` with status 403 and `requiredTier` set (see
[Error Handling](#error-handling)).

```js
const client = new DexPaprikaClient('https://api-pro.dexpaprika.com', {}, {
  apiKey: 'api_your_dev_or_pro_key',
});

const tokenRsi = await client.tokens.getIndicator(
  'ethereum',
  '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', // WETH
  { indicator: 'rsi', interval: '1h', start: '-6h' }
);
```

Current interval and history limits by plan, and current pricing, move: read
them from [the rate limits page](https://docs.dexpaprika.com/knowledge-base/rate-limits)
and [the pricing page](https://dexpaprika.com/api/pricing) rather than from
this README. Get a free key at [console.dexpaprika.com](https://console.dexpaprika.com).
Full reference: [Get a technical indicator for a pool](https://docs.dexpaprika.com/api-reference/pools/get-a-technical-indicator-for-a-pool),
[Get a technical indicator for a token](https://docs.dexpaprika.com/api-reference/tokens/get-a-technical-indicator-for-a-token),
and the [technical indicators tutorial](https://docs.dexpaprika.com/tutorials/technical-indicators).

### Tokens

```js
// Token details (WETH)
const token = await client.tokens.getDetails(
  'ethereum', 
  '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2'
);

// Find WETH pools (network-scoped /pools/search with token_address).
// Rows come back under `results`; page with `cursor` from `next_cursor`.
const pools = await client.tokens.getPools(
  'ethereum', 
  '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', // WETH
  {
    limit: 10,
    sort: 'desc',
    orderBy: 'volume_usd_24h'
  }
);
for (const p of pools.results) {
  console.log(p.id, p.volume_usd_24h);
}

// The removed /tokens/{address}/pools endpoint supported pair queries
// (`pairWith`); /pools/search has no equivalent, so `pairWith` is deprecated
// and ignored. To match a pair, filter client-side:
const usdc = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48';
const wethUsdcPools = pools.results.filter(
  p => (p.tokens ?? []).some(t => t.id === usdc)
);
```

### Pool Filtering

Backed by the unified `/networks/{network}/pools/search` endpoint. Results come
back as `{ results, has_next_page, next_cursor }`; legacy `sortBy` values such as
`volume_24h` are accepted and mapped to canonical fields.

```js
// Find high-volume pools on Ethereum
const filtered = await client.pools.filter('ethereum', {
  volume24hMin: 100000,
  txns24hMin: 50,
  sortBy: 'volume_usd_24h', // legacy 'volume_24h' also accepted
  sortDir: 'desc',
  limit: 10
});
console.log(`Found ${filtered.results.length} pools matching criteria`);
// Next page: pass filtered.next_cursor as `cursor`
```

`pools.filter()` also takes price-change bounds on five windows: 24h, 48h, 6h,
1h and 5m. The values are percentages, and a negative bound is the ordinary way
to ask for pools that fell.

```js
// Pools up at least 50% in the last hour, biggest mover first
const gainers = await client.pools.filter('ethereum', {
  priceChange1hMin: 50,
  sortBy: 'price_change_percentage_1h',
  limit: 10
});

// Pools down at least 20% on the day
const losers = await client.pools.filter('ethereum', {
  priceChange24hMax: -20,
  limit: 10
});
```

Every window has a `Min` and a `Max` form: `priceChange24hMin`/`Max`,
`priceChange48hMin`/`Max`, `priceChange6hMin`/`Max`, `priceChange1hMin`/`Max`,
`priceChange5mMin`/`Max`.

Pool sort fields: `volume_usd_24h`, `volume_usd_7d`, `volume_usd_30d`,
`liquidity_usd`, `txns_24h`, `created_at`, `price_usd`,
`price_change_percentage_24h`, `price_change_percentage_48h`,
`price_change_percentage_6h`, `price_change_percentage_1h`,
`price_change_percentage_5m`.

#### What the token endpoint does with the same windows

The 24h window is common to both search endpoints. `tokens.filter()` takes
`priceChange24hMin`/`Max`, and `price_change_percentage_24h` is a valid token
sort field.

The other four windows, 48h, 6h, 1h and 5m, are pools-only, and they fail in
two different ways on `/networks/{network}/tokens/search`. As a sort value the
endpoint returns HTTP 400. As a filter bound it returns 200 and ignores the
parameter, which is indistinguishable from a wide filter unless you compare the
page against an unfiltered one. So `tokens.getTop()` and `tokens.filter()` take
none of them, rather than passing along something that silently does nothing.

### Top Tokens & Token Filtering

Both are backed by `/networks/{network}/tokens/search` and return
`{ results, has_next_page, next_cursor }`. Token rows are flat: `address`,
`volume_usd_24h`, `fdv_usd`, `txns_24h`, `price_change_percentage_24h`, etc.

```js
// Get top tokens by 24h volume
const topTokens = await client.tokens.getTop('ethereum', {
  orderBy: 'volume_usd_24h', // legacy 'volume_24h' also accepted
  limit: 10
});
console.log(topTokens.results.map(t => t.address));

// Filter tokens by criteria
const filtered = await client.tokens.filter('ethereum', {
  volume24hMin: 100000,
  fdvMin: 1000000,
  limit: 10
});

// Tokens up at least 20% on the day
const gainers = await client.tokens.filter('ethereum', {
  priceChange24hMin: 20,
  sortBy: 'price_change_percentage_24h',
  limit: 10
});
```

### Batch Token Prices

Batch prices need an API key. A free key from [console.dexpaprika.com](https://console.dexpaprika.com) is enough; without one the API answers 403 `plan_required`. See [Using an API key](#using-an-api-key-optional) above and the [plans](https://dexpaprika.com/api/pricing).

```js
// Build the client with your key (or set DEXPAPRIKA_API_KEY)
const client = new DexPaprikaClient('https://api.dexpaprika.com', {}, {
  apiKey: process.env.DEXPAPRIKA_API_KEY,
});

// Get prices for multiple tokens in one request (max 10)
const prices = await client.tokens.getMultiPrices('ethereum', [
  '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', // WETH
  '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', // USDC
]);
prices.forEach(p => console.log(`${p.id}: $${p.price_usd}`));
```

### Search & Stats

```js
// Search
const results = await client.search.search('bitcoin');

// Stats
const stats = await client.utils.getStats();
```

## TypeScript Types

The SDK includes TypeScript types for easier development. See the documentation for response type details.

## Error Handling

The SDK includes specific error classes for better error handling:

```javascript
import { 
  DexPaprikaClient, 
  DeprecatedEndpointError, 
  NetworkNotFoundError,
  PoolNotFoundError,
  ApiError 
} from 'dexpaprika-sdk';

const client = new DexPaprikaClient();

try {
  // This will throw DeprecatedEndpointError
  const pools = await client.pools.list();
} catch (error) {
  if (error instanceof DeprecatedEndpointError) {
    console.log('Migration required:', error.message);
    // Use network-specific method instead
    const pools = await client.pools.listByNetwork('ethereum');
  } else if (error instanceof NetworkNotFoundError) {
    console.log('Invalid network:', error.message);
  } else if (error instanceof PoolNotFoundError) {
    console.log('Pool not found:', error.message);
  } else {
    console.error('Other error:', error.message);
  }
}
```

`ApiError` also carries `errorCode`, `param` and `requiredTier` when the API's
error envelope sent them (`{"error": "<code>", "message": "...", "param": "...",
"required_tier": "..."}`), so you can branch on them instead of parsing
`error.message`:

```js
try {
  await client.tokens.getIndicator('ethereum', wethAddress, { indicator: 'rsi', start: '-6h' });
} catch (error) {
  if (error instanceof ApiError && error.errorCode === 'plan_required') {
    console.log(`Needs a ${error.requiredTier} plan or higher`);
  }
}
```

A 403 whose body is not JSON never came from the API itself. It is the edge
in front of it rejecting the request before any app logic ran, and it means
the key was not accepted: nothing was pasted in front of it, and the whole
value went into the `Authorization` header. `ApiError.message` says so
plainly instead of leaking a raw HTML page. Get a key at
[console.dexpaprika.com](https://console.dexpaprika.com). A 403 that does
carry a JSON body, such as `plan_required` above, is unaffected and keeps its
`errorCode`, `param` and `requiredTier` fields.

Using the error helper:

```js
import { parseError } from 'dexpaprika-sdk/dist/utils/helpers';

try {
  const pools = await client.pools.listByNetwork('ethereum');
  // Process results
} catch (err) {
  console.error(parseError(err));
}
```

## Utilities

Helper functions:

```js
import { formatVolume, formatPair } from 'dexpaprika-sdk/dist/utils/helpers';

// Format volume like $1.23M
console.log(formatVolume(1234567));  // $1.23M

// Format token pair
console.log(formatPair('ETH', 'USDC')); // ETH/USDC
```

## Retry & Caching

You can also use the retry and caching utilities directly:

```js
import { withRetry, Cache } from 'dexpaprika-sdk';

// Retry a function with custom settings
const result = await withRetry(
  async () => {
    // Your async operation here
    return await someAsyncFunction();
  },
  { maxRetries: 4, delaySequenceMs: [100, 200, 300, 400] }
);

// Create a standalone cache
const cache = new Cache({ ttl: 60 * 1000 }); // 1 minute TTL
cache.set('key', value);
const cachedValue = cache.get('key');
```

## Resources

- [Official Documentation](https://docs.dexpaprika.com) - Comprehensive API reference
- [DexPaprika Website](https://dexpaprika.com) - Main product website
- [CoinPaprika](https://coinpaprika.com) - Related cryptocurrency data platform
- [Discord Community](https://discord.gg/DhJge5TUGM) - Get support and connect with other developers

## More from CoinPaprika and DexPaprika

- MCP servers for AI assistants: [dexpaprika-mcp](https://github.com/coinpaprika/dexpaprika-mcp) for DEX data across 35 chains, [coinpaprika-mcp](https://github.com/coinpaprika/coinpaprika-mcp) for market data on 12,000+ coins
- Command line: [dexpaprika-cli](https://github.com/coinpaprika/dexpaprika-cli), [coinpaprika-cli](https://github.com/coinpaprika/coinpaprika-cli)
- DexPaprika SDKs: [Python](https://github.com/coinpaprika/dexpaprika-sdk-python), TypeScript, [Go](https://github.com/coinpaprika/dexpaprika-sdk-go), [PHP](https://github.com/coinpaprika/dexpaprika-sdk-php), [Rust](https://github.com/coinpaprika/dexpaprika-sdk-rust)
- CoinPaprika clients: [Node.js](https://github.com/coinpaprika/coinpaprika-api-nodejs-client), [Python](https://github.com/coinpaprika/coinpaprika-api-python-client), [Go](https://github.com/coinpaprika/coinpaprika-api-go-client), [Swift](https://github.com/coinpaprika/coinpaprika-api-swift-client), [Kotlin](https://github.com/coinpaprika/coinpaprika-api-kotlin-client), [PHP](https://github.com/coinpaprika/coinpaprika-api-php-client)
- [Claude Code skills](https://github.com/coinpaprika/skills) for both APIs

If this project saves you time, a star on GitHub helps other developers find it.

## License

MIT

## Contributing

Contributions are welcome! Please read our [contributing guidelines](https://github.com/coinpaprika/dexpaprika-sdk-ts/blob/main/CONTRIBUTING.md) before submitting a Pull Request.

## Development and Testing

The SDK includes a comprehensive test suite to verify functionality:

```bash
# Run basic functionality tests
npm test

# Run real-world API tests
npm run verify:real

# Check the query the SDK builds for the search endpoints (offline, no network)
npm run test:params

# Hit the live search endpoints
npm run test:endpoints

# Pin the request listByDex puts on the wire, then check it against the live API
npm run test:dex-pools

# Check the query pools.getIndicator()/tokens.getIndicator() build, and their error handling (offline, no network)
npm run test:indicators

# Run all tests sequentially
npm run test:all
```

The runner is `tsx`. It is a devDependency, so `npm ci` is all the setup there is.

All test files are located in the `tests/` directory:
- `test-basic.ts` - Basic API functionality tests
- `test-real-world.ts` - Tests with actual API calls and simulated failures
- `test-search-params.ts` - Offline checks on the query parameters the SDK sends
  to `/pools/search` and `/tokens/search`. Both endpoints answer 200 for
  parameters they do not recognize and ignore them, so a misspelled filter bound
  looks like a successful wide filter over the wire. These checks read the params
  off the client before the request goes out and need neither network nor market.
- `test-new-endpoints.ts` - The live counterpart. Every filter check compares
  against an unfiltered baseline rather than trusting the status code.
- `test-indicators.ts` - Offline checks for `pools.getIndicator()` and
  `tokens.getIndicator()`: the query built per indicator, that only the
  options the caller set are sent, rsi/macd response parsing, and that a 403
  `plan_required` body surfaces cleanly on `ApiError` with `requiredTier` set.

## Support

For issues, questions, or feedback, please:
- Open an issue on our [GitHub repository](https://github.com/coinpaprika/dexpaprika-sdk-ts/issues)
- Reach out to the DexPaprika team at [support@coinpaprika.com](mailto:support@coinpaprika.com)

## Disclaimer

This SDK is created and maintained by Coinpaprika. While we strive to provide accurate and up-to-date data, we make no guarantees regarding the accuracy, reliability, or completeness of the data provided through the DexPaprika API.
