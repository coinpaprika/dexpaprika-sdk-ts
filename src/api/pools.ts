import { BaseAPI } from './base';
import { pathSegment } from '../utils/path';
import { withVolume } from '../utils/ohlcv';
import { buildIndicatorParams } from '../utils/indicators';
import {
  PoolDetails,
  OHLCVRecord,
  TransactionsResponse
} from '../models/pools';
import { PoolIndicatorResponse } from '../models/indicators';
import { PoolPaginatedResponse, PoolSearchResponse } from '../models/base';
import {
  PoolListOptions,
  OHLCVOptions,
  PoolDetailsOptions,
  TransactionOptions,
  PoolFilterOptions,
  IndicatorOptions,
} from '../models/options';
import { DeprecatedEndpointError } from '../utils/errors';
import { mapPoolSortField, mapPoolFilterParams } from '../utils/searchParams';

// Pools API implementation
export class PoolsAPI extends BaseAPI {
  /**
   * @deprecated This method is deprecated since API v1.3.0. Use listByNetwork(network, options) instead.
   * 
   * Get top pools across all networks with pagination and sorting.
   * 
   * **MIGRATION REQUIRED**: This endpoint has been deprecated and will return a 410 error.
   * Please use network-specific methods instead:
   * 
   * @example
   * ```typescript
   * // OLD (deprecated):
   * const pools = await client.pools.list();
   * 
   * // NEW (required):
   * const ethereumPools = await client.pools.listByNetwork('ethereum');
   * const solanaPools = await client.pools.listByNetwork('solana');
   * ```
   * 
   * @param options - Options for filtering, pagination and sorting
   * @returns Paginated list of pools
   * @throws {DeprecatedEndpointError} Always throws since endpoint is deprecated
   */
  async list(_options?: PoolListOptions): Promise<PoolPaginatedResponse> {
    // This method now throws an error to guide users to the new approach
    throw new DeprecatedEndpointError(
      '/pools', 
      'client.pools.listByNetwork(network, options) - specify a network like \'ethereum\', \'solana\', or \'fantom\''
    );
  }
  
  /**
   * Get pools on a specific network, cursor-paginated and sorted.
   *
   * Backed by the unified /networks/{network}/pools/search endpoint. Legacy
   * `orderBy` values (e.g. 'volume_usd') are accepted and mapped to canonical
   * sort fields; pass `cursor` for the next page (the response carries
   * `has_next_page` and `next_cursor`). Without an API key you get the first
   * page; paging with cursor needs a key (a free key reads 5 pages per search).
   *
   * @param networkId - Network identifier (e.g., 'ethereum', 'solana')
   * @param options - Options for sorting, limit and cursor pagination
   * @returns Search response with pool results on the specified network
   */
  async listByNetwork(
    networkId: string,
    options?: PoolListOptions
  ): Promise<PoolSearchResponse> {
    if (!networkId) {
      throw new Error('Network ID is required. Use \'ethereum\', \'solana\', \'fantom\', etc.');
    }

    const params: Record<string, any> = {
      limit: options?.limit ?? 10,
      sort: options?.sort ?? 'desc',
      order_by: mapPoolSortField(options?.orderBy),
    };
    if (options?.cursor) params.cursor = options.cursor;

    return this._get<PoolSearchResponse>(`/networks/${pathSegment('networkId', networkId)}/pools/search`, params);
  }
  
  /**
   * Get pools on a specific DEX within a network, cursor-paginated and sorted.
   *
   * The API removed /networks/{network}/dexes/{dex}/pools (it returns HTTP 410),
   * so this is backed by the unified /networks/{network}/pools/search endpoint
   * with the DEX passed as the `dex_name` filter. Despite that name, the filter
   * matches the DEX id, case-insensitively, so `dexId` must be what
   * `client.networks.getDexes()` returns as `dex_id` ('uniswap_v3'), not that
   * response's `dex_name` ('Uniswap V3'). A display name returns HTTP 200 with an
   * empty result set rather than an error, so a wrong value here fails silently.
   *
   * Legacy `orderBy` values (e.g. 'volume_usd') are accepted and mapped to
   * canonical sort fields; pass `cursor` for the next page (the response carries
   * `has_next_page` and `next_cursor`). `page` is ignored. Without an API key
   * you get the first page; paging with cursor needs a key (a free key reads
   * 5 pages per search).
   *
   * @param networkId - Network identifier (e.g., 'ethereum', 'solana')
   * @param dexId - DEX identifier (e.g., 'uniswap_v3', 'curve')
   * @param options - Options for sorting, limit and cursor pagination
   * @returns Search response with pool results on the specified DEX
   */
  async listByDex(
    networkId: string,
    dexId: string,
    options?: PoolListOptions
  ): Promise<PoolSearchResponse> {
    if (!networkId) {
      throw new Error('Network ID is required');
    }
    if (!dexId) {
      throw new Error('DEX ID is required');
    }

    const params: Record<string, any> = {
      dex_name: dexId,
      limit: options?.limit ?? 10,
      sort: options?.sort ?? 'desc',
      order_by: mapPoolSortField(options?.orderBy),
    };
    if (options?.cursor) params.cursor = options.cursor;

    return this._get<PoolSearchResponse>(`/networks/${pathSegment('networkId', networkId)}/pools/search`, params);
  }
  
  /**
   * Get detailed information about a specific pool.
   * 
   * @param networkId - Network identifier (e.g., 'ethereum', 'solana')
   * @param poolAddress - On-chain address of the pool
   * @param options - Additional options for pool details
   * @returns Detailed pool information
   */
  async getDetails(
    networkId: string, 
    poolAddress: string, 
    options?: PoolDetailsOptions
  ): Promise<PoolDetails> {
    if (!networkId) {
      throw new Error('Network ID is required');
    }
    if (!poolAddress) {
      throw new Error('Pool address is required');
    }
    
    const params: Record<string, any> = {};
    if (options?.inversed) params.inversed = 'true';
    
    return this._get<PoolDetails>(`/networks/${pathSegment('networkId', networkId)}/pools/${pathSegment('poolAddress', poolAddress)}`, params);
  }
  
  /**
   * Get OHLCV (Open-High-Low-Close-Volume) data for a pool.
   *
   * History depth and candle interval depend on the plan: without a key, the last
   * 24 hours at `1h` and longer (`start: '-24h'` selects exactly that). A request
   * outside the plan throws an `ApiError` with status 403. See https://docs.dexpaprika.com/knowledge-base/rate-limits#ohlcv-limits-by-plan
   * 
   * @param networkId - Network identifier (e.g., 'ethereum', 'solana')
   * @param poolAddress - On-chain address of the pool
   * @param options - OHLCV options including time range and interval
   * @returns Time-series OHLCV data
   */
  async getOHLCV(
    networkId: string, 
    poolAddress: string, 
    options: OHLCVOptions
  ): Promise<OHLCVRecord[]> {
    if (!networkId) {
      throw new Error('Network ID is required');
    }
    if (!poolAddress) {
      throw new Error('Pool address is required');
    }
    
    const params: Record<string, any> = { 
      start: options.start,
      limit: options.limit ?? 10,
      interval: options.interval ?? '24h'
    };
    
    if (options.end) params.end = options.end;
    if (options.inversed) params.inversed = 'true';
    
    const rows = await this._get<OHLCVRecord[]>(`/networks/${pathSegment('networkId', networkId)}/pools/${pathSegment('poolAddress', poolAddress)}/ohlcv`, params);
    return withVolume(rows);
  }
  
  /**
   * Get transaction history for a specific pool.
   * 
   * @param networkId - Network identifier (e.g., 'ethereum', 'solana')
   * @param poolAddress - On-chain address of the pool
   * @param options - Pagination options
   * @returns Pool transactions under `transactions`, plus `page_info`
   */
  async getTxs(
    networkId: string, 
    poolAddress: string, 
    options?: TransactionOptions
  ): Promise<TransactionsResponse> {
    if (!networkId) {
      throw new Error('Network ID is required');
    }
    if (!poolAddress) {
      throw new Error('Pool address is required');
    }
    
    const params: Record<string, any> = {
      page: options?.page ?? 0,
      limit: options?.limit ?? 10
    };
    
    if (options?.cursor) params.cursor = options.cursor;
    if (options?.from !== undefined) params.from = options.from;
    if (options?.to !== undefined) params.to = options.to;

    return this._get<TransactionsResponse>(`/networks/${pathSegment('networkId', networkId)}/pools/${pathSegment('poolAddress', poolAddress)}/transactions`, params);
  }
  
  /**
   * Alternative method name for getTransactions
   * 
   * @param networkId - Network identifier (e.g., 'ethereum', 'solana')
   * @param poolAddress - On-chain address of the pool
   * @param options - Pagination options
   * @returns Pool transactions under `transactions`, plus `page_info`
   */
  getTransactions(
    networkId: string,
    poolAddress: string,
    options?: TransactionOptions
  ): Promise<TransactionsResponse> {
    return this.getTxs(networkId, poolAddress, options);
  }

  /**
   * Filter pools on a network by volume, liquidity, transactions, price change,
   * and creation date.
   *
   * Backed by the unified /networks/{network}/pools/search endpoint. The request
   * sends `order_by` (mapped from the legacy `sortBy`) and `sort` (direction),
   * and is cursor-paginated (pass `cursor`; read `has_next_page`/`next_cursor`
   * from the response). Legacy filter param names are mapped to canonical ones.
   *
   * The endpoint ignores query parameters it does not recognize and still
   * answers 200, so a misspelled bound comes back as a full unfiltered page
   * rather than an error. Compare against an unfiltered call when in doubt.
   * Without an API key you get the first page; paging with cursor needs a
   * key (a free key reads 5 pages per search).
   *
   * @param networkId - Network identifier (e.g., 'ethereum', 'solana')
   * @param options - Filter criteria and cursor pagination options
   * @returns Search response with filtered pool results
   */
  async filter(
    networkId: string,
    options?: PoolFilterOptions
  ): Promise<PoolSearchResponse> {
    if (!networkId) {
      throw new Error('Network ID is required');
    }

    const params: Record<string, any> = {
      limit: options?.limit ?? 10,
      order_by: mapPoolSortField(options?.sortBy),
      sort: options?.sortDir ?? 'desc',
    };
    if (options?.cursor) params.cursor = options.cursor;

    const filters: Record<string, any> = {};
    if (options?.volume24hMin !== undefined) filters.volume_24h_min = options.volume24hMin;
    if (options?.volume24hMax !== undefined) filters.volume_24h_max = options.volume24hMax;
    if (options?.volume7dMin !== undefined) filters.volume_7d_min = options.volume7dMin;
    if (options?.volume7dMax !== undefined) filters.volume_7d_max = options.volume7dMax;
    if (options?.liquidityUsdMin !== undefined) filters.liquidity_usd_min = options.liquidityUsdMin;
    if (options?.liquidityUsdMax !== undefined) filters.liquidity_usd_max = options.liquidityUsdMax;
    if (options?.txns24hMin !== undefined) filters.txns_24h_min = options.txns24hMin;
    if (options?.priceChange24hMin !== undefined) filters.price_change_percentage_24h_min = options.priceChange24hMin;
    if (options?.priceChange24hMax !== undefined) filters.price_change_percentage_24h_max = options.priceChange24hMax;
    if (options?.priceChange48hMin !== undefined) filters.price_change_percentage_48h_min = options.priceChange48hMin;
    if (options?.priceChange48hMax !== undefined) filters.price_change_percentage_48h_max = options.priceChange48hMax;
    if (options?.priceChange6hMin !== undefined) filters.price_change_percentage_6h_min = options.priceChange6hMin;
    if (options?.priceChange6hMax !== undefined) filters.price_change_percentage_6h_max = options.priceChange6hMax;
    if (options?.priceChange1hMin !== undefined) filters.price_change_percentage_1h_min = options.priceChange1hMin;
    if (options?.priceChange1hMax !== undefined) filters.price_change_percentage_1h_max = options.priceChange1hMax;
    if (options?.priceChange5mMin !== undefined) filters.price_change_percentage_5m_min = options.priceChange5mMin;
    if (options?.priceChange5mMax !== undefined) filters.price_change_percentage_5m_max = options.priceChange5mMax;
    if (options?.createdAfter !== undefined) filters.created_after = options.createdAfter;
    if (options?.createdBefore !== undefined) filters.created_before = options.createdBefore;
    Object.assign(params, mapPoolFilterParams(filters));

    return this._get<PoolSearchResponse>(`/networks/${pathSegment('networkId', networkId)}/pools/search`, params);
  }

  /**
   * Get a technical indicator for a pool: `rsi`, `ema`, `macd`, `bbands` or
   * `vwap`, computed server-side from the pool's OHLCV candles.
   *
   * Available on every plan, with the same `interval` and history limits as
   * `pools.getOHLCV()`. Those numbers move, so read them from
   * https://docs.dexpaprika.com/knowledge-base/rate-limits and
   * https://dexpaprika.com/api/pricing rather than from this doc comment.
   *
   * Only the options you set are sent; the API fills in its own defaults for
   * anything left out and reports what it used on the response's
   * `parameters`. Send only the parameters the chosen indicator accepts
   * (e.g. `fast_period` belongs to `macd` only); the API answers HTTP 400 for
   * one that does not apply. A range too short to compute the indicator also
   * answers 400. See https://docs.dexpaprika.com/tutorials/technical-indicators
   * for how to read each indicator's output.
   *
   * @param networkId - Network identifier (e.g., 'ethereum', 'solana')
   * @param poolAddress - On-chain address of the pool
   * @param options - Which indicator to compute, interval, range and its specific parameters
   * @returns The indicator's time series plus the parameters actually used
   */
  async getIndicator(
    networkId: string,
    poolAddress: string,
    options: IndicatorOptions
  ): Promise<PoolIndicatorResponse> {
    if (!networkId) {
      throw new Error('Network ID is required');
    }
    if (!poolAddress) {
      throw new Error('Pool address is required');
    }
    if (!options?.indicator) {
      throw new Error('indicator is required');
    }

    const params = buildIndicatorParams(options);

    return this._get<PoolIndicatorResponse>(
      `/networks/${pathSegment('networkId', networkId)}/pools/${pathSegment('poolAddress', poolAddress)}/indicators`,
      params
    );
  }
}