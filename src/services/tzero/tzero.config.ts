/**
 * tZERO Integration Configuration
 *
 * tZERO Connect API provides regulated infrastructure for digital securities:
 * - Tokenization and Issuance APIs
 * - Secondary Trading APIs
 * - Data APIs (order book, trades, best bid/offer)
 * - KYC/AML compliance
 *
 * Reference: https://www.tzero.com/connect
 */

export const TZERO_CONFIG = {
  // API Environments - Use TZERO_BASE_URL from .env if available
  environments: {
    sandbox: {
      baseUrl: process.env.TZERO_BASE_URL || 'https://gateway-web-api-test.tzero.com/primary-issuance-api/v1',
      websocketUrl: 'wss://ws-sandbox.tzero.com/v1',
    },
    production: {
      baseUrl: process.env.TZERO_BASE_URL || 'https://gateway-web-api.tzero.com/primary-issuance-api/v1',
      websocketUrl: 'wss://ws.tzero.com/v1',
    },
  },

  // API Endpoints
  endpoints: {
    // Authentication
    auth: {
      token: '/auth/token',
      refresh: '/auth/refresh',
    },

    // KYC/AML & Identity
    identity: {
      createInvestor: '/investors',
      getInvestor: '/investors/:id',
      updateInvestor: '/investors/:id',
      verifyIdentity: '/investors/:id/verify',
      kycStatus: '/investors/:id/kyc-status',
      amlCheck: '/investors/:id/aml-check',
      accreditationStatus: '/investors/:id/accreditation',
      accreditation: '/investors/:investorId/accreditation',
    },

    // Tokenization & Issuance
    issuance: {
      createOffering: '/offerings',
      getOffering: '/offerings/:id',
      listOfferings: '/offerings',
      updateOffering: '/offerings/:id',
      submitForReview: '/offerings/:id/submit',
      issueTokens: '/offerings/:id/issue',
      getTokenHolders: '/offerings/:id/holders',
    },

    // Token Operations
    tokens: {
      mint: '/tokens/:tokenId/mint',
      burn: '/tokens/:tokenId/burn',
      transfer: '/tokens/:offeringId/transfer',
      freeze: '/tokens/:tokenId/freeze',
      unfreeze: '/tokens/:tokenId/unfreeze',
      balance: '/tokens/:offeringId/balance',
      holders: '/tokens/:tokenId/holders',
    },

    // Trading (ATS)
    trading: {
      createOrder: '/orders',
      cancelOrder: '/orders/:id/cancel',
      getOrder: '/orders/:id',
      listOrders: '/orders',
      orderBook: '/market/:symbol/orderbook',
      trades: '/market/:symbol/trades',
      quote: '/market/:symbol/quote',
    },

    // Market Data
    marketData: {
      ticker: '/market/:symbol/ticker',
      ohlcv: '/market/:symbol/ohlcv',
      depth: '/market/:symbol/depth',
      bestBidOffer: '/market/:symbol/bbo',
      recentTrades: '/market/:symbol/trades/recent',
    },

    // Custody
    custody: {
      accounts: '/custody/accounts',
      createAccount: '/custody/accounts',
      getAccount: '/custody/accounts/:id',
      deposit: '/custody/accounts/:id/deposit',
      withdraw: '/custody/accounts/:id/withdraw',
      holdings: '/custody/accounts/:id/holdings',
    },

    // Compliance
    compliance: {
      transferCheck: '/compliance/transfer-check',
      restrictionRules: '/compliance/rules',
      blockedCountries: '/compliance/blocked-countries',
      investorLimits: '/compliance/investor-limits',
    },

    // Dividends & Corporate Actions
    corporateActions: {
      declareDividend: '/corporate-actions/dividend',
      getDividends: '/corporate-actions/dividends',
      processDistribution: '/corporate-actions/:id/distribute',
    },

    // Webhooks
    webhooks: {
      register: '/webhooks',
      list: '/webhooks',
      delete: '/webhooks/:id',
      test: '/webhooks/:id/test',
    },
  },

  // Webhook Event Types
  webhookEvents: {
    // Investor Events
    INVESTOR_CREATED: 'investor.created',
    INVESTOR_VERIFIED: 'investor.verified',
    INVESTOR_KYC_APPROVED: 'investor.kyc.approved',
    INVESTOR_KYC_REJECTED: 'investor.kyc.rejected',
    INVESTOR_ACCREDITED: 'investor.accredited',

    // Token Events
    TOKEN_MINTED: 'token.minted',
    TOKEN_BURNED: 'token.burned',
    TOKEN_TRANSFERRED: 'token.transferred',
    TOKEN_FROZEN: 'token.frozen',
    TOKEN_UNFROZEN: 'token.unfrozen',

    // Trading Events
    ORDER_CREATED: 'order.created',
    ORDER_FILLED: 'order.filled',
    ORDER_PARTIALLY_FILLED: 'order.partially_filled',
    ORDER_CANCELLED: 'order.cancelled',
    TRADE_EXECUTED: 'trade.executed',

    // Corporate Actions
    DIVIDEND_DECLARED: 'dividend.declared',
    DIVIDEND_DISTRIBUTED: 'dividend.distributed',

    // Compliance Events
    TRANSFER_BLOCKED: 'transfer.blocked',
    COMPLIANCE_ALERT: 'compliance.alert',
  },

  // Offering Types (SEC Regulations)
  offeringTypes: {
    REG_D_506B: 'reg_d_506b',      // Up to 35 non-accredited investors
    REG_D_506C: 'reg_d_506c',      // Accredited investors only, general solicitation allowed
    REG_A_PLUS: 'reg_a_plus',      // Up to $75M/year, available to all investors
    REG_CF: 'reg_cf',              // Crowdfunding, up to $5M/year
    REG_S: 'reg_s',                // Offshore offerings
  },

  // Order Types
  orderTypes: {
    MARKET: 'market',
    LIMIT: 'limit',
    STOP: 'stop',
    STOP_LIMIT: 'stop_limit',
  },

  // Order Sides
  orderSides: {
    BUY: 'buy',
    SELL: 'sell',
  },

  // Time in Force
  timeInForce: {
    GTC: 'gtc',        // Good Till Cancelled
    DAY: 'day',        // Day order
    IOC: 'ioc',        // Immediate or Cancel
    FOK: 'fok',        // Fill or Kill
  },

  // KYC Levels
  kycLevels: {
    BASIC: 'basic',           // Name, email, phone
    STANDARD: 'standard',     // + ID verification
    ENHANCED: 'enhanced',     // + Address verification, source of funds
    ACCREDITED: 'accredited', // Full accredited investor verification
  },

  // Investor Types
  investorTypes: {
    INDIVIDUAL: 'individual',
    JOINT: 'joint',
    TRUST: 'trust',
    IRA: 'ira',
    ENTITY: 'entity',
    INSTITUTIONAL: 'institutional',
  },
};

// Type definitions
export interface TZeroCredentials {
  apiKey: string;
  apiSecret: string;
  partnerId: string;
}

export interface TZeroInvestor {
  id: string;
  externalId?: string;
  type: string;
  email: string;
  phone?: string;
  firstName: string;
  lastName: string;
  dateOfBirth?: string;
  ssn?: string; // Encrypted
  address: {
    street1: string;
    street2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  kycStatus: 'pending' | 'approved' | 'rejected' | 'expired';
  amlStatus: 'pending' | 'cleared' | 'flagged' | 'blocked';
  accreditationStatus: 'not_verified' | 'pending' | 'verified' | 'expired';
  investorType: string;
  createdAt: string;
  updatedAt: string;
}

export interface TZeroOffering {
  id: string;
  name: string;
  symbol: string;
  description: string;
  offeringType: string;
  totalShares: number;
  pricePerShare: number;
  minInvestment: number;
  maxInvestment?: number;
  startDate: string;
  endDate?: string;
  status: 'draft' | 'pending_review' | 'approved' | 'active' | 'closed' | 'cancelled';
  tokenContractAddress?: string;
  documents: {
    ppm?: string;           // Private Placement Memorandum
    subscriptionAgreement?: string;
    operatingAgreement?: string;
  };
  compliance: {
    accreditedOnly: boolean;
    maxInvestors?: number;
    blockedCountries: string[];
    lockupPeriod?: number;  // Days
  };
}

export interface TZeroOrder {
  id: string;
  investorId: string;
  symbol: string;
  side: 'buy' | 'sell';
  type: string;
  quantity: number;
  price?: number;
  stopPrice?: number;
  timeInForce: string;
  status: 'pending' | 'open' | 'partially_filled' | 'filled' | 'cancelled' | 'rejected';
  filledQuantity: number;
  averagePrice?: number;
  createdAt: string;
  updatedAt: string;
}

export interface TZeroTrade {
  id: string;
  orderId: string;
  symbol: string;
  side: 'buy' | 'sell';
  quantity: number;
  price: number;
  total: number;
  fee: number;
  executedAt: string;
  settlementDate: string;
  status: 'pending' | 'settled' | 'failed';
}

export interface TZeroMarketData {
  symbol: string;
  lastPrice: number;
  bid: number;
  ask: number;
  bidSize: number;
  askSize: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  change24h: number;
  changePercent24h: number;
  timestamp: string;
}

export default TZERO_CONFIG;
