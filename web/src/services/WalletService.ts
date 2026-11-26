import { auth } from '../firebase';
import type { WalletAsset, WalletCoreBalances, WalletInteger } from '../types/wallet';
import type { WalletCurrency, WalletTransaction, WalletTransactionType } from '../types';

export interface WalletBalances {
  playerId: string;
  magnoPoints: number;
  microCoins: number;
  magnoCoins: number;
  microPoints: number;
  totalEarnedMp: number;
  totalSpentMp: number;
  totalConvertedMp: number;
  totalEarnedMicroCoins: number;
  totalSpentMicroCoins: number;
  updatedAt?: string;
}

export interface WalletCoreTransaction {
  id: string;
  account_id: string;
  currency: WalletAsset;
  operation: 'CREDIT' | 'DEBIT' | 'REWARD' | 'CONVERSION';
  amount: WalletInteger;
  balance_before: WalletInteger;
  balance_after: WalletInteger;
  source: string;
  source_reference: string | null;
  idempotency_key: string;
  description: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface TransactionFilterOptions {
  currency?: WalletCurrency | WalletAsset | 'ALL';
  type?: WalletTransactionType | 'ALL';
  limit?: number;
  page?: number;
  startDate?: string;
  endDate?: string;
}

export interface ConversionValidationResult { valid: boolean; error?: string; microCoinsToAdd?: number; }
export interface ConversionResult { success: boolean; error?: string; mpDeducted?: number; microCoinsAdded?: number; newMagnoPoints?: number; newMicroCoins?: number; transactions?: WalletTransaction[]; alreadyProcessed?: boolean; }
export interface SpendResult { success: boolean; error?: string; currency?: WalletAsset; amountSpent?: number; newBalance?: number; wallet?: WalletBalances; transaction?: WalletTransaction; alreadyProcessed?: boolean; }
export interface RewardResult { success: boolean; error?: string; currency?: WalletAsset; amountRewarded?: number; newBalance?: number; wallet?: WalletBalances; transaction?: WalletTransaction; alreadyProcessed?: boolean; }

const apiBase = (import.meta.env.VITE_WALLET_API_URL || '').replace(/\/$/, '');
const currencyMap: Record<string, WalletAsset> = { MP: 'MP', µP: 'µP', MC: 'MC', µC: 'µC', MICROCOIN: 'µC' };
const toAsset = (currency: WalletCurrency | WalletAsset): WalletAsset => {
  const asset = currencyMap[currency];
  if (!asset) throw new Error('invalid_currency');
  return asset;
};

const MAX_SQL_INTEGER = 99999999999999999999999999999999999999n;
const MAX_SAFE_INTEGER = BigInt(Number.MAX_SAFE_INTEGER);

/** Wallet amounts cross JSON as canonical integer strings. */
export function toWalletInteger(value: string | bigint | number): WalletInteger {
  let text: string;
  if (typeof value === 'bigint') text = value.toString();
  else if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value <= 0) throw new Error('amount_must_be_a_positive_safe_integer_or_decimal_string');
    text = String(value);
  } else text = value;
  if (!/^[1-9][0-9]{0,37}$/.test(text)) throw new Error('amount_must_be_a_positive_integer_decimal_string');
  if (BigInt(text) > MAX_SQL_INTEGER) throw new Error('amount_exceeds_sql_numeric_38_0');
  return text;
}

function exactBalance(value: unknown): WalletInteger {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,37})$/.test(value) || BigInt(value) > MAX_SQL_INTEGER) {
    throw new Error('wallet_server_returned_invalid_integer_balance');
  }
  return value;
}

/** Legacy UI fields are numbers; only convert values that remain exactly representable. */
function safeUiNumber(value: unknown): number {
  const text = exactBalance(typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value);
  if (BigInt(text) > MAX_SAFE_INTEGER) throw new Error('wallet_amount_exceeds_ui_safe_integer');
  return Number(text);
}

function safeUiNumberIfRepresentable(value: unknown): number | undefined {
  const text = exactBalance(value);
  return BigInt(text) <= MAX_SAFE_INTEGER ? Number(text) : undefined;
}

async function walletRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new Error('Inicia sesión con Firebase para consultar tu wallet.');
  const token = await user.getIdToken();
  const response = await fetch(`${apiBase}/api/wallet${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.ok !== true) throw new Error(payload.error || `wallet_http_${response.status}`);
  return payload as T;
}

function asWalletBalances(playerId: string, core: WalletCoreBalances): WalletBalances {
  return {
    playerId,
    magnoPoints: safeUiNumber(core.balances.MP),
    microPoints: safeUiNumber(core.balances['µP']),
    magnoCoins: safeUiNumber(core.balances.MC),
    microCoins: safeUiNumber(core.balances['µC']),
    totalEarnedMp: 0,
    totalSpentMp: 0,
    totalConvertedMp: 0,
    totalEarnedMicroCoins: 0,
    totalSpentMicroCoins: 0,
    updatedAt: core.updatedAt || undefined,
  };
}

function mapTransaction(row: WalletCoreTransaction): WalletTransaction {
  const operation = String(row.operation || '').toUpperCase();
  const transactionType: WalletTransactionType = operation === 'REWARD'
    ? 'REWARD'
    : operation === 'CONVERSION'
      ? 'CONVERSION'
      : operation === 'DEBIT'
        ? 'DEBIT'
        : operation === 'CREDIT'
          ? 'CREDIT'
          : 'ADJUSTMENT';
  return {
    id: String(row.id),
    walletId: String(row.account_id),
    transactionType,
    currency: row.currency as WalletAsset,
    amount: safeUiNumber(row.amount),
    balanceBefore: safeUiNumber(row.balance_before),
    balanceAfter: safeUiNumber(row.balance_after),
    source: String(row.source || ''),
    sourceReference: row.source_reference || undefined,
    idempotencyKey: row.idempotency_key || undefined,
    description: String(row.description || ''),
    metadata: row.metadata || {},
    status: 'COMPLETED',
    createdAt: String(row.created_at),
  };
}

export class WalletService {
  /** Compatibility only: currency conversion stays unavailable until its rate and fee are explicitly approved. */
  public static validateConversion(_amount: number): ConversionValidationResult {
    return { valid: false, error: 'La conversión está deshabilitada hasta aprobar y configurar explícitamente la tasa y la comisión.' };
  }

  /** playerId is retained for UI compatibility but is never sent as an authorization input. */
  public static async getCoreBalances(): Promise<WalletCoreBalances> {
    const payload = await walletRequest<{ environment: 'sandbox' | 'production'; balances: Record<WalletAsset, string>; updatedAt: string | null }>('/balances');
    const core: WalletCoreBalances = { environment: payload.environment, balances: {
      MP: exactBalance(payload.balances?.MP), 'µP': exactBalance(payload.balances?.['µP']),
      MC: exactBalance(payload.balances?.MC), 'µC': exactBalance(payload.balances?.['µC']),
    }, updatedAt: payload.updatedAt };
    return core;
  }

  public static async getBalances(_playerId: string): Promise<WalletBalances> {
    const core = await this.getCoreBalances();
    return asWalletBalances(auth.currentUser?.uid || '', core);
  }

  public static async getCoreTransactionHistory(_playerId: string, options: TransactionFilterOptions = {}): Promise<WalletCoreTransaction[]> {
    const page = Math.max(0, options.page || 0);
    const limit = Math.min(100, Math.max(1, options.limit || 25));
    const params = new URLSearchParams({ limit: String(limit), offset: String(page * limit) });
    const payload = await walletRequest<{ transactions: WalletCoreTransaction[] }>(`/transactions?${params.toString()}`);
    return (payload.transactions || []).filter((tx) =>
      (!options.currency || options.currency === 'ALL' || tx.currency === toAsset(options.currency)) &&
      (!options.startDate || tx.created_at >= options.startDate) &&
      (!options.endDate || tx.created_at <= options.endDate)
    );
  }

  public static async getTransactionHistory(_playerId: string, options: TransactionFilterOptions = {}): Promise<WalletTransaction[]> {
    return (await this.getCoreTransactionHistory(_playerId, options)).map(mapTransaction).filter((tx) =>
      (!options.currency || options.currency === 'ALL' || tx.currency === toAsset(options.currency)) &&
      (!options.type || options.type === 'ALL' || tx.transactionType === options.type) &&
      (!options.startDate || tx.createdAt >= options.startDate) &&
      (!options.endDate || tx.createdAt <= options.endDate)
    );
  }

  /** Legacy MP→µC conversion has no approved economic rule, so it is disabled. */
  public static async convertMpToMicroCoins(_playerId: string, _amount: number, _idempotencyKey: string): Promise<ConversionResult> {
    return { success: false, error: 'La conversión MP→µC está deshabilitada; no existe una regla aprobada para esta ruta.' };
  }

  public static async convertMpToMc(amount: number, idempotencyKey: string) {
    void amount; void idempotencyKey;
    throw new Error('conversion_disabled_pending_approved_rate_fee_basis_and_rounding_policy');
  }

  public static async spendCurrency(_playerId: string, currency: WalletCurrency | WalletAsset, amount: string | bigint | number, source: string, description: string, options: { sourceReference?: string; idempotencyKey: string }): Promise<SpendResult> {
    try {
      const idempotencyKey = options.idempotencyKey;
      if (!/^[A-Za-z0-9:_-]{8,180}$/.test(idempotencyKey)) throw new Error('invalid_idempotency_key');
      const amountText = toWalletInteger(amount);
      const payload = await walletRequest<{ result: any }>('/operations', { method: 'POST', body: JSON.stringify({ operation: 'DEBIT', currency: toAsset(currency), amount: amountText, source, description, sourceReference: options.sourceReference, idempotencyKey }) });
      return { success: true, currency: toAsset(currency), amountSpent: safeUiNumberIfRepresentable(amountText), newBalance: safeUiNumberIfRepresentable(payload.result.balance), alreadyProcessed: Boolean(payload.result.already_processed) };
    } catch (error) { return { success: false, error: error instanceof Error ? error.message : String(error) }; }
  }

  public static async rewardCurrency(_playerId: string, currency: WalletCurrency | WalletAsset, amount: number, source: string, description: string, options: { idempotencyKey?: string } = {}): Promise<RewardResult> {
    void currency; void amount; void source; void description; void options;
    return { success: false, error: 'wallet_rewards_disabled_until_a_verified_server_event_source_exists' };
  }

  /** Server-backed refresh polling; no Firestore snapshot or local balance fallback. */
  public static listenToWalletBalances(playerId: string, callback: (balances: WalletBalances) => void): () => void {
    let active = true;
    const refresh = () => { void this.getBalances(playerId).then((value) => { if (active) callback(value); }).catch(() => undefined); };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }
}



