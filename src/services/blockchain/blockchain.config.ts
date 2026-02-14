/**
 * Blockchain Configuration
 *
 * Configuration for connecting to EVM networks and smart contracts
 */

// Network type definition
interface NetworkConfig {
  name: string;
  chainId: number;
  rpcUrl: string;
  explorerUrl: string;
}

// Available networks
const networks = {
  mainnet: {
    name: 'Ethereum Mainnet',
    chainId: 1,
    rpcUrl: process.env.MAINNET_RPC_URL || 'https://eth-mainnet.g.alchemy.com/v2/your-api-key',
    explorerUrl: 'https://etherscan.io',
  },
  polygon: {
    name: 'Polygon Mainnet',
    chainId: 137,
    rpcUrl: process.env.POLYGON_RPC_URL || 'https://polygon-mainnet.g.alchemy.com/v2/your-api-key',
    explorerUrl: 'https://polygonscan.com',
  },
  sepolia: {
    name: 'Sepolia Testnet',
    chainId: 11155111,
    rpcUrl: process.env.SEPOLIA_RPC_URL || 'https://eth-sepolia.g.alchemy.com/v2/your-api-key',
    explorerUrl: 'https://sepolia.etherscan.io',
  },
  amoy: {
    name: 'Polygon Amoy Testnet',
    chainId: 80002,
    rpcUrl: process.env.AMOY_RPC_URL || 'https://polygon-amoy.g.alchemy.com/v2/your-api-key',
    explorerUrl: 'https://amoy.polygonscan.com',
  },
  localhost: {
    name: 'Localhost',
    chainId: 31337,
    rpcUrl: 'http://127.0.0.1:8545',
    explorerUrl: '',
  },
} as const satisfies Record<string, NetworkConfig>;

export type NetworkName = keyof typeof networks;

export const BLOCKCHAIN_CONFIG = {
  // Network configurations
  networks,

  // Default network
  defaultNetwork: (process.env.BLOCKCHAIN_NETWORK || 'sepolia') as NetworkName,

  // Contract addresses (loaded from deployment or env)
  contracts: {
    claimTopicsRegistry: process.env.CLAIM_TOPICS_REGISTRY_ADDRESS || '',
    trustedIssuersRegistry: process.env.TRUSTED_ISSUERS_REGISTRY_ADDRESS || '',
    identityRegistry: process.env.IDENTITY_REGISTRY_ADDRESS || '',
    modularCompliance: process.env.MODULAR_COMPLIANCE_ADDRESS || '',
    securityToken: process.env.SECURITY_TOKEN_ADDRESS || '',
    dividendDistributor: process.env.DIVIDEND_DISTRIBUTOR_ADDRESS || '',
  },

  // Gas settings
  gas: {
    maxFeePerGas: process.env.MAX_FEE_PER_GAS || '50', // in gwei
    maxPriorityFeePerGas: process.env.MAX_PRIORITY_FEE_PER_GAS || '2', // in gwei
    gasLimit: process.env.GAS_LIMIT || '500000',
  },

  // Transaction settings
  transactions: {
    confirmations: parseInt(process.env.TX_CONFIRMATIONS || '2'),
    timeout: parseInt(process.env.TX_TIMEOUT || '120000'), // 2 minutes
  },

  // Token decimals
  tokenDecimals: 8,
};

// Contract ABIs (simplified for common operations)
export const CONTRACT_ABIS = {
  securityToken: [
    // ERC20 standard
    'function name() view returns (string)',
    'function symbol() view returns (string)',
    'function decimals() view returns (uint8)',
    'function totalSupply() view returns (uint256)',
    'function balanceOf(address account) view returns (uint256)',
    'function transfer(address to, uint256 amount) returns (bool)',
    'function approve(address spender, uint256 amount) returns (bool)',
    'function allowance(address owner, address spender) view returns (uint256)',
    'function transferFrom(address from, address to, uint256 amount) returns (bool)',
    // Security token specific
    'function mint(address to, uint256 amount)',
    'function burn(address userAddress, uint256 amount)',
    'function batchMint(address[] toList, uint256[] amounts)',
    'function batchBurn(address[] userAddresses, uint256[] amounts)',
    'function forcedTransfer(address from, address to, uint256 amount) returns (bool)',
    'function batchTransfer(address[] toList, uint256[] amounts)',
    'function setAddressFrozen(address userAddress, bool freeze)',
    'function batchSetAddressFrozen(address[] userAddresses, bool[] freeze)',
    'function freezePartialTokens(address userAddress, uint256 amount)',
    'function unfreezePartialTokens(address userAddress, uint256 amount)',
    'function isFrozen(address userAddress) view returns (bool)',
    'function getFrozenTokens(address userAddress) view returns (uint256)',
    'function availableBalance(address account) view returns (uint256)',
    'function pause()',
    'function unpause()',
    'function paused() view returns (bool)',
    'function recoveryAddress(address lostWallet, address newWallet, address investorIdentity)',
    'function identityRegistry() view returns (address)',
    'function compliance() view returns (address)',
    'function version() view returns (string)',
    // Events
    'event Transfer(address indexed from, address indexed to, uint256 value)',
    'event AddressFrozen(address indexed userAddress, bool indexed isFrozen, address indexed owner)',
    'event TokensFrozen(address indexed userAddress, uint256 amount)',
    'event TokensUnfrozen(address indexed userAddress, uint256 amount)',
    'event Paused(address account)',
    'event Unpaused(address account)',
  ],

  identityRegistry: [
    'function registerIdentity(address userAddress, address identity, uint16 country)',
    'function batchRegisterIdentity(address[] userAddresses, address[] identities, uint16[] countries)',
    'function deleteIdentity(address userAddress)',
    'function updateCountry(address userAddress, uint16 country)',
    'function updateIdentity(address userAddress, address identity)',
    'function contains(address userAddress) view returns (bool)',
    'function isVerified(address userAddress) view returns (bool)',
    'function identity(address userAddress) view returns (address)',
    'function investorCountry(address userAddress) view returns (uint16)',
    'function investorCount() view returns (uint256)',
    'function investorAtIndex(uint256 index) view returns (address)',
    // Events
    'event IdentityRegistered(address indexed investorAddress, address indexed identity)',
    'event IdentityRemoved(address indexed investorAddress, address indexed identity)',
    'event IdentityUpdated(address indexed oldIdentity, address indexed newIdentity)',
    'event CountryUpdated(address indexed investorAddress, uint16 indexed country)',
  ],

  modularCompliance: [
    'function canTransfer(address from, address to, uint256 amount) view returns (bool)',
    'function transferred(address from, address to, uint256 amount)',
    'function created(address to, uint256 amount)',
    'function destroyed(address from, uint256 amount)',
    'function bindToken(address token)',
    'function unbindToken(address token)',
    'function isTokenBound(address token) view returns (bool)',
    'function addModule(address module)',
    'function removeModule(address module)',
    'function getModules() view returns (address[])',
    'function addRestrictedCountry(uint16 country)',
    'function removeRestrictedCountry(uint16 country)',
    'function isCountryRestricted(uint16 country) view returns (bool)',
    'function setMaxInvestors(uint256 maxInvestors)',
    'function setInvestmentLimits(uint256 minInvestment, uint256 maxInvestment)',
    'function setLockupEndTime(address investor, uint256 endTime)',
    'function getLockupEndTime(address investor) view returns (uint256)',
    'function maxInvestors() view returns (uint256)',
    'function currentInvestors() view returns (uint256)',
    'function minInvestment() view returns (uint256)',
    'function maxInvestment() view returns (uint256)',
    'function getInvestorBalance(address investor) view returns (uint256)',
    // Events
    'event TokenBound(address indexed token)',
    'event TokenUnbound(address indexed token)',
    'event ComplianceModuleAdded(address indexed module)',
    'event ComplianceModuleRemoved(address indexed module)',
  ],

  dividendDistributor: [
    'function createSnapshot() returns (uint256)',
    'function recordBalance(address investor, uint256 snapshotId)',
    'function batchRecordBalances(address[] investors, uint256 snapshotId)',
    'function declareDividendETH(uint256 snapshotId, uint8 dividendType, string description) payable',
    'function declareDividendToken(uint256 amount, address paymentToken, uint256 snapshotId, uint8 dividendType, string description)',
    'function claimDividend(uint256 dividendId)',
    'function claimAllDividends()',
    'function getClaimableAmount(uint256 dividendId, address investor) view returns (uint256)',
    'function getAllClaimable(address investor) view returns (uint256[] dividendIds, uint256[] amounts)',
    'function setPaymentToken(address token, bool isSupported)',
    'function supportedPaymentTokens(address token) view returns (bool)',
    'function dividendCount() view returns (uint256)',
    'function dividends(uint256 id) view returns (uint256, uint256, uint256, uint256, address, uint256, uint256, string, uint8, bool)',
    'function hasClaimed(uint256 dividendId, address investor) view returns (bool)',
    'function totalClaimedByUser(address investor) view returns (uint256)',
    'function currentSnapshotId() view returns (uint256)',
    'function balanceAtSnapshot(uint256 snapshotId, address investor) view returns (uint256)',
    'function totalSupplyAtSnapshot(uint256 snapshotId) view returns (uint256)',
    // Events
    'event DividendDeclared(uint256 indexed dividendId, uint256 totalAmount, address paymentToken, uint8 dividendType, string description)',
    'event DividendClaimed(uint256 indexed dividendId, address indexed investor, uint256 amount)',
    'event SnapshotCreated(uint256 indexed snapshotId, uint256 totalSupply)',
  ],
};

// Country codes (ISO 3166-1 numeric)
export const COUNTRY_CODES: { [key: string]: number } = {
  US: 840,
  CA: 124,
  GB: 826,
  DE: 276,
  FR: 250,
  JP: 392,
  AU: 36,
  SG: 702,
  HK: 344,
  CH: 756,
  // Add more as needed
};

// Dividend types matching the smart contract enum
export enum DividendType {
  CURRENT_INCOME = 0,
  ACCRUED_RETURN = 1,
  OPERATING_INCOME = 2,
  APPRECIATION = 3,
  CAPITAL_RETURN = 4,
}

export default BLOCKCHAIN_CONFIG;
