import axios from 'axios';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

const COINGECKO_BASE_URL = 'https://api.coingecko.com/api/v3';

const coingeckoAxios = axios.create({
  baseURL: COINGECKO_BASE_URL,
  headers: {
    'x-cg-demo-api-key': env.COINGECKO_API_KEY,
  },
});

export interface CoinMarketData {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  market_cap: number;
  market_cap_rank: number;
  fully_diluted_valuation: number | null;
  total_volume: number;
  high_24h: number;
  low_24h: number;
  price_change_24h: number;
  price_change_percentage_24h: number;
  market_cap_change_24h: number;
  market_cap_change_percentage_24h: number;
  circulating_supply: number;
  total_supply: number | null;
  max_supply: number | null;
  ath: number;
  ath_change_percentage: number;
  ath_date: string;
  atl: number;
  atl_change_percentage: number;
  atl_date: string;
  last_updated: string;
  sparkline_in_7d?: {
    price: number[];
  };
}

export interface GlobalMarketData {
  data: {
    active_cryptocurrencies: number;
    upcoming_icos: number;
    ongoing_icos: number;
    ended_icos: number;
    markets: number;
    total_market_cap: Record<string, number>;
    total_volume: Record<string, number>;
    market_cap_percentage: Record<string, number>;
    market_cap_change_percentage_24h_usd: number;
    updated_at: number;
  };
}

export interface CoinDetails {
  id: string;
  symbol: string;
  name: string;
  description: {
    en: string;
  };
  image: {
    thumb: string;
    small: string;
    large: string;
  };
  market_data: {
    current_price: Record<string, number>;
    market_cap: Record<string, number>;
    total_volume: Record<string, number>;
    high_24h: Record<string, number>;
    low_24h: Record<string, number>;
    price_change_24h: number;
    price_change_percentage_24h: number;
    price_change_percentage_7d: number;
    price_change_percentage_30d: number;
    market_cap_change_24h: number;
    market_cap_change_percentage_24h: number;
    circulating_supply: number;
    total_supply: number | null;
    max_supply: number | null;
    ath: Record<string, number>;
    ath_change_percentage: Record<string, number>;
    ath_date: Record<string, string>;
    atl: Record<string, number>;
    atl_change_percentage: Record<string, number>;
    atl_date: Record<string, string>;
  };
}

class CoingeckoService {
  /**
   * Get market data for multiple coins
   */
  async getCoinMarkets(params: {
    vs_currency?: string;
    ids?: string;
    order?: string;
    per_page?: number;
    page?: number;
    sparkline?: boolean;
    price_change_percentage?: string;
  } = {}): Promise<CoinMarketData[]> {
    try {
      const {
        vs_currency = 'usd',
        order = 'market_cap_desc',
        per_page = 100,
        page = 1,
        sparkline = true,
        price_change_percentage = '24h,7d',
      } = params;

      const response = await coingeckoAxios.get<CoinMarketData[]>('/coins/markets', {
        params: {
          vs_currency,
          ids: params.ids,
          order,
          per_page,
          page,
          sparkline,
          price_change_percentage,
        },
      });

      logger.info(`Fetched ${response.data.length} coins from CoinGecko`);
      return response.data;
    } catch (error) {
      logger.error('Error fetching coin markets from CoinGecko:', error);
      throw new Error('Failed to fetch market data');
    }
  }

  /**
   * Get detailed information about a specific coin
   */
  async getCoinDetails(coinId: string): Promise<CoinDetails> {
    try {
      const response = await coingeckoAxios.get<CoinDetails>(`/coins/${coinId}`, {
        params: {
          localization: false,
          tickers: false,
          market_data: true,
          community_data: false,
          developer_data: false,
          sparkline: true,
        },
      });

      logger.info(`Fetched details for ${coinId} from CoinGecko`);
      return response.data;
    } catch (error) {
      logger.error(`Error fetching coin details for ${coinId}:`, error);
      throw new Error(`Failed to fetch details for ${coinId}`);
    }
  }

  /**
   * Get global cryptocurrency market data
   */
  async getGlobalMarketData(): Promise<GlobalMarketData> {
    try {
      const response = await coingeckoAxios.get<GlobalMarketData>('/global');

      logger.info('Fetched global market data from CoinGecko');
      return response.data;
    } catch (error) {
      logger.error('Error fetching global market data:', error);
      throw new Error('Failed to fetch global market data');
    }
  }

  /**
   * Get trending coins
   */
  async getTrendingCoins(): Promise<any> {
    try {
      const response = await coingeckoAxios.get('/search/trending');

      logger.info('Fetched trending coins from CoinGecko');
      return response.data;
    } catch (error) {
      logger.error('Error fetching trending coins:', error);
      throw new Error('Failed to fetch trending coins');
    }
  }

  /**
   * Get coin price by IDs
   */
  async getCoinPrices(
    coinIds: string[],
    vsCurrencies: string[] = ['usd']
  ): Promise<Record<string, Record<string, number>>> {
    try {
      const response = await coingeckoAxios.get('/simple/price', {
        params: {
          ids: coinIds.join(','),
          vs_currencies: vsCurrencies.join(','),
          include_24hr_change: true,
          include_market_cap: true,
          include_24hr_vol: true,
        },
      });

      logger.info(`Fetched prices for ${coinIds.length} coins`);
      return response.data;
    } catch (error) {
      logger.error('Error fetching coin prices:', error);
      throw new Error('Failed to fetch coin prices');
    }
  }

  /**
   * Get historical market data for a coin
   */
  async getCoinMarketChart(
    coinId: string,
    days: number = 7,
    vsCurrency: string = 'usd'
  ): Promise<any> {
    try {
      const response = await coingeckoAxios.get(`/coins/${coinId}/market_chart`, {
        params: {
          vs_currency: vsCurrency,
          days,
        },
      });

      logger.info(`Fetched market chart for ${coinId} (${days} days)`);
      return response.data;
    } catch (error) {
      logger.error(`Error fetching market chart for ${coinId}:`, error);
      throw new Error(`Failed to fetch market chart for ${coinId}`);
    }
  }
}

export const coingeckoService = new CoingeckoService();
