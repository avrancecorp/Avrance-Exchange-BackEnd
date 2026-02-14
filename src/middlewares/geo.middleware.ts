import type { Request, Response, NextFunction } from 'express';
import { cacheService, CACHE_TTL, CACHE_KEYS } from '../services/cache.service.js';
import { logger } from '../lib/index.js';

export interface GeoInfo {
  country: string;
  countryCode: string;
  city?: string;
  region?: string;
  timezone?: string;
  ip: string;
}

interface IpApiResponse {
  status: string;
  country: string;
  countryCode: string;
  city: string;
  regionName: string;
  timezone: string;
  query: string;
}

/**
 * Extract client IP from request
 * Handles proxies, load balancers, and direct connections
 */
const getClientIp = (req: Request): string => {
  const forwardedFor = req.headers['x-forwarded-for'];
  if (forwardedFor) {
    const ips = Array.isArray(forwardedFor)
      ? forwardedFor[0]
      : forwardedFor.split(',')[0];
    return ips.trim();
  }

  const realIp = req.headers['x-real-ip'];
  if (realIp) {
    return Array.isArray(realIp) ? realIp[0] : realIp;
  }

  return req.socket.remoteAddress || req.ip || 'unknown';
};

/**
 * Fetch geo location from ip-api.com (free service, no API key required)
 * Rate limit: 45 requests per minute
 */
const fetchGeoLocation = async (ip: string): Promise<GeoInfo | null> => {
  // Skip for localhost/private IPs
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'unknown' || ip.startsWith('192.168.') || ip.startsWith('10.')) {
    return {
      country: 'Local',
      countryCode: 'LO',
      ip,
    };
  }

  try {
    const response = await fetch(`http://ip-api.com/json/${ip}?fields=status,country,countryCode,city,regionName,timezone,query`);

    if (!response.ok) {
      logger.warn(`Geo API returned status ${response.status} for IP ${ip}`);
      return null;
    }

    const data = (await response.json()) as IpApiResponse;

    if (data.status !== 'success') {
      logger.warn(`Geo lookup failed for IP ${ip}`);
      return null;
    }

    return {
      country: data.country,
      countryCode: data.countryCode,
      city: data.city,
      region: data.regionName,
      timezone: data.timezone,
      ip: data.query,
    };
  } catch (error) {
    logger.error(`Geo lookup error for IP ${ip}:`, error);
    return null;
  }
};

/**
 * Geo tracking middleware
 * - Extracts client IP from request
 * - Checks Redis cache for existing geo data
 * - Fetches from ip-api.com if not cached
 * - Caches result in Redis for 1 hour
 * - Attaches geo info to request object
 */
export const geoTracker = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const clientIp = getClientIp(req);
    const cacheKey = `${CACHE_KEYS.GEO_IP}:${clientIp}`;

    // Try to get from cache first
    const cachedGeo = await cacheService.get<GeoInfo>(cacheKey);

    if (cachedGeo) {
      req.geo = cachedGeo;
      next();
      return;
    }

    // Fetch from API (non-blocking for response)
    const geoInfo = await fetchGeoLocation(clientIp);

    if (geoInfo) {
      req.geo = geoInfo;
      // Cache the result (don't await to avoid blocking)
      cacheService.set(cacheKey, geoInfo, CACHE_TTL.GEO_LOCATION).catch((err) => {
        logger.error('Failed to cache geo info:', err);
      });
    } else {
      // Set a fallback so we don't retry failed lookups constantly
      req.geo = {
        country: 'Unknown',
        countryCode: 'XX',
        ip: clientIp,
      };
      // Cache unknown for shorter period (10 minutes)
      cacheService.set(cacheKey, req.geo, 600).catch(() => {});
    }

    next();
  } catch (error) {
    // Don't block the request on geo tracking errors
    logger.error('Geo middleware error:', error);
    next();
  }
};
