import { BaseAPI } from './base';
import { pathSegment } from '../utils/path';
import { withVolume } from '../utils/ohlcv';
import { buildIndicatorParams } from '../utils/indicators';
import {
  TokenDetails,
  TokenSearchResponse,
  TokenPrice,
} from '../models/tokens';
import { OHLCVRecord } from '../models/pools';
import { TokenIndicatorResponse } from '../models/indicators';
import { PoolSearchResponse } from '../models/base';
import {
  TokenPoolsOptions,
  TopTokensOptions,
  TokenFilterOptions,
  TokenOHLCVOptions,
  IndicatorOptions,
} from '../models/options';
import { mapTokenSortField, mapPoolSortField, mapTokenFilterParams } from '../utils/searchParams';

/**
 * API service for token-related endpoints.
 */
export class TokensAPI extends BaseAPI {
  /**
   * Get detailed information about a specific token on a network.
   * 
   * @param networkId - Network ID (e.g., "ethereum", "solana")
   * @param tokenAddress - Token address or identifier
   * @returns Detailed information about the token
   */
  async getDetails(networkId: string, tokenAddress: string): Promise<TokenDetails> {
    return this._get<TokenDetails>(`/networks/${pathSegment('networkId', networkId)}/tokens/${pathSegment('tokenAddress', tokenAddress)}`);
  }
  
  /**
   * Get a list of top liquidity pools that contain a specific token on a network.
   *
   * Backed by the unified /networks/{network}/pools/search endpoint with its
   * `token_address` parameter (the old /tokens/{address}/pools endpoint was
   * removed, HTTP 410). The filter is network-scoped only: the cross-network
   * /pools/search endpoint accepts `token_address` but silently ignores it, so
   * a network is always required here. Legacy `orderBy` values (e.g.
   * 'volume_usd') are mapped to canonical sort fields; the endpoint is
   * cursor-paginated (pass `cursor`; read `has_next_page`/`next_cursor` from
   * the response; `page` is ignored). An unknown token address returns an
   * empty result set, not an error. Without an API key you get the first
   * page; paging with cursor needs a key (a free key reads 5 pages per search).
   *
   * @param networkId - Network ID (e.g., "ethereum", "solana")
   * @param tokenAddress - Token address or identifier
   * @param options - Sorting, limit and cursor pagination options
   * @returns Search response with pools that contain the specified token
   */
  async getPools(
    networkId: string,
    tokenAddress: string,
    options?: TokenPoolsOptions
  ): Promise<PoolSearchResponse> {
    const params: Record<string, any> = {
      token_address: tokenAddress,
      limit: options?.limit ?? 10,
      sort: options?.sort ?? 'desc',
      order_by: mapPoolSortField(options?.orderBy),
    };
    if (options?.cursor) params.cursor = options.cursor;

    // Note: options.pairWith is deprecated and intentionally not sent.
    // /pools/search has no pair filter. Repeating token_address does not
    // act as a pair filter; the API uses only one of the values (not
    // guaranteed by order).
    return this._get<PoolSearchResponse>(
      `/networks/${pathSegment('networkId', networkId)}/pools/search`,
      params
    );
  }

  /**
   * Get top tokens on a network ranked by volume, liquidity, or other metrics.
   *
   * Backed by the unified /networks/{network}/tokens/search endpoint. Legacy
   * `orderBy` values (e.g. 'volume_24h') are accepted and mapped to canonical
   * sort fields; the endpoint is cursor-paginated (pass `cursor`; read
   * `has_next_page`/`next_cursor` from the response). Without an API key you
   * get the first page; paging with cursor needs a key (a free key reads
   * 5 pages per search).
   *
   * @param networkId - Network ID (e.g., "ethereum", "solana")
   * @param options - Sorting, limit and cursor pagination options
   * @returns Search response with token results
   */
  async getTop(
    networkId: string,
    options?: TopTokensOptions
  ): Promise<TokenSearchResponse> {
    const params: Record<string, any> = {
      limit: options?.limit ?? 10,
      order_by: mapTokenSortField(options?.orderBy),
      sort: options?.sort ?? 'desc',
    };
    if (options?.cursor) params.cursor = options.cursor;

    return this._get<TokenSearchResponse>(
      `/networks/${pathSegment('networkId', networkId)}/tokens/search`,
      params
    );
  }

  /**
   * Filter tokens on a network by volume, liquidity, FDV, transactions, 24h
   * price change, and creation date.
   *
   * Backed by the unified /networks/{network}/tokens/search endpoint. The request
   * sends `order_by` (mapped from the legacy `sortBy`) and `sort` (direction),
   * and is cursor-paginated (pass `cursor`; read `has_next_page`/`next_cursor`
   * from the response). Legacy filter param names are mapped to canonical ones.
   *
   * The endpoint answers 200 for query parameters it does not recognize and
   * ignores them, so a bound it does not support looks exactly like a wide
   * filter. Only the 24h price-change window is bounded here; the 48h, 6h, 1h
   * and 5m bounds are accepted and ignored by this endpoint, so the SDK does
   * not offer them. They work on `pools.filter()`. Without an API key you get
   * the first page; paging with cursor needs a key (a free key reads 5 pages
   * per search).
   *
   * @param networkId - Network ID (e.g., "ethereum", "solana")
   * @param options - Filter criteria and cursor pagination options
   * @returns Search response with filtered token results
   */
  async filter(
    networkId: string,
    options?: TokenFilterOptions
  ): Promise<TokenSearchResponse> {
    const params: Record<string, any> = {
      limit: options?.limit ?? 10,
      order_by: mapTokenSortField(options?.sortBy),
      sort: options?.sortDir ?? 'desc',
    };
    if (options?.cursor) params.cursor = options.cursor;

    const filters: Record<string, any> = {};
    if (options?.volume24hMin !== undefined) filters.volume_24h_min = options.volume24hMin;
    if (options?.volume24hMax !== undefined) filters.volume_24h_max = options.volume24hMax;
    if (options?.liquidityUsdMin !== undefined) filters.liquidity_usd_min = options.liquidityUsdMin;
    if (options?.fdvMin !== undefined) filters.fdv_min = options.fdvMin;
    if (options?.fdvMax !== undefined) filters.fdv_max = options.fdvMax;
    if (options?.txns24hMin !== undefined) filters.txns_24h_min = options.txns24hMin;
    if (options?.priceChange24hMin !== undefined) filters.price_change_percentage_24h_min = options.priceChange24hMin;
    if (options?.priceChange24hMax !== undefined) filters.price_change_percentage_24h_max = options.priceChange24hMax;
    if (options?.createdAfter !== undefined) filters.created_after = options.createdAfter;
    if (options?.createdBefore !== undefined) filters.created_before = options.createdBefore;
    Object.assign(params, mapTokenFilterParams(filters));

    return this._get<TokenSearchResponse>(`/networks/${pathSegment('networkId', networkId)}/tokens/search`, params);
  }

  /**
   * Get OHLCV (Open-High-Low-Close-Volume) data for a token: USD candles built
   * from a volume-weighted price across every pool the token trades in on the
   * network, with volume summed the same way. Same record shape as
   * `pools.getOHLCV()`, and there is no `inversed` option here (see
   * {@link TokenOHLCVOptions}).
   *
   * Requires a Dev, Pro or Enterprise plan, and must be called against
   * `api-pro.dexpaprika.com` with the key as the whole `Authorization` value
   * (nothing in front of it). See "Using an API key" in the README.
   * Keyless and free keys get HTTP 403; this method surfaces the API's message
   * on the thrown `ApiError`. Dev history is limited to the last 30 days.
   *
   * @param networkId - Network identifier (e.g., 'ethereum', 'solana')
   * @param tokenAddress - On-chain address of the token
   * @param options - OHLCV options including time range and interval
   * @returns Time-series OHLCV data
   */
  async getOHLCV(
    networkId: string,
    tokenAddress: string,
    options: TokenOHLCVOptions
  ): Promise<OHLCVRecord[]> {
    if (!networkId) {
      throw new Error('Network ID is required');
    }
    if (!tokenAddress) {
      throw new Error('Token address is required');
    }

    const params: Record<string, any> = {
      start: options.start,
      limit: options.limit ?? 10,
      interval: options.interval ?? '24h'
    };

    if (options.end) params.end = options.end;

    const rows = await this._get<OHLCVRecord[]>(`/networks/${pathSegment('networkId', networkId)}/tokens/${pathSegment('tokenAddress', tokenAddress)}/ohlcv`, params);
    return withVolume(rows);
  }

  /**
   * Get batch prices for multiple tokens on a network.
   *
   * Needs an API key; a free key is enough. Without one the API answers 403
   * `plan_required`. Pass it as `apiKey` when you build the client, or set
   * DEXPAPRIKA_API_KEY. Free keys: https://console.dexpaprika.com
   *
   * @param networkId - Network ID (e.g., "ethereum", "solana")
   * @param tokens - Array of token addresses (max 10)
   * @returns Array of token prices
   */
  async getMultiPrices(
    networkId: string,
    tokens: string[]
  ): Promise<TokenPrice[]> {
    if (!tokens || tokens.length === 0) {
      throw new Error('tokens array is required and must not be empty');
    }
    if (tokens.length > 10) {
      throw new Error('tokens array must contain at most 10 addresses');
    }

    const params = { tokens: tokens.join(',') };
    return this._get<TokenPrice[]>(`/networks/${pathSegment('networkId', networkId)}/multi/prices`, params);
  }

  /**
   * Get a technical indicator for a token: `rsi`, `ema`, `macd`, `bbands` or
   * `vwap`, computed server-side from the token's OHLCV candles.
   *
   * Requires a Dev, Pro or Enterprise plan, and must be called against
   * `api-pro.dexpaprika.com` with the key as the whole `Authorization` value
   * (nothing in front of it). See "Using an API key" in the README. Keyless
   * and free keys get HTTP 403 `plan_required`; this method surfaces the
   * API's message on the thrown `ApiError`, with `requiredTier` set when the
   * API sent one.
   *
   * Only the options you set are sent; the API fills in its own defaults for
   * anything left out and reports what it used on the response's
   * `parameters`. Send only the parameters the chosen indicator accepts
   * (e.g. `fast_period` belongs to `macd` only); the API answers HTTP 400 for
   * one that does not apply. See
   * https://docs.dexpaprika.com/tutorials/technical-indicators for how to
   * read each indicator's output.
   *
   * @param networkId - Network identifier (e.g., 'ethereum', 'solana')
   * @param tokenAddress - On-chain address of the token
   * @param options - Which indicator to compute, interval, range and its specific parameters
   * @returns The indicator's time series plus the parameters actually used
   */
  async getIndicator(
    networkId: string,
    tokenAddress: string,
    options: IndicatorOptions
  ): Promise<TokenIndicatorResponse> {
    if (!networkId) {
      throw new Error('Network ID is required');
    }
    if (!tokenAddress) {
      throw new Error('Token address is required');
    }
    if (!options?.indicator) {
      throw new Error('indicator is required');
    }

    const params = buildIndicatorParams(options);

    return this._get<TokenIndicatorResponse>(
      `/networks/${pathSegment('networkId', networkId)}/tokens/${pathSegment('tokenAddress', tokenAddress)}/indicators`,
      params
    );
  }
}