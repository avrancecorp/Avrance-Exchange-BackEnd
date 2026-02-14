import { Router } from 'express';
import { marketController } from '../controllers/market.controller.js';

const router = Router();

/**
 * GET /api/market/coins
 * Get market data for multiple coins
 * Query params: vs_currency, ids, order, per_page, page, sparkline, price_change_percentage
 */
router.get('/coins', marketController.getCoinMarkets.bind(marketController));

/**
 * GET /api/market/coins/:coinId
 * Get detailed information about a specific coin
 */
router.get('/coins/:coinId', marketController.getCoinDetails.bind(marketController));

/**
 * GET /api/market/global
 * Get global cryptocurrency market data
 */
router.get('/global', marketController.getGlobalMarketData.bind(marketController));

/**
 * GET /api/market/trending
 * Get trending coins
 */
router.get('/trending', marketController.getTrendingCoins.bind(marketController));

/**
 * GET /api/market/prices
 * Get coin prices
 * Query params: ids (required, comma-separated), vs_currencies (optional, comma-separated)
 */
router.get('/prices', marketController.getCoinPrices.bind(marketController));

/**
 * GET /api/market/coins/:coinId/chart
 * Get historical market data for a coin
 * Query params: days (default: 7), vs_currency (default: usd)
 */
router.get('/coins/:coinId/chart', marketController.getCoinMarketChart.bind(marketController));

export default router;
