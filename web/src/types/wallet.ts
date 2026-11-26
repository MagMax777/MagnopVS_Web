/** Integer-denominated assets in the Wallet Core ledger. No exchange ratios are implied. */
export type WalletAsset = 'MP' | 'µP' | 'MC' | 'µC';
export type WalletEnvironment = 'sandbox' | 'production';
export type WalletOperation = 'CREDIT' | 'DEBIT' | 'REWARD' | 'CONVERSION';
export type WalletInteger = string;

export interface WalletCoreBalances {
  environment: WalletEnvironment;
  balances: Record<WalletAsset, WalletInteger>;
  updatedAt: string | null;
}

export interface WalletOperationRequest {
  operation: Exclude<WalletOperation, 'CONVERSION'>;
  currency: WalletAsset;
  amount: WalletInteger;
  source: string;
  sourceReference?: string;
  description?: string;
  idempotencyKey: string;
}

export interface WalletConversionRequest {
  direction: 'MP_TO_MC';
  amount: WalletInteger;
  idempotencyKey: string;
}
