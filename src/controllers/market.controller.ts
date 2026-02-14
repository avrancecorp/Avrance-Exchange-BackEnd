import { Request, Response, NextFunction } from 'express';
import { coingeckoService } from '../services/coingecko.service.js';
import { successResponse } from '../utils/response.util.js';

export class MarketController {
  /**
   * Get market data for multiple coins
   * GET /api/market/coins
   */
  async getCoinMarkets(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        vs_currency = 'usd',
        ids,
        order = 'market_cap_desc',
        per_page = '50',
        page = '1',
        sparkline = 'true',
        price_change_percentage = '24h,7d',
      } = req.query;

      const coins = await coingeckoService.getCoinMarkets({
        vs_currency: vs_currency as string,
        ids: ids as string | undefined,
        order: order as string,
        per_page: parseInt(per_page as string, 10),
        page: parseInt(page as string, 10),
        sparkline: sparkline === 'true',
        price_change_percentage: price_change_percentage as string,
      });

      res.json(
        successResponse(coins, 'Market data fetched successfully')
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get detailed information about a specific coin
   * GET /api/market/coins/:coinId
   */
  async getCoinDetails(req: Request, res: Response, next: NextFunction) {
    try {
      const { coinId } = req.params;

      const coinDetails = await coingeckoService.getCoinDetails(coinId);

      res.json(
        successResponse(coinDetails, `Details for ${coinId} fetched successfully`)
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get global cryptocurrency market data
   * GET /api/market/global
   */
  async getGlobalMarketData(_req: Request, res: Response, next: NextFunction) {
    try {
      const globalData = await coingeckoService.getGlobalMarketData();

      res.json(
        successResponse(globalData, 'Global market data fetched successfully')
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get trending coins
   * GET /api/market/trending
   */
  async getTrendingCoins(_req: Request, res: Response, next: NextFunction) {
    try {
      const trending = await coingeckoService.getTrendingCoins();

      res.json(
        successResponse(trending, 'Trending coins fetched successfully')
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get coin prices
   * GET /api/market/prices?ids=bitcoin,ethereum&vs_currencies=usd,eur
   */
  async getCoinPrices(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { ids, vs_currencies = 'usd' } = req.query;

      if (!ids) {
        res.status(400).json({
          success: false,
          message: 'Coin IDs are required',
        });
        return;
      }

      const coinIds = (ids as string).split(',');
      const currencies = (vs_currencies as string).split(',');

      const prices = await coingeckoService.getCoinPrices(coinIds, currencies);

      res.json(
        successResponse(prices, 'Coin prices fetched successfully')
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get historical market data for a coin
   * GET /api/market/coins/:coinId/chart?days=7&vs_currency=usd
   */
  async getCoinMarketChart(req: Request, res: Response, next: NextFunction) {
    try {
      const { coinId } = req.params;
      const { days = '7', vs_currency = 'usd' } = req.query;

      const chart = await coingeckoService.getCoinMarketChart(
        coinId,
        parseInt(days as string, 10),
        vs_currency as string
      );

      res.json(
        successResponse(chart, `Market chart for ${coinId} fetched successfully`)
      );
    } catch (error) {
      next(error);
    }
  }
}

export const marketController = new MarketController();
