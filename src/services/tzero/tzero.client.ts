/**
 * tZERO API Client
 *
 * Main client for interacting with tZERO Connect APIs:
 * - Authentication & token management
 * - Request signing & security
 * - Rate limiting & retry logic
 * - Error handling
 */

import axios, { AxiosInstance, AxiosRequestConfig, AxiosError } from 'axios';
import * as crypto from 'crypto';
import TZERO_CONFIG, { TZeroCredentials } from './tzero.config.js';

export class TZeroClient {
  private client: AxiosInstance;
  private credentials: TZeroCredentials;
  private accessToken: string | null = null;
  private tokenExpiry: Date | null = null;
  private environment: 'sandbox' | 'production';

  constructor(
    credentials: TZeroCredentials,
    environment: 'sandbox' | 'production' = 'sandbox'
  ) {
    this.credentials = credentials;
    this.environment = environment;

    const envConfig = TZERO_CONFIG.environments[environment];

    this.client = axios.create({
      baseURL: envConfig.baseUrl,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'x-apikey': credentials.apiKey,
        'X-Partner-ID': credentials.partnerId,
        'X-App-ID': process.env.TZERO_APP_ID || credentials.apiKey,
      },
    });

    // Request interceptor for authentication & signing
    this.client.interceptors.request.use(
      async (config) => {
        // Ensure we have a valid access token
        await this.ensureAuthenticated();

        if (this.accessToken) {
          config.headers.Authorization = `Bearer ${this.accessToken}`;
        }

        // Add request signature for security
        const signature = this.signRequest(config);
        config.headers['X-Signature'] = signature;
        config.headers['X-Timestamp'] = new Date().toISOString();

        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor for error handling & token refresh
    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        const originalRequest = error.config as AxiosRequestConfig & { _retry?: boolean };

        // Handle 401 - Token expired
        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;
          await this.refreshAccessToken();
          return this.client(originalRequest);
        }

        // Handle rate limiting
        if (error.response?.status === 429) {
          const retryAfter = error.response.headers['retry-after'] || 60;
          await this.sleep(parseInt(retryAfter as string) * 1000);
          return this.client(originalRequest);
        }

        return Promise.reject(this.formatError(error));
      }
    );
  }

  // ==================== Authentication ====================

  /**
   * Authenticate with tZERO using pre-generated Bearer token from environment,
   * or fall back to OAuth client_credentials flow.
   */
  async authenticate(): Promise<void> {
    // Use pre-generated Bearer token if available (tZERO Apigee gateway)
    const bearerToken = process.env.TZERO_BEARER_TOKEN;
    if (bearerToken) {
      this.accessToken = bearerToken;
      // Set a far-future expiry since pre-generated tokens are long-lived
      this.tokenExpiry = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
      return;
    }

    // Fallback: OAuth client_credentials flow
    try {
      const response = await axios.post(
        `${TZERO_CONFIG.environments[this.environment].baseUrl}${TZERO_CONFIG.endpoints.auth.token}`,
        {
          grant_type: 'client_credentials',
          client_id: this.credentials.apiKey,
          client_secret: this.credentials.apiSecret,
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-Partner-ID': this.credentials.partnerId,
          },
        }
      );

      this.accessToken = response.data.access_token;
      this.tokenExpiry = new Date(Date.now() + response.data.expires_in * 1000);
    } catch (error) {
      throw new Error(`tZERO Authentication failed: ${(error as Error).message}`);
    }
  }

  /**
   * Refresh access token
   */
  async refreshAccessToken(): Promise<void> {
    this.accessToken = null;
    this.tokenExpiry = null;
    await this.authenticate();
  }

  /**
   * Ensure we have a valid access token
   */
  private async ensureAuthenticated(): Promise<void> {
    if (!this.accessToken || !this.tokenExpiry || new Date() >= this.tokenExpiry) {
      await this.authenticate();
    }
  }

  // ==================== Request Signing ====================

  /**
   * Sign request for security
   */
  private signRequest(config: AxiosRequestConfig): string {
    const timestamp = new Date().toISOString();
    const method = config.method?.toUpperCase() || 'GET';
    const path = config.url || '';
    const body = config.data ? JSON.stringify(config.data) : '';

    const message = `${timestamp}${method}${path}${body}`;
    const signature = crypto
      .createHmac('sha256', this.credentials.apiSecret)
      .update(message)
      .digest('hex');

    return signature;
  }

  // ==================== Investor/KYC APIs ====================

  /**
   * Create a new investor
   */
  async createInvestor(data: {
    email: string;
    firstName: string;
    lastName: string;
    phone?: string;
    dateOfBirth?: string;
    address: {
      street1: string;
      street2?: string;
      city: string;
      state: string;
      postalCode: string;
      country: string;
    };
    investorType: string;
    externalId?: string;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.identity.createInvestor,
      data
    );
    return response.data;
  }

  /**
   * Get investor by ID
   */
  async getInvestor(investorId: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.identity.getInvestor.replace(':id', investorId)
    );
    return response.data;
  }

  /**
   * Update investor information
   */
  async updateInvestor(investorId: string, data: Partial<any>): Promise<any> {
    const response = await this.client.patch(
      TZERO_CONFIG.endpoints.identity.updateInvestor.replace(':id', investorId),
      data
    );
    return response.data;
  }

  /**
   * Initiate KYC verification
   */
  async initiateKYC(investorId: string, data: {
    kycLevel: string;
    documents?: {
      idFront?: string;     // Base64 or URL
      idBack?: string;
      selfie?: string;
      proofOfAddress?: string;
    };
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.identity.verifyIdentity.replace(':id', investorId),
      data
    );
    return response.data;
  }

  /**
   * Get KYC status
   */
  async getKYCStatus(investorId: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.identity.kycStatus.replace(':id', investorId)
    );
    return response.data;
  }

  /**
   * Check AML status
   */
  async checkAML(investorId: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.identity.amlCheck.replace(':id', investorId)
    );
    return response.data;
  }

  /**
   * Get accreditation status
   */
  async getAccreditationStatus(investorId: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.identity.accreditationStatus.replace(':id', investorId)
    );
    return response.data;
  }

  // ==================== Tokenization/Issuance APIs ====================

  /**
   * Create a new token offering
   */
  async createOffering(data: {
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
    compliance: {
      accreditedOnly: boolean;
      maxInvestors?: number;
      blockedCountries?: string[];
      lockupPeriod?: number;
    };
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.issuance.createOffering,
      data
    );
    return response.data;
  }

  /**
   * Get offering by ID
   */
  async getOffering(offeringId: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.issuance.getOffering.replace(':id', offeringId)
    );
    return response.data;
  }

  /**
   * List all offerings
   */
  async listOfferings(params?: {
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.issuance.listOfferings,
      { params }
    );
    return response.data;
  }

  /**
   * Submit offering for review
   */
  async submitOfferingForReview(offeringId: string): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.issuance.submitForReview.replace(':id', offeringId)
    );
    return response.data;
  }

  /**
   * Issue tokens to an investor
   */
  async issueTokens(offeringId: string, data: {
    investorId: string;
    quantity: number;
    price: number;
    paymentMethod?: string;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.issuance.issueTokens.replace(':id', offeringId),
      data
    );
    return response.data;
  }

  /**
   * Get token holders for an offering
   */
  async getTokenHolders(offeringId: string, params?: {
    limit?: number;
    offset?: number;
  }): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.issuance.getTokenHolders.replace(':id', offeringId),
      { params }
    );
    return response.data;
  }

  // ==================== Token Operations ====================

  /**
   * Mint new tokens
   */
  async mintTokens(tokenId: string, data: {
    recipientId: string;
    amount: number;
    reason?: string;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.tokens.mint.replace(':tokenId', tokenId),
      data
    );
    return response.data;
  }

  /**
   * Burn tokens
   */
  async burnTokens(tokenId: string, data: {
    holderId: string;
    amount: number;
    reason?: string;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.tokens.burn.replace(':tokenId', tokenId),
      data
    );
    return response.data;
  }

  /**
   * Transfer tokens (forced transfer for compliance)
   */
  async transferTokens(tokenId: string, data: {
    fromId: string;
    toId: string;
    amount: number;
    reason?: string;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.tokens.transfer.replace(':tokenId', tokenId),
      data
    );
    return response.data;
  }

  /**
   * Freeze tokens for an address
   */
  async freezeTokens(tokenId: string, data: {
    holderId: string;
    amount?: number;  // If not provided, freeze all
    reason: string;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.tokens.freeze.replace(':tokenId', tokenId),
      data
    );
    return response.data;
  }

  /**
   * Unfreeze tokens
   */
  async unfreezeTokens(tokenId: string, data: {
    holderId: string;
    amount?: number;
    reason: string;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.tokens.unfreeze.replace(':tokenId', tokenId),
      data
    );
    return response.data;
  }

  /**
   * Get token balance for an address
   */
  async getTokenBalance(tokenId: string, address: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.tokens.balance
        .replace(':tokenId', tokenId)
        .replace(':address', address)
    );
    return response.data;
  }

  // ==================== Trading APIs ====================

  /**
   * Create a new order
   */
  async createOrder(data: {
    investorId: string;
    symbol: string;
    side: 'buy' | 'sell';
    type: string;
    quantity: number;
    price?: number;
    stopPrice?: number;
    timeInForce: string;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.trading.createOrder,
      data
    );
    return response.data;
  }

  /**
   * Cancel an order
   */
  async cancelOrder(orderId: string): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.trading.cancelOrder.replace(':id', orderId)
    );
    return response.data;
  }

  /**
   * Get order by ID
   */
  async getOrder(orderId: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.trading.getOrder.replace(':id', orderId)
    );
    return response.data;
  }

  /**
   * List orders
   */
  async listOrders(params?: {
    investorId?: string;
    symbol?: string;
    status?: string;
    side?: string;
    limit?: number;
    offset?: number;
  }): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.trading.listOrders,
      { params }
    );
    return response.data;
  }

  /**
   * Get order book
   */
  async getOrderBook(symbol: string, depth?: number): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.trading.orderBook.replace(':symbol', symbol),
      { params: { depth } }
    );
    return response.data;
  }

  /**
   * Get recent trades
   */
  async getTrades(symbol: string, params?: {
    limit?: number;
    since?: string;
  }): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.trading.trades.replace(':symbol', symbol),
      { params }
    );
    return response.data;
  }

  /**
   * Get quote for a symbol
   */
  async getQuote(symbol: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.trading.quote.replace(':symbol', symbol)
    );
    return response.data;
  }

  // ==================== Market Data APIs ====================

  /**
   * Get ticker data
   */
  async getTicker(symbol: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.marketData.ticker.replace(':symbol', symbol)
    );
    return response.data;
  }

  /**
   * Get OHLCV data
   */
  async getOHLCV(symbol: string, params?: {
    interval: '1m' | '5m' | '15m' | '1h' | '4h' | '1d' | '1w';
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.marketData.ohlcv.replace(':symbol', symbol),
      { params }
    );
    return response.data;
  }

  /**
   * Get market depth
   */
  async getMarketDepth(symbol: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.marketData.depth.replace(':symbol', symbol)
    );
    return response.data;
  }

  /**
   * Get best bid/offer
   */
  async getBestBidOffer(symbol: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.marketData.bestBidOffer.replace(':symbol', symbol)
    );
    return response.data;
  }

  // ==================== Compliance APIs ====================

  /**
   * Check if a transfer is compliant
   */
  async checkTransferCompliance(data: {
    tokenId: string;
    fromId: string;
    toId: string;
    amount: number;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.compliance.transferCheck,
      data
    );
    return response.data;
  }

  /**
   * Get compliance restriction rules
   */
  async getRestrictionRules(tokenId: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.compliance.restrictionRules,
      { params: { tokenId } }
    );
    return response.data;
  }

  // ==================== Corporate Actions ====================

  /**
   * Declare a dividend
   */
  async declareDividend(data: {
    tokenId: string;
    totalAmount: number;
    paymentToken: string;  // ETH, USDC, etc.
    recordDate: string;
    paymentDate: string;
    description: string;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.corporateActions.declareDividend,
      data
    );
    return response.data;
  }

  /**
   * Get dividends for a token
   */
  async getDividends(tokenId: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.corporateActions.getDividends,
      { params: { tokenId } }
    );
    return response.data;
  }

  /**
   * Process dividend distribution
   */
  async processDistribution(dividendId: string): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.corporateActions.processDistribution.replace(':id', dividendId)
    );
    return response.data;
  }

  // ==================== Webhooks ====================

  /**
   * Register a webhook
   */
  async registerWebhook(data: {
    url: string;
    events: string[];
    secret?: string;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.webhooks.register,
      data
    );
    return response.data;
  }

  /**
   * List webhooks
   */
  async listWebhooks(): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.webhooks.list
    );
    return response.data;
  }

  /**
   * Delete a webhook
   */
  async deleteWebhook(webhookId: string): Promise<any> {
    const response = await this.client.delete(
      TZERO_CONFIG.endpoints.webhooks.delete.replace(':id', webhookId)
    );
    return response.data;
  }

  // ==================== Custody Methods ====================

  /**
   * Create custody account
   */
  async createCustodyAccount(data: {
    investorId: string;
    accountType: string;
    taxId?: string;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.custody.createAccount,
      data
    );
    return response.data;
  }

  /**
   * Get custody account details
   */
  async getCustodyAccount(accountId: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.custody.getAccount.replace(':accountId', accountId)
    );
    return response.data;
  }

  /**
   * Get custody holdings
   */
  async getCustodyHoldings(accountId: string): Promise<any> {
    const response = await this.client.get(
      TZERO_CONFIG.endpoints.custody.holdings.replace(':accountId', accountId)
    );
    return response.data;
  }

  /**
   * Initiate custody deposit
   */
  async initiateCustodyDeposit(data: {
    accountId: string;
    amount: number;
    currency: string;
    method: string;
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.custody.deposit.replace(':accountId', data.accountId),
      {
        amount: data.amount,
        currency: data.currency,
        method: data.method,
      }
    );
    return response.data;
  }

  /**
   * Initiate custody withdrawal
   */
  async initiateCustodyWithdrawal(data: {
    accountId: string;
    amount: number;
    currency: string;
    method: string;
    bankDetails: {
      bankName: string;
      accountNumber: string;
      routingNumber: string;
      accountType: string;
    };
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.custody.withdraw.replace(':accountId', data.accountId),
      {
        amount: data.amount,
        currency: data.currency,
        method: data.method,
        bankDetails: data.bankDetails,
      }
    );
    return response.data;
  }

  // ==================== Broker-Dealer Methods ====================

  /**
   * Submit accreditation verification
   */
  async submitAccreditationVerification(data: {
    investorId: string;
    method: string;
    documents?: any[];
  }): Promise<any> {
    const response = await this.client.post(
      TZERO_CONFIG.endpoints.identity.accreditation.replace(':investorId', data.investorId),
      {
        method: data.method,
        documents: data.documents,
      }
    );
    return response.data;
  }

  // ==================== Utility Methods ====================

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private formatError(error: AxiosError): Error {
    if (error.response?.data) {
      const data = error.response.data as any;
      return new Error(
        `tZERO API Error: ${data.message || data.error || JSON.stringify(data)}`
      );
    }
    return new Error(`tZERO API Error: ${error.message}`);
  }
}

export default TZeroClient;
