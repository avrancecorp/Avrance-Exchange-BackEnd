/**
 * Cache Service - Redis-based caching layer with in-memory fallback
 *
 * Provides caching for:
 * - Market data (15s TTL)
 * - Order book (10s TTL)
 * - User portfolio (60s TTL)
 * - Project list (5min TTL)
 *
 * Falls back to in-memory cache if Redis is not available
 */

import { Redis } from 'ioredis';
import { logger } from '../lib/logger.js';

// Cache TTL constants (in seconds)
export const CACHE_TTL = {
  MARKET_DATA: 15,      // 15 seconds - frequently changing
  ORDER_BOOK: 10,       // 10 seconds - real-time trading data
  USER_PORTFOLIO: 60,   // 1 minute - user-specific, changes on trades
  USER_ORDERS: 30,      // 30 seconds - user's open orders
  PROJECT_LIST: 300,    // 5 minutes - rarely changes
  DIVIDENDS: 300,       // 5 minutes - rarely changes
  GEO_LOCATION: 3600,   // 1 hour - IP geolocation data
} as const;

// Cache key prefixes
export const CACHE_KEYS = {
  MARKET_DATA: 'market',
  ORDER_BOOK: 'orderbook',
  PORTFOLIO: 'portfolio',
  USER_ORDERS: 'orders',
  PROJECT_LIST: 'projects',
  DIVIDENDS: 'dividends',
  GEO_IP: 'geo:ip',
} as const;

// In-memory cache entry
interface MemoryCacheEntry {
  data: string;
  expiresAt: number;
}

class CacheService {
  private client: Redis | null = null;
  private isConnected = false;
  private maxRetries = 3;

  // In-memory fallback cache
  private memoryCache: Map<string, MemoryCacheEntry> = new Map();
  private useMemoryCache = false;
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.connect();
  }

  private async connect() {
    const redisUrl = process.env.REDIS_URL;

    if (!redisUrl) {
      logger.info('REDIS_URL not configured, using in-memory cache (fast but single-instance)');
      this.useMemoryCache = true;
      this.startMemoryCleanup();
      return;
    }

    try {
      this.client = new Redis(redisUrl, {
        maxRetriesPerRequest: 3,
        retryStrategy: (times: number) => {
          if (times > this.maxRetries) {
            logger.warn('Redis max retries exceeded, falling back to in-memory cache');
            this.useMemoryCache = true;
            this.startMemoryCleanup();
            return null;
          }
          return Math.min(times * 100, 3000);
        },
        lazyConnect: true,
      });

      this.client!.on('connect', () => {
        this.isConnected = true;
        this.useMemoryCache = false;
        logger.info('Redis cache connected');
      });

      this.client!.on('error', (err: Error) => {
        logger.error('Redis cache error:', err.message);
        this.isConnected = false;
        if (!this.useMemoryCache) {
          this.useMemoryCache = true;
          this.startMemoryCleanup();
        }
      });

      this.client!.on('close', () => {
        this.isConnected = false;
        logger.warn('Redis connection closed');
      });

      await this.client!.connect();
    } catch (error) {
      logger.warn('Failed to connect to Redis, using in-memory cache:', error);
      this.client = null;
      this.useMemoryCache = true;
      this.startMemoryCleanup();
    }
  }

  // Start periodic cleanup for in-memory cache
  private startMemoryCleanup() {
    if (this.cleanupInterval) return;
    this.cleanupInterval = setInterval(() => {
      const now = Date.now();
      for (const [key, entry] of this.memoryCache.entries()) {
        if (entry.expiresAt < now) {
          this.memoryCache.delete(key);
        }
      }
    }, 30000); // Cleanup every 30 seconds
  }

  /**
   * Check if cache is available
   */
  isAvailable(): boolean {
    return this.useMemoryCache || (this.isConnected && this.client !== null);
  }

  /**
   * Get value from cache
   */
  async get<T>(key: string): Promise<T | null> {
    // Try in-memory cache first
    if (this.useMemoryCache) {
      const entry = this.memoryCache.get(key);
      if (entry && entry.expiresAt > Date.now()) {
        try {
          return JSON.parse(entry.data) as T;
        } catch {
          return null;
        }
      }
      this.memoryCache.delete(key);
      return null;
    }

    // Try Redis
    if (!this.isConnected || !this.client) return null;

    try {
      const data = await this.client.get(key);
      if (!data) return null;
      return JSON.parse(data) as T;
    } catch (error) {
      logger.error(`Cache get error for key ${key}:`, error);
      return null;
    }
  }

  /**
   * Set value in cache with TTL
   */
  async set<T>(key: string, value: T, ttlSeconds: number): Promise<boolean> {
    const jsonData = JSON.stringify(value);

    // Use in-memory cache
    if (this.useMemoryCache) {
      this.memoryCache.set(key, {
        data: jsonData,
        expiresAt: Date.now() + ttlSeconds * 1000,
      });
      return true;
    }

    // Use Redis
    if (!this.isConnected || !this.client) return false;

    try {
      await this.client.setex(key, ttlSeconds, jsonData);
      return true;
    } catch (error) {
      logger.error(`Cache set error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Delete key from cache
   */
  async delete(key: string): Promise<boolean> {
    // Delete from memory cache
    if (this.useMemoryCache) {
      this.memoryCache.delete(key);
      return true;
    }

    // Delete from Redis
    if (!this.isConnected || !this.client) return false;

    try {
      await this.client.del(key);
      return true;
    } catch (error) {
      logger.error(`Cache delete error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Delete all keys matching a pattern
   */
  async deletePattern(pattern: string): Promise<number> {
    // Delete from memory cache
    if (this.useMemoryCache) {
      const regex = new RegExp(pattern.replace(/\*/g, '.*'));
      let count = 0;
      for (const key of this.memoryCache.keys()) {
        if (regex.test(key)) {
          this.memoryCache.delete(key);
          count++;
        }
      }
      return count;
    }

    // Delete from Redis
    if (!this.isConnected || !this.client) return 0;

    try {
      const keys = await this.client.keys(pattern);
      if (keys.length === 0) return 0;
      return await this.client.del(...keys);
    } catch (error) {
      logger.error(`Cache deletePattern error for ${pattern}:`, error);
      return 0;
    }
  }

  /**
   * Invalidate user-specific cache (call after trades, orders, etc.)
   */
  async invalidateUserCache(userId: string): Promise<void> {
    await Promise.all([
      this.delete(`${CACHE_KEYS.PORTFOLIO}:${userId}`),
      this.delete(`${CACHE_KEYS.USER_ORDERS}:${userId}`),
      this.deletePattern(`${CACHE_KEYS.USER_ORDERS}:${userId}:*`),
    ]);
  }

  /**
   * Invalidate market data cache (call after new trades)
   */
  async invalidateMarketCache(symbol: string): Promise<void> {
    await Promise.all([
      this.delete(`${CACHE_KEYS.MARKET_DATA}:${symbol}`),
      this.delete(`${CACHE_KEYS.ORDER_BOOK}:${symbol}`),
    ]);
  }

  // ==================== Helper Methods ====================

  /**
   * Get or set pattern - fetch from cache or execute function and cache result
   */
  async getOrSet<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttlSeconds: number
  ): Promise<T> {
    // Try cache first
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    // Fetch fresh data
    const data = await fetchFn();

    // Cache the result (don't await to avoid blocking)
    this.set(key, data, ttlSeconds).catch(() => {});

    return data;
  }

  /**
   * Build cache key from parts
   */
  buildKey(...parts: string[]): string {
    return parts.join(':');
  }

  /**
   * Get cache stats
   */
  getStats(): { type: string; size?: number } {
    if (this.useMemoryCache) {
      return { type: 'memory', size: this.memoryCache.size };
    }
    return { type: 'redis' };
  }

  /**
   * Close connection
   */
  async disconnect(): Promise<void> {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    if (this.client) {
      await this.client.quit();
      this.client = null;
      this.isConnected = false;
    }
  }
}

// Export singleton instance
export const cacheService = new CacheService();
export default CacheService;
