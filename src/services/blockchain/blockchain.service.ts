/**
 * Blockchain Service
 *
 * Handles all blockchain interactions for the Avrance Exchange platform:
 * - Security Token operations (mint, burn, transfer, freeze)
 * - Identity Registry management
 * - Compliance checks
 * - Dividend distribution
 */

import { ethers, Contract, Wallet, JsonRpcProvider, formatUnits, parseUnits } from 'ethers';
import { prisma } from '../../lib/prisma.js';
import BLOCKCHAIN_CONFIG, { CONTRACT_ABIS, COUNTRY_CODES, DividendType } from './blockchain.config.js';

interface NetworkConfig {
  name: string;
  chainId: number;
  rpcUrl: string;
  explorerUrl: string;
}

export class BlockchainService {
  private provider: JsonRpcProvider;
  private wallet: Wallet;
  private networkConfig: NetworkConfig;

  // Contract instances
  private securityToken: Contract | null = null;
  private identityRegistry: Contract | null = null;
  private modularCompliance: Contract | null = null;
  private dividendDistributor: Contract | null = null;

  constructor() {
    const network = BLOCKCHAIN_CONFIG.defaultNetwork;
    this.networkConfig = BLOCKCHAIN_CONFIG.networks[network] as NetworkConfig;

    // Initialize provider
    this.provider = new JsonRpcProvider(this.networkConfig.rpcUrl);

    // Initialize wallet from private key
    const privateKey = process.env.BLOCKCHAIN_PRIVATE_KEY;
    if (!privateKey) {
      console.warn('BLOCKCHAIN_PRIVATE_KEY not set - blockchain operations will fail');
      const randomWallet = Wallet.createRandom();
      this.wallet = new Wallet(randomWallet.privateKey, this.provider);
    } else {
      this.wallet = new Wallet(privateKey, this.provider);
    }

    // Initialize contracts if addresses are configured
    this.initializeContracts();
  }

  private initializeContracts(): void {
    const { contracts } = BLOCKCHAIN_CONFIG;

    if (contracts.securityToken) {
      this.securityToken = new Contract(
        contracts.securityToken,
        CONTRACT_ABIS.securityToken,
        this.wallet
      );
    }

    if (contracts.identityRegistry) {
      this.identityRegistry = new Contract(
        contracts.identityRegistry,
        CONTRACT_ABIS.identityRegistry,
        this.wallet
      );
    }

    if (contracts.modularCompliance) {
      this.modularCompliance = new Contract(
        contracts.modularCompliance,
        CONTRACT_ABIS.modularCompliance,
        this.wallet
      );
    }

    if (contracts.dividendDistributor) {
      this.dividendDistributor = new Contract(
        contracts.dividendDistributor,
        CONTRACT_ABIS.dividendDistributor,
        this.wallet
      );
    }
  }

  // ==================== Helper Methods ====================

  private formatTokenAmount(amount: number | string): bigint {
    return parseUnits(amount.toString(), BLOCKCHAIN_CONFIG.tokenDecimals);
  }

  private parseTokenAmount(amount: bigint): string {
    return formatUnits(amount, BLOCKCHAIN_CONFIG.tokenDecimals);
  }

  private async waitForTransaction(tx: ethers.TransactionResponse): Promise<ethers.TransactionReceipt | null> {
    return tx.wait(BLOCKCHAIN_CONFIG.transactions.confirmations);
  }

  private getExplorerUrl(txHash: string): string {
    return `${this.networkConfig.explorerUrl}/tx/${txHash}`;
  }

  // ==================== Security Token Operations ====================

  /**
   * Get token info
   */
  async getTokenInfo(): Promise<{
    name: string;
    symbol: string;
    decimals: number;
    totalSupply: string;
    paused: boolean;
  }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const [name, symbol, decimals, totalSupply, paused] = await Promise.all([
      this.securityToken.name(),
      this.securityToken.symbol(),
      this.securityToken.decimals(),
      this.securityToken.totalSupply(),
      this.securityToken.paused(),
    ]);

    return {
      name,
      symbol,
      decimals: Number(decimals),
      totalSupply: this.parseTokenAmount(totalSupply),
      paused,
    };
  }

  /**
   * Get token balance for an address
   */
  async getBalance(address: string): Promise<{
    total: string;
    frozen: string;
    available: string;
  }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const [total, frozen, available] = await Promise.all([
      this.securityToken.balanceOf(address),
      this.securityToken.getFrozenTokens(address),
      this.securityToken.availableBalance(address),
    ]);

    return {
      total: this.parseTokenAmount(total),
      frozen: this.parseTokenAmount(frozen),
      available: this.parseTokenAmount(available),
    };
  }

  /**
   * Mint tokens to an address
   */
  async mintTokens(
    toAddress: string,
    amount: number,
    userId?: string
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const amountWei = this.formatTokenAmount(amount);
    const tx = await this.securityToken.mint(toAddress, amountWei);
    const receipt = await this.waitForTransaction(tx);

    // Log the transaction
    if (userId) {
      await this.logBlockchainTransaction({
        userId,
        type: 'MINT',
        txHash: tx.hash,
        amount: amount.toString(),
        toAddress,
        status: receipt?.status === 1 ? 'CONFIRMED' : 'FAILED',
      });
    }

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Batch mint tokens to multiple addresses
   */
  async batchMintTokens(
    recipients: { address: string; amount: number }[]
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const addresses = recipients.map(r => r.address);
    const amounts = recipients.map(r => this.formatTokenAmount(r.amount));

    const tx = await this.securityToken.batchMint(addresses, amounts);
    await this.waitForTransaction(tx);

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Burn tokens from an address
   */
  async burnTokens(
    fromAddress: string,
    amount: number,
    userId?: string
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const amountWei = this.formatTokenAmount(amount);
    const tx = await this.securityToken.burn(fromAddress, amountWei);
    const receipt = await this.waitForTransaction(tx);

    if (userId) {
      await this.logBlockchainTransaction({
        userId,
        type: 'BURN',
        txHash: tx.hash,
        amount: amount.toString(),
        fromAddress,
        status: receipt?.status === 1 ? 'CONFIRMED' : 'FAILED',
      });
    }

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Transfer tokens (standard transfer)
   */
  async transferTokens(
    toAddress: string,
    amount: number,
    userId?: string
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const amountWei = this.formatTokenAmount(amount);
    const tx = await this.securityToken.transfer(toAddress, amountWei);
    const receipt = await this.waitForTransaction(tx);

    if (userId) {
      await this.logBlockchainTransaction({
        userId,
        type: 'TRANSFER',
        txHash: tx.hash,
        amount: amount.toString(),
        toAddress,
        fromAddress: this.wallet.address,
        status: receipt?.status === 1 ? 'CONFIRMED' : 'FAILED',
      });
    }

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Forced transfer (for compliance/regulatory purposes)
   */
  async forcedTransfer(
    fromAddress: string,
    toAddress: string,
    amount: number,
    reason: string
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const amountWei = this.formatTokenAmount(amount);
    const tx = await this.securityToken.forcedTransfer(fromAddress, toAddress, amountWei);
    await this.waitForTransaction(tx);

    // Log compliance event
    await prisma.complianceEvent.create({
      data: {
        type: 'TRANSFER_RESTRICTION',
        eventType: 'FORCED_TRANSFER',
        status: 'PASSED',
        details: { fromAddress, toAddress, amount, reason, txHash: tx.hash },
        source: 'BLOCKCHAIN',
      },
    });

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  // ==================== Freeze Operations ====================

  /**
   * Freeze/unfreeze an address
   */
  async setAddressFrozen(
    address: string,
    freeze: boolean,
    reason: string
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const tx = await this.securityToken.setAddressFrozen(address, freeze);
    await this.waitForTransaction(tx);

    // Log compliance event
    await prisma.complianceEvent.create({
      data: {
        type: 'TRANSFER_RESTRICTION',
        eventType: freeze ? 'ADDRESS_FROZEN' : 'ADDRESS_UNFROZEN',
        status: 'PASSED',
        details: { address, freeze, reason, txHash: tx.hash },
        source: 'BLOCKCHAIN',
      },
    });

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Freeze partial tokens
   */
  async freezePartialTokens(
    address: string,
    amount: number,
    reason: string
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const amountWei = this.formatTokenAmount(amount);
    const tx = await this.securityToken.freezePartialTokens(address, amountWei);
    await this.waitForTransaction(tx);

    await prisma.complianceEvent.create({
      data: {
        type: 'TRANSFER_RESTRICTION',
        eventType: 'TOKENS_FROZEN',
        status: 'PASSED',
        details: { address, amount, reason, txHash: tx.hash },
        source: 'BLOCKCHAIN',
      },
    });

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Unfreeze partial tokens
   */
  async unfreezePartialTokens(
    address: string,
    amount: number,
    reason: string
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const amountWei = this.formatTokenAmount(amount);
    const tx = await this.securityToken.unfreezePartialTokens(address, amountWei);
    await this.waitForTransaction(tx);

    await prisma.complianceEvent.create({
      data: {
        type: 'TRANSFER_RESTRICTION',
        eventType: 'TOKENS_UNFROZEN',
        status: 'PASSED',
        details: { address, amount, reason, txHash: tx.hash },
        source: 'BLOCKCHAIN',
      },
    });

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Check if address is frozen
   */
  async isAddressFrozen(address: string): Promise<boolean> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');
    return this.securityToken.isFrozen(address);
  }

  // ==================== Identity Registry Operations ====================

  /**
   * Register investor identity on-chain
   */
  async registerIdentity(
    walletAddress: string,
    identityAddress: string,
    countryCode: string
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.identityRegistry) throw new Error('Identity registry contract not initialized');

    const country = COUNTRY_CODES[countryCode] || 0;
    const tx = await this.identityRegistry.registerIdentity(walletAddress, identityAddress, country);
    await this.waitForTransaction(tx);

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Batch register identities
   */
  async batchRegisterIdentities(
    investors: { wallet: string; identity: string; country: string }[]
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.identityRegistry) throw new Error('Identity registry contract not initialized');

    const wallets = investors.map(i => i.wallet);
    const identities = investors.map(i => i.identity);
    const countries = investors.map(i => COUNTRY_CODES[i.country] || 0);

    const tx = await this.identityRegistry.batchRegisterIdentity(wallets, identities, countries);
    await this.waitForTransaction(tx);

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Check if address is verified
   */
  async isAddressVerified(address: string): Promise<boolean> {
    if (!this.identityRegistry) throw new Error('Identity registry contract not initialized');
    return this.identityRegistry.isVerified(address);
  }

  /**
   * Get investor count
   */
  async getInvestorCount(): Promise<number> {
    if (!this.identityRegistry) throw new Error('Identity registry contract not initialized');
    const count = await this.identityRegistry.investorCount();
    return Number(count);
  }

  // ==================== Compliance Operations ====================

  /**
   * Check if transfer is compliant
   */
  async canTransfer(from: string, to: string, amount: number): Promise<boolean> {
    if (!this.modularCompliance) throw new Error('Compliance contract not initialized');
    const amountWei = this.formatTokenAmount(amount);
    return this.modularCompliance.canTransfer(from, to, amountWei);
  }

  /**
   * Add restricted country
   */
  async addRestrictedCountry(countryCode: string): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.modularCompliance) throw new Error('Compliance contract not initialized');

    const country = COUNTRY_CODES[countryCode];
    if (!country) throw new Error(`Invalid country code: ${countryCode}`);

    const tx = await this.modularCompliance.addRestrictedCountry(country);
    await this.waitForTransaction(tx);

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Set investment limits
   */
  async setInvestmentLimits(
    minInvestment: number,
    maxInvestment: number
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.modularCompliance) throw new Error('Compliance contract not initialized');

    const minWei = this.formatTokenAmount(minInvestment);
    const maxWei = this.formatTokenAmount(maxInvestment);

    const tx = await this.modularCompliance.setInvestmentLimits(minWei, maxWei);
    await this.waitForTransaction(tx);

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Set lockup period for investor
   */
  async setLockupPeriod(
    investorAddress: string,
    endTimestamp: number
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.modularCompliance) throw new Error('Compliance contract not initialized');

    const tx = await this.modularCompliance.setLockupEndTime(investorAddress, endTimestamp);
    await this.waitForTransaction(tx);

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Get compliance stats
   */
  async getComplianceStats(): Promise<{
    maxInvestors: number;
    currentInvestors: number;
    minInvestment: string;
    maxInvestment: string;
  }> {
    if (!this.modularCompliance) throw new Error('Compliance contract not initialized');

    const [maxInvestors, currentInvestors, minInvestment, maxInvestment] = await Promise.all([
      this.modularCompliance.maxInvestors(),
      this.modularCompliance.currentInvestors(),
      this.modularCompliance.minInvestment(),
      this.modularCompliance.maxInvestment(),
    ]);

    return {
      maxInvestors: Number(maxInvestors),
      currentInvestors: Number(currentInvestors),
      minInvestment: this.parseTokenAmount(minInvestment),
      maxInvestment: this.parseTokenAmount(maxInvestment),
    };
  }

  // ==================== Dividend Operations ====================

  /**
   * Create dividend snapshot
   */
  async createDividendSnapshot(): Promise<{ snapshotId: number; txHash: string }> {
    if (!this.dividendDistributor) throw new Error('Dividend distributor contract not initialized');

    const tx = await this.dividendDistributor.createSnapshot();
    await this.waitForTransaction(tx);

    // Parse the SnapshotCreated event to get snapshotId
    const snapshotId = await this.dividendDistributor.currentSnapshotId();

    return {
      snapshotId: Number(snapshotId),
      txHash: tx.hash,
    };
  }

  /**
   * Record balances for dividend snapshot
   */
  async recordBalancesForSnapshot(
    investors: string[],
    snapshotId: number
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.dividendDistributor) throw new Error('Dividend distributor contract not initialized');

    const tx = await this.dividendDistributor.batchRecordBalances(investors, snapshotId);
    await this.waitForTransaction(tx);

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Declare ETH dividend
   */
  async declareDividendETH(
    snapshotId: number,
    amountETH: string,
    dividendType: DividendType,
    description: string
  ): Promise<{ dividendId: number; txHash: string }> {
    if (!this.dividendDistributor) throw new Error('Dividend distributor contract not initialized');

    const tx = await this.dividendDistributor.declareDividendETH(
      snapshotId,
      dividendType,
      description,
      { value: parseUnits(amountETH, 18) }
    );
    await this.waitForTransaction(tx);

    const dividendCount = await this.dividendDistributor.dividendCount();

    return {
      dividendId: Number(dividendCount),
      txHash: tx.hash,
    };
  }

  /**
   * Declare token dividend (USDC/USDT)
   */
  async declareDividendToken(
    amount: string,
    paymentTokenAddress: string,
    snapshotId: number,
    dividendType: DividendType,
    description: string
  ): Promise<{ dividendId: number; txHash: string }> {
    if (!this.dividendDistributor) throw new Error('Dividend distributor contract not initialized');

    const amountWei = parseUnits(amount, 6); // USDC/USDT has 6 decimals
    const tx = await this.dividendDistributor.declareDividendToken(
      amountWei,
      paymentTokenAddress,
      snapshotId,
      dividendType,
      description
    );
    await this.waitForTransaction(tx);

    const dividendCount = await this.dividendDistributor.dividendCount();

    return {
      dividendId: Number(dividendCount),
      txHash: tx.hash,
    };
  }

  /**
   * Get claimable dividends for an investor
   */
  async getClaimableDividends(investorAddress: string): Promise<{
    dividendIds: number[];
    amounts: string[];
  }> {
    if (!this.dividendDistributor) throw new Error('Dividend distributor contract not initialized');

    const [dividendIds, amounts] = await this.dividendDistributor.getAllClaimable(investorAddress);

    return {
      dividendIds: dividendIds.map((id: bigint) => Number(id)),
      amounts: amounts.map((amt: bigint) => formatUnits(amt, 6)), // Assuming USDC
    };
  }

  /**
   * Get dividend info
   */
  async getDividendInfo(dividendId: number): Promise<{
    id: number;
    totalAmount: string;
    snapshotId: number;
    timestamp: number;
    paymentToken: string;
    claimedAmount: string;
    totalEligibleSupply: string;
    description: string;
    dividendType: DividendType;
    isActive: boolean;
  }> {
    if (!this.dividendDistributor) throw new Error('Dividend distributor contract not initialized');

    const dividend = await this.dividendDistributor.dividends(dividendId);

    return {
      id: Number(dividend[0]),
      totalAmount: formatUnits(dividend[1], 6),
      snapshotId: Number(dividend[2]),
      timestamp: Number(dividend[3]),
      paymentToken: dividend[4],
      claimedAmount: formatUnits(dividend[5], 6),
      totalEligibleSupply: this.parseTokenAmount(dividend[6]),
      description: dividend[7],
      dividendType: Number(dividend[8]) as DividendType,
      isActive: dividend[9],
    };
  }

  // ==================== Pause Operations ====================

  /**
   * Pause token transfers
   */
  async pauseToken(): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const tx = await this.securityToken.pause();
    await this.waitForTransaction(tx);

    await prisma.complianceEvent.create({
      data: {
        type: 'TRANSFER_RESTRICTION',
        eventType: 'TOKEN_PAUSED',
        status: 'PASSED',
        details: { txHash: tx.hash },
        source: 'BLOCKCHAIN',
      },
    });

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  /**
   * Unpause token transfers
   */
  async unpauseToken(): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const tx = await this.securityToken.unpause();
    await this.waitForTransaction(tx);

    await prisma.complianceEvent.create({
      data: {
        type: 'TRANSFER_RESTRICTION',
        eventType: 'TOKEN_UNPAUSED',
        status: 'PASSED',
        details: { txHash: tx.hash },
        source: 'BLOCKCHAIN',
      },
    });

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  // ==================== Recovery ====================

  /**
   * Recover tokens from lost wallet
   */
  async recoverWallet(
    lostWallet: string,
    newWallet: string,
    identityAddress: string,
    reason: string
  ): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.securityToken) throw new Error('Security token contract not initialized');

    const tx = await this.securityToken.recoveryAddress(lostWallet, newWallet, identityAddress);
    await this.waitForTransaction(tx);

    await prisma.complianceEvent.create({
      data: {
        type: 'TRANSFER_RESTRICTION',
        eventType: 'WALLET_RECOVERED',
        status: 'PASSED',
        details: { lostWallet, newWallet, identityAddress, reason, txHash: tx.hash },
        source: 'BLOCKCHAIN',
      },
    });

    return {
      txHash: tx.hash,
      explorerUrl: this.getExplorerUrl(tx.hash),
    };
  }

  // ==================== Logging ====================

  private async logBlockchainTransaction(data: {
    userId: string;
    type: string;
    txHash: string;
    amount: string;
    toAddress?: string;
    fromAddress?: string;
    status: string;
  }): Promise<void> {
    // Look up the user's wallet
    const wallet = await prisma.wallet.findUnique({
      where: { userId: data.userId },
    });

    if (!wallet) {
      console.warn(`No wallet found for user ${data.userId} - skipping transaction log`);
      return;
    }

    await prisma.walletTransaction.create({
      data: {
        walletId: wallet.id,
        userId: data.userId,
        type: data.type as any,
        amount: parseFloat(data.amount),
        fee: 0,
        netAmount: parseFloat(data.amount),
        balanceAfter: 0, // Blockchain transactions don't affect wallet balance directly
        currency: 'TOKEN',
        status: data.status as any,
        externalReference: data.txHash,
        metadata: {
          toAddress: data.toAddress,
          fromAddress: data.fromAddress,
          explorerUrl: this.getExplorerUrl(data.txHash),
        },
      },
    });
  }

  // ==================== Utility ====================

  /**
   * Get network info
   */
  async getNetworkInfo(): Promise<{
    name: string;
    chainId: number;
    blockNumber: number;
    walletAddress: string;
    walletBalance: string;
  }> {
    const network = await this.provider.getNetwork();
    const blockNumber = await this.provider.getBlockNumber();
    const balance = await this.provider.getBalance(this.wallet.address);

    return {
      name: this.networkConfig.name,
      chainId: Number(network.chainId),
      blockNumber,
      walletAddress: this.wallet.address,
      walletBalance: formatUnits(balance, 18),
    };
  }

  /**
   * Verify contract addresses are set
   */
  isConfigured(): boolean {
    return !!(
      this.securityToken &&
      this.identityRegistry &&
      this.modularCompliance &&
      this.dividendDistributor
    );
  }
}

// Export singleton instance
export const blockchainService = new BlockchainService();
export default blockchainService;
