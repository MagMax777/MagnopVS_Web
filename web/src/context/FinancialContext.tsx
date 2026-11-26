import React, { createContext, useContext, useState, useEffect } from 'react';
import { usePlayer } from './PlayerContext';
import {
  MfsBalances,
  FiatCurrencyCode,
  FiatCurrency,
  ConversionQuote,
  ConversionRule,
  PaymentProviderInfo,
  TopUpIntentRequest,
  TopUpIntentResult,
  PayoutRequest,
  PaymentMethodType,
  KycProfile,
  KycStatus,
  AutomatedTestResult,
  FinancialLedgerEntry,
} from '../types/financial';
import {
  SUPPORTED_FIAT_CURRENCIES,
  INITIAL_CONVERSION_RULE,
  INITIAL_PAYMENT_PROVIDERS,
} from '../data/financialData';
import { FinancialSystemService } from '../services/FinancialSystemService';
import { WalletService } from '../services/WalletService';

interface FinancialContextType {
  // Currencies & Preferences
  activeCurrency: FiatCurrencyCode;
  setActiveCurrency: (code: FiatCurrencyCode) => void;
  supportedCurrencies: FiatCurrency[];
  
  // Balances Breakdown
  balances: MfsBalances;
  refreshBalances: () => void;
  
  // Legacy conversion interfaces fail closed; no direction is currently executable.
  activeQuote: ConversionQuote | null;
  requestConversionQuote: (mcAmount: number) => { success: boolean; error?: string; quote?: ConversionQuote };
  executeQuoteConversion: () => Promise<{ success: boolean; error?: string; mpCredited?: number }>;
  cancelActiveQuote: () => void;
  activeConversionRule: ConversionRule;
  
  // Top-Up & Buy MP (Fiat -> MP)
  paymentProviders: PaymentProviderInfo[];
  executeTopUp: (request: TopUpIntentRequest) => Promise<{ success: boolean; error?: string; result?: TopUpIntentResult }>;
  
  // Withdrawal (MP -> Fiat)
  payoutRequests: PayoutRequest[];
  requestPayout: (
    mpAmount: number,
    fiatCurrency: FiatCurrencyCode,
    payoutMethod: PaymentMethodType,
    destination: any
  ) => Promise<{ success: boolean; error?: string; payoutRequest?: PayoutRequest }>;
  
  // KYC & Identity
  kycProfile: KycProfile;
  submitKycApplication: (data: Partial<KycProfile>) => void;
  
  // Admin & Auditing
  ledgerEntries: FinancialLedgerEntry[];
  updateAdminRule: (patch: Partial<ConversionRule>) => void;
  updatePayoutRequestStatus: (payoutId: string, status: PayoutRequest['status'], reason?: string) => void;
  
  // Automated Test Suite (Rule 8)
  runAutomatedTests: () => AutomatedTestResult[];
  testResults: AutomatedTestResult[];
}

const FinancialContext = createContext<FinancialContextType | undefined>(undefined);

export const FinancialProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { player, addXpAndMp, spendCurrency, awardReward, playSoundEffect } = usePlayer();

  // 1. Regional & Fiat Currency State
  const [activeCurrency, setActiveCurrencyState] = useState<FiatCurrencyCode>(() => {
    try {
      const saved = localStorage.getItem('magnopvs_preferred_fiat');
      return (saved as FiatCurrencyCode) || 'USD';
    } catch {
      return 'USD';
    }
  });

  const setActiveCurrency = (code: FiatCurrencyCode) => {
    playSoundEffect('click');
    setActiveCurrencyState(code);
    localStorage.setItem('magnopvs_preferred_fiat', code);
  };

  // 2. Balances Breakdown
  const [balances, setBalances] = useState<MfsBalances>(() => ({
    magnoPointsAvailable: 0, magnoPointsPending: 0, magnoPointsLocked: 0, magnoPointsWithdrawing: 0, magnoPointsTotal: 0,
    magnoCoinsAvailable: 0, magnoCoinsTotalEarned: 0, magnoCoinsTotalConverted: 0,
    microCoinsAvailable: 0, microCoinsTotalEarned: 0, microCoinsTotalSpent: 0,
    totalFiatDepositedUsd: 0, totalFiatWithdrawnUsd: 0,
  }));
  // Keep balances synchronized when player profile changes
  useEffect(() => {
    setBalances((prev) => ({
      ...prev,
      magnoPointsAvailable: player.magnoPoints,
      magnoPointsTotal: player.magnoPoints + (player.magnoPointsPending || 0) + (player.magnoPointsLocked || 0),
      magnoCoinsAvailable: player.magnoCoins ?? prev.magnoCoinsAvailable,
      microCoinsAvailable: player.microCoins ?? prev.microCoinsAvailable,
    }));
  }, [player.magnoPoints, player.magnoCoins, player.microCoins, player.magnoPointsPending, player.magnoPointsLocked]);

  const refreshBalances = async () => {
    try {
      const wallet = await WalletService.getBalances(player.id);
      setBalances((prev) => ({ ...prev, magnoPointsAvailable: wallet.magnoPoints, magnoPointsTotal: wallet.magnoPoints,
        magnoCoinsAvailable: wallet.magnoCoins, microCoinsAvailable: wallet.microCoins }));
    } catch (error) {
      console.warn('Could not refresh authenticated wallet balances:', error);
    }
  };
  // 3. Dynamic Conversion Engine State
  const [activeQuote, setActiveQuote] = useState<ConversionQuote | null>(null);
  const [activeConversionRule, setActiveConversionRule] = useState<ConversionRule>(() => {
    return { ...INITIAL_CONVERSION_RULE, isActive: false };
  });

  // Quote countdown timer
  useEffect(() => {
    if (!activeQuote) return;

    const timer = setInterval(() => {
      setActiveQuote((prev) => {
        if (!prev) return null;
        const remaining = prev.secondsRemaining - 1;
        if (remaining <= 0) {
          clearInterval(timer);
          return { ...prev, secondsRemaining: 0, status: 'EXPIRED' };
        }
        return { ...prev, secondsRemaining: remaining };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [activeQuote?.quoteId]);

  const requestConversionQuote = (_mcAmount: number) => ({ success: false, error: 'MC→MP está prohibida. MP→MC permanece deshabilitada hasta aprobar sus parámetros económicos.' });
  const cancelActiveQuote = () => {
    playSoundEffect('click');
    setActiveQuote(null);
  };

  const executeQuoteConversion = async (): Promise<{ success: boolean; error?: string; mpCredited?: number }> => ({
    success: false, error: 'MC→MP está prohibida; MP→MC no está habilitada.',
  });
  // 4. Global Top-Up Engine
  const executeTopUp = async (_request: TopUpIntentRequest): Promise<{ success: boolean; error?: string; result?: TopUpIntentResult }> => ({
    success: false, error: 'La recarga está deshabilitada hasta integrar un proveedor de pago verificado en el backend.',
  });
  // 5. Global Withdrawal Engine
  const [payoutRequests, setPayoutRequests] = useState<PayoutRequest[]>([]);

  const requestPayout = async (
    _mpAmount: number,
    _fiatCurrency: FiatCurrencyCode,
    _payoutMethod: PaymentMethodType,
    _destination: any
  ): Promise<{ success: boolean; error?: string; payoutRequest?: PayoutRequest }> => ({
    success: false, error: 'Los retiros están deshabilitados hasta contar con un flujo KYC y pagos verificado en el backend.',
  });
  // 6. KYC & Identity Verification
  const [kycProfile, setKycProfile] = useState<KycProfile>(() => {
    try {
      const saved = localStorage.getItem('magnopvs_kyc_profile');
      if (saved) {
        const savedProfile = JSON.parse(saved) as KycProfile;
        return {
          ...savedProfile,
          status: savedProfile.status === 'PENDING' ? 'PENDING' : 'NOT_STARTED',
          verificationLevel: 0,
          verifiedAt: undefined,
        };
      }
    } catch {
      // fallback
    }
    return {
      id: `kyc_${player.id}`,
      playerId: player.id,
      fullName: player.name || 'Heroe Quantvm',
      documentType: 'NATIONAL_ID',
      documentNumber: '',
      country: '',
      status: 'NOT_STARTED',
      verificationLevel: 0,
      dailyWithdrawalLimitUsd: 0,
      monthlyWithdrawalLimitUsd: 0,
      verifiedAt: undefined,
    };
  });

  const submitKycApplication = (data: Partial<KycProfile>) => {
    playSoundEffect('click');
    const updated: KycProfile = {
      ...kycProfile,
      ...data,
      status: 'PENDING',
      verificationLevel: 0,
      verifiedAt: undefined,
    };
    setKycProfile(updated);
    localStorage.setItem('magnopvs_kyc_profile', JSON.stringify(updated));
  };

  // 7. Ledger & Admin
  const [ledgerEntries] = useState<FinancialLedgerEntry[]>([]);

  const updateAdminRule = (_patch: Partial<ConversionRule>) => {
    playSoundEffect('click');
  };

  const updatePayoutRequestStatus = (_payoutId: string, _status: PayoutRequest['status'], _reason?: string) => {};

  // 8. Automated Test Suite (Rule 8)
  const [testResults, setTestResults] = useState<AutomatedTestResult[]>(() => {
    return FinancialSystemService.runAutomatedTestSuite();
  });

  const runAutomatedTests = (): AutomatedTestResult[] => {
    playSoundEffect('quest');
    const res = FinancialSystemService.runAutomatedTestSuite();
    setTestResults(res);
    return res;
  };

  return (
    <FinancialContext.Provider
      value={{
        activeCurrency,
        setActiveCurrency,
        supportedCurrencies: SUPPORTED_FIAT_CURRENCIES,
        balances,
        refreshBalances,
        activeQuote,
        requestConversionQuote,
        executeQuoteConversion,
        cancelActiveQuote,
        activeConversionRule,
        paymentProviders: INITIAL_PAYMENT_PROVIDERS,
        executeTopUp,
        payoutRequests,
        requestPayout,
        kycProfile,
        submitKycApplication,
        ledgerEntries,
        updateAdminRule,
        updatePayoutRequestStatus,
        runAutomatedTests,
        testResults,
      }}
    >
      {children}
    </FinancialContext.Provider>
  );
};

export const useFinancial = () => {
  const context = useContext(FinancialContext);
  if (!context) {
    throw new Error('useFinancial must be used within a FinancialProvider');
  }
  return context;
};





