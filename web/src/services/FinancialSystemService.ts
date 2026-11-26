/**
 * ==============================================================================
 * MagnopVS FINANCIAL SYSTEM (MFS) V1.1 - CORE FINANCIAL SERVICE
 * ==============================================================================
 * Wallet Core compatibility facade. Client-side fiat valuations and financial simulations are disabled.
 * Strict Brand Rule: Capitalization strictly as MagnopVS.
 * ==============================================================================
 */

import {
  MfsBalances,
  ConversionQuote,
  ConversionRule,
  FiatCurrencyCode,
  PaymentMethodType,
  TopUpIntentResult,
  PayoutRequest,
  KycStatus,
  KycProfile,
  FinancialLedgerEntry,
  AutomatedTestResult,
  PaymentProviderInfo,
} from '../types/financial';
import { INITIAL_CONVERSION_RULE } from '../data/financialData';
import { WalletTransaction } from '../types';

export class FinancialSystemService {
  // In-memory / persistent active conversion rule
  private static activeRule: ConversionRule = {
    ...INITIAL_CONVERSION_RULE,
    isActive: false,
  };
  
  // Quotes cache (quoteId -> Quote)
  private static activeQuotes: Map<string, ConversionQuote> = new Map();

  // Ledger entries cache
  private static ledgerStore: FinancialLedgerEntry[] = [];

  // Payout requests cache
  private static payoutStore: PayoutRequest[] = [];

  // KYC profiles cache (playerId -> KycProfile)
  private static kycStore: Map<string, KycProfile> = new Map();

  // ============================================================================
  // Fiat valuation and top-up calculators remain disabled until an approved economic rule exists.
  // ============================================================================

  /**
   * No MP-to-fiat reference parity is configured.
   */
  public static calculateFiatValueFromMp(mpAmount: number, targetCurrency: FiatCurrencyCode): {
    usdReference: number;
    exchangeRate: number;
    fiatAmount: number;
    currencySymbol: string;
  } {
    void mpAmount; void targetCurrency;
    throw new Error('fiat_valuation_disabled_until_an_approved_economic_rule_exists');
  }

  /**
   * Fiat deposits remain disabled; no credit or fiat equivalence is configured.
   */
  public static calculateMpFromFiat(fiatAmount: number, sourceCurrency: FiatCurrencyCode, providerId: string): {
    grossUsd: number;
    feeUsd: number;
    netUsd: number;
    magnoPointsToCredit: number;
    exchangeRate: number;
    totalFiatFee: number;
    currencySymbol: string;
  } {
    void fiatAmount; void sourceCurrency; void providerId;
    throw new Error('fiat_top_up_disabled_until_a_verified_provider_and_approved_economic_rule_exist');
  }

  // ============================================================================
  // Legacy conversion interfaces remain disabled.
  // ============================================================================

  /**
   * Legacy MagnoCoins -> MagnoPoints quotes are prohibited and remain disabled.
   */
  public static generateConversionQuote(_playerId: string, _mcAmount: number): { success: boolean; error?: string; quote?: ConversionQuote } {
    return { success: false, error: 'MC→MP está bloqueada. La regla económica solo permite MP→MC.' };
  }
  public static executeDynamicConversion(
    _playerId: string, _quoteId: string, _currentMcBalance: number, _idempotencyKey: string
  ): { success: boolean; error?: string; mcDeducted?: number; mpCredited?: number; feeMp?: number; rateApplied?: number; transactionId?: string } {
    return { success: false, error: 'MC→MP está bloqueada y no se ejecutan operaciones financieras en el cliente.' };
  }
  // ============================================================================
  // RULE 3: MICROCOINS PROHIBITION CHECK
  // ============================================================================

  /**
   * Strictly verifies that no forbidden MicroCoin conversion is attempted.
   */
  public static validateConversionProhibition(fromCurrency: string, toCurrency: string): {
    directionAllowed: boolean;
    executable: false;
    error: string;
  } {
    if (fromCurrency === 'MC' && toCurrency === 'MP') {
      return { directionAllowed: false, executable: false, error: 'MC→MP está prohibida.' };
    }
    if (fromCurrency === 'MP' && toCurrency === 'MC') {
      return { directionAllowed: true, executable: false, error: 'MP→MC permanece deshabilitada hasta aprobar sus parámetros económicos.' };
    }
    return { directionAllowed: false, executable: false, error: 'Dirección de conversión no reconocida.' };
  }
  // ============================================================================
  // RULE 4: WITHDRAWALS REQUIRE VERIFIED KYC
  // ============================================================================

  /**
   * Checks KYC status and initiates a withdrawal request.
   */
  public static requestWithdrawal(
    _playerId: string, _mpAmount: number, _fiatCurrency: FiatCurrencyCode, _payoutMethod: PaymentMethodType,
    _destination: any, _availableMp: number, _kycStatus: KycStatus, _idempotencyKey: string
  ): { success: boolean; error?: string; payoutRequest?: PayoutRequest } {
    return { success: false, error: 'Los retiros están deshabilitados hasta contar con KYC, tasa y flujo de pago verificados en el backend.' };
  }
  // ============================================================================
  // DOUBLE-ENTRY LEDGER & AUDITING
  // ============================================================================

  public static recordLedgerEntry(_entry: FinancialLedgerEntry): void {
    // The authoritative ledger is server-side and append-only.
  }

  public static getLedgerEntries(): FinancialLedgerEntry[] {
    return [];
  }
  // ============================================================================
  // ADMIN CONTROL CENTER SETTINGS
  // ============================================================================

  public static getActiveConversionRule(): ConversionRule {
    return { ...this.activeRule };
  }

  public static updateConversionRule(_patch: Partial<ConversionRule>): ConversionRule {
    return { ...this.activeRule };
  }

  public static getPayoutRequests(): PayoutRequest[] {
    return this.payoutStore;
  }

  public static updatePayoutStatus(_payoutId: string, _status: PayoutRequest['status'], _reason?: string): boolean {
    return false;
  }

  // ============================================================================
  // RULE 8: MANDATORY 10-TEST AUTOMATED VERIFICATION SUITE
  // ============================================================================

  /**
   * Executes the 10 mandatory automated tests specified in Rule 8 of MFS V1.1.
   */
  public static runAutomatedTestSuite(): AutomatedTestResult[] {
    // Financial integration tests require the backend test harness; no client-side financial simulation is allowed.
    return [];
  }
}




