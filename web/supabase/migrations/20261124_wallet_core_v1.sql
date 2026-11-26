-- MagnopVS Wallet Core V1 draft. LOCAL ONLY: review and test before any deployment.
-- No economic ratios are defined. Credits, rewards and conversions remain disabled.

CREATE TABLE public.wallet_player_identities (
  firebase_uid TEXT PRIMARY KEY CHECK (pg_catalog.length(firebase_uid) BETWEEN 1 AND 128),
  player_id TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.wallet_accounts (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  player_id TEXT NOT NULL REFERENCES public.wallet_player_identities(player_id),
  environment TEXT NOT NULL CHECK (environment IN ('sandbox','production')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (player_id, environment)
);

CREATE TABLE public.wallet_account_balances (
  account_id UUID NOT NULL REFERENCES public.wallet_accounts(id),
  currency TEXT NOT NULL CHECK (currency IN ('MP','µP','MC','µC')),
  balance NUMERIC(38,0) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (account_id, currency)
);

CREATE TABLE public.wallet_core_transactions (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.wallet_accounts(id),
  currency TEXT NOT NULL CHECK (currency IN ('MP','µP','MC','µC')),
  operation TEXT NOT NULL CHECK (operation IN ('CREDIT','DEBIT','REWARD','CONVERSION')),
  amount NUMERIC(38,0) NOT NULL CHECK (amount > 0),
  balance_before NUMERIC(38,0) NOT NULL CHECK (balance_before >= 0),
  balance_after NUMERIC(38,0) NOT NULL CHECK (balance_after >= 0),
  source TEXT NOT NULL,
  source_reference TEXT,
  idempotency_key TEXT NOT NULL,
  request_payload JSONB NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (account_id, idempotency_key),
  CHECK (operation <> 'DEBIT' OR balance_after = balance_before - amount),
  CHECK (operation NOT IN ('CREDIT','REWARD') OR balance_after = balance_before + amount)
);

CREATE TABLE public.wallet_core_ledger (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  transaction_id UUID NOT NULL REFERENCES public.wallet_core_transactions(id),
  account_id UUID NOT NULL REFERENCES public.wallet_accounts(id),
  currency TEXT NOT NULL CHECK (currency IN ('MP','µP','MC','µC')),
  delta NUMERIC(38,0) NOT NULL CHECK (delta <> 0),
  balance_after NUMERIC(38,0) NOT NULL CHECK (balance_after >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (transaction_id)
);

CREATE TABLE public.wallet_economic_config (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  from_currency TEXT NOT NULL CHECK (from_currency = 'MP'),
  to_currency TEXT NOT NULL CHECK (to_currency = 'MC'),
  numerator NUMERIC(38,0) NOT NULL CHECK (numerator > 0),
  denominator NUMERIC(38,0) NOT NULL CHECK (denominator > 0),
  fee_numerator NUMERIC(38,0) NOT NULL CHECK (fee_numerator >= 0),
  fee_denominator NUMERIC(38,0) NOT NULL CHECK (fee_denominator > 0),
  enabled BOOLEAN NOT NULL DEFAULT false CHECK (enabled = false),
  version INTEGER NOT NULL,
  valid_from TIMESTAMPTZ NOT NULL,
  valid_until TIMESTAMPTZ,
  approved_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CHECK (valid_until IS NULL OR valid_until > valid_from),
  UNIQUE (from_currency, to_currency, version)
);

ALTER TABLE public.wallet_player_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_account_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_core_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_core_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_economic_config ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.wallet_player_identities, public.wallet_accounts, public.wallet_account_balances,
  public.wallet_core_transactions, public.wallet_core_ledger, public.wallet_economic_config FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.wallet_core_ledger_id_seq FROM PUBLIC, anon, authenticated, service_role;

-- Identity rows are provisioned only by a reviewed privileged operator process; wallet RPCs never create or rebind them.
CREATE FUNCTION public.wallet_core_reject_immutable_mutation()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'wallet_immutable_record';
END;
$$;
ALTER FUNCTION public.wallet_core_reject_immutable_mutation() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.wallet_core_reject_immutable_mutation() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER wallet_identity_immutable BEFORE UPDATE OR DELETE ON public.wallet_player_identities
FOR EACH ROW EXECUTE FUNCTION public.wallet_core_reject_immutable_mutation();
CREATE TRIGGER wallet_transaction_immutable BEFORE UPDATE OR DELETE ON public.wallet_core_transactions
FOR EACH ROW EXECUTE FUNCTION public.wallet_core_reject_immutable_mutation();
CREATE TRIGGER wallet_ledger_immutable BEFORE UPDATE OR DELETE ON public.wallet_core_ledger
FOR EACH ROW EXECUTE FUNCTION public.wallet_core_reject_immutable_mutation();

CREATE FUNCTION public.wallet_core_apply(
  p_firebase_uid TEXT, p_environment TEXT, p_currency TEXT, p_operation TEXT, p_amount NUMERIC,
  p_source TEXT, p_reference TEXT, p_idempotency_key TEXT, p_description TEXT DEFAULT '', p_metadata JSONB DEFAULT '{}'
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_player_id TEXT;
  v_account_id UUID;
  v_before NUMERIC(38,0);
  v_after NUMERIC(38,0);
  v_transaction public.wallet_core_transactions;
  v_request JSONB;
  v_max NUMERIC := 99999999999999999999999999999999999999;
BEGIN
  IF p_firebase_uid IS NULL OR p_firebase_uid = '' OR pg_catalog.length(p_firebase_uid) > 128 THEN RAISE EXCEPTION 'invalid_firebase_uid'; END IF;
  IF p_environment IS NULL OR p_environment NOT IN ('sandbox','production') THEN RAISE EXCEPTION 'invalid_environment'; END IF;
  IF p_operation IS DISTINCT FROM 'DEBIT' THEN RAISE EXCEPTION 'operation_not_allowed'; END IF;
  IF p_currency IS NULL OR p_currency NOT IN ('MP','µP','MC','µC') THEN RAISE EXCEPTION 'invalid_currency'; END IF;
  IF p_amount IS NULL OR p_amount::TEXT IN ('NaN','Infinity','-Infinity') OR p_amount <= 0 OR pg_catalog.trunc(p_amount) <> p_amount OR p_amount > v_max THEN RAISE EXCEPTION 'invalid_amount'; END IF;
  IF p_source IS NULL OR pg_catalog.length(p_source) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'invalid_source'; END IF;
  IF p_reference IS NOT NULL AND pg_catalog.length(p_reference) > 180 THEN RAISE EXCEPTION 'invalid_reference'; END IF;
  IF p_idempotency_key IS NULL OR p_idempotency_key !~ '^[A-Za-z0-9:_-]{8,180}$' THEN RAISE EXCEPTION 'invalid_idempotency_key'; END IF;
  IF p_description IS NULL OR pg_catalog.length(p_description) > 500 OR pg_catalog.jsonb_typeof(COALESCE(p_metadata, '{}'::JSONB)) <> 'object' THEN RAISE EXCEPTION 'invalid_request_metadata'; END IF;

  SELECT i.player_id INTO v_player_id FROM public.wallet_player_identities AS i WHERE i.firebase_uid = p_firebase_uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'wallet_identity_not_provisioned'; END IF;

  INSERT INTO public.wallet_accounts(player_id, environment) VALUES (v_player_id, p_environment)
  ON CONFLICT (player_id, environment) DO NOTHING;
  SELECT a.id INTO v_account_id FROM public.wallet_accounts AS a
  WHERE a.player_id = v_player_id AND a.environment = p_environment FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'wallet_account_unavailable'; END IF;

  v_request := pg_catalog.jsonb_build_object(
    'firebase_uid', p_firebase_uid, 'environment', p_environment, 'currency', p_currency,
    'operation', p_operation, 'amount', p_amount, 'source', p_source,
    'reference', p_reference, 'description', p_description,
    'metadata', COALESCE(p_metadata, '{}'::JSONB)
  );
  SELECT t.* INTO v_transaction FROM public.wallet_core_transactions AS t
  WHERE t.account_id = v_account_id AND t.idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_transaction.request_payload IS DISTINCT FROM v_request THEN RAISE EXCEPTION 'idempotency_key_reused_with_different_parameters'; END IF;
    RETURN pg_catalog.jsonb_build_object('transaction_id', v_transaction.id::TEXT,
      'balance', v_transaction.balance_after::TEXT, 'already_processed', TRUE);
  END IF;

  INSERT INTO public.wallet_account_balances(account_id, currency, balance) VALUES (v_account_id, p_currency, 0)
  ON CONFLICT (account_id, currency) DO NOTHING;
  SELECT b.balance INTO v_before FROM public.wallet_account_balances AS b
  WHERE b.account_id = v_account_id AND b.currency = p_currency FOR UPDATE;
  IF p_operation = 'DEBIT' AND v_before < p_amount THEN RAISE EXCEPTION 'insufficient_funds'; END IF;
  v_after := v_before - p_amount;
  UPDATE public.wallet_account_balances AS b SET balance = v_after, updated_at = pg_catalog.now()
  WHERE b.account_id = v_account_id AND b.currency = p_currency;

  INSERT INTO public.wallet_core_transactions(account_id, currency, operation, amount, balance_before, balance_after,
    source, source_reference, idempotency_key, request_payload, description, metadata)
  VALUES (v_account_id, p_currency, p_operation, p_amount, v_before, v_after,
    p_source, p_reference, p_idempotency_key, v_request, p_description, COALESCE(p_metadata, '{}'::JSONB))
  RETURNING * INTO v_transaction;
  INSERT INTO public.wallet_core_ledger(transaction_id, account_id, currency, delta, balance_after)
  VALUES (v_transaction.id, v_account_id, p_currency, -p_amount, v_after);
  RETURN pg_catalog.jsonb_build_object('transaction_id', v_transaction.id::TEXT,
    'balance', v_after::TEXT, 'already_processed', FALSE);
END;
$$;
ALTER FUNCTION public.wallet_core_apply(TEXT,TEXT,TEXT,TEXT,NUMERIC,TEXT,TEXT,TEXT,TEXT,JSONB) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.wallet_core_apply(TEXT,TEXT,TEXT,TEXT,NUMERIC,TEXT,TEXT,TEXT,TEXT,JSONB) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.wallet_core_apply(TEXT,TEXT,TEXT,TEXT,NUMERIC,TEXT,TEXT,TEXT,TEXT,JSONB) TO service_role;

CREATE FUNCTION public.wallet_core_read_balances(p_firebase_uid TEXT, p_environment TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_player_id TEXT; v_account_id UUID; v_balances JSONB; v_updated_at TIMESTAMPTZ;
BEGIN
  IF p_firebase_uid IS NULL OR p_firebase_uid = '' OR pg_catalog.length(p_firebase_uid) > 128 THEN RAISE EXCEPTION 'invalid_firebase_uid'; END IF;
  IF p_environment IS NULL OR p_environment NOT IN ('sandbox','production') THEN RAISE EXCEPTION 'invalid_environment'; END IF;
  SELECT i.player_id INTO v_player_id FROM public.wallet_player_identities AS i WHERE i.firebase_uid = p_firebase_uid;
  IF NOT FOUND THEN RETURN pg_catalog.jsonb_build_object('environment',p_environment,'balances',pg_catalog.jsonb_build_object('MP','0','µP','0','MC','0','µC','0'),'updatedAt',NULL); END IF;
  SELECT a.id INTO v_account_id FROM public.wallet_accounts AS a WHERE a.player_id=v_player_id AND a.environment=p_environment;
  IF NOT FOUND THEN RETURN pg_catalog.jsonb_build_object('environment',p_environment,'balances',pg_catalog.jsonb_build_object('MP','0','µP','0','MC','0','µC','0'),'updatedAt',NULL); END IF;
  SELECT pg_catalog.jsonb_build_object('MP',COALESCE(pg_catalog.max(b.balance) FILTER (WHERE b.currency='MP'),0)::TEXT,
    'µP',COALESCE(pg_catalog.max(b.balance) FILTER (WHERE b.currency='µP'),0)::TEXT,
    'MC',COALESCE(pg_catalog.max(b.balance) FILTER (WHERE b.currency='MC'),0)::TEXT,
    'µC',COALESCE(pg_catalog.max(b.balance) FILTER (WHERE b.currency='µC'),0)::TEXT), pg_catalog.max(b.updated_at)
  INTO v_balances, v_updated_at FROM public.wallet_account_balances AS b WHERE b.account_id=v_account_id;
  RETURN pg_catalog.jsonb_build_object('environment',p_environment,'balances',v_balances,'updatedAt',v_updated_at);
END;
$$;
ALTER FUNCTION public.wallet_core_read_balances(TEXT,TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.wallet_core_read_balances(TEXT,TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.wallet_core_read_balances(TEXT,TEXT) TO service_role;

CREATE FUNCTION public.wallet_core_read_transactions(p_firebase_uid TEXT, p_environment TEXT, p_limit INTEGER DEFAULT 25, p_offset INTEGER DEFAULT 0)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_player_id TEXT; v_account_id UUID; v_rows JSONB;
BEGIN
  IF p_firebase_uid IS NULL OR p_firebase_uid = '' OR pg_catalog.length(p_firebase_uid) > 128 THEN RAISE EXCEPTION 'invalid_firebase_uid'; END IF;
  IF p_environment IS NULL OR p_environment NOT IN ('sandbox','production') THEN RAISE EXCEPTION 'invalid_environment'; END IF;
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 100 OR p_offset IS NULL OR p_offset < 0 THEN RAISE EXCEPTION 'invalid_transaction_page'; END IF;
  SELECT i.player_id INTO v_player_id FROM public.wallet_player_identities AS i WHERE i.firebase_uid = p_firebase_uid;
  IF NOT FOUND THEN RETURN '[]'::JSONB; END IF;
  SELECT a.id INTO v_account_id FROM public.wallet_accounts AS a WHERE a.player_id=v_player_id AND a.environment=p_environment;
  IF NOT FOUND THEN RETURN '[]'::JSONB; END IF;
  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id', q.id::TEXT, 'account_id', q.account_id::TEXT, 'currency', q.currency, 'operation', q.operation,
    'amount', q.amount::TEXT, 'balance_before', q.balance_before::TEXT, 'balance_after', q.balance_after::TEXT,
    'source', q.source, 'source_reference', q.source_reference, 'idempotency_key', q.idempotency_key,
    'description', q.description, 'metadata', q.metadata, 'created_at', q.created_at
  ) ORDER BY q.created_at DESC, q.id DESC), '[]'::JSONB) INTO v_rows
  FROM (SELECT t.* FROM public.wallet_core_transactions AS t WHERE t.account_id=v_account_id
    ORDER BY t.created_at DESC, t.id DESC LIMIT p_limit OFFSET p_offset) AS q;
  RETURN v_rows;
END;
$$;
ALTER FUNCTION public.wallet_core_read_transactions(TEXT,TEXT,INTEGER,INTEGER) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.wallet_core_read_transactions(TEXT,TEXT,INTEGER,INTEGER) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.wallet_core_read_transactions(TEXT,TEXT,INTEGER,INTEGER) TO service_role;

-- Kept as a fail-closed compatibility endpoint. It cannot execute a conversion.
CREATE FUNCTION public.wallet_core_convert_mp_mc(p_firebase_uid TEXT, p_environment TEXT, p_amount NUMERIC, p_idempotency_key TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'conversion_disabled_pending_approved_rate_fee_basis_and_rounding_policy';
END;
$$;
ALTER FUNCTION public.wallet_core_convert_mp_mc(TEXT,TEXT,NUMERIC,TEXT) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.wallet_core_convert_mp_mc(TEXT,TEXT,NUMERIC,TEXT) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.wallet_core_convert_mp_mc(TEXT,TEXT,NUMERIC,TEXT) TO service_role;

-- Historical signatures verified from migration 20261104_mfs_financial_system_v1_1.sql.
REVOKE EXECUTE ON FUNCTION public.execute_mc_to_mp_conversion(TEXT,BIGINT,UUID,TEXT) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.convert_mp_to_microcoin(TEXT,BIGINT,TEXT) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.spend_wallet_currency(TEXT,TEXT,BIGINT,TEXT,TEXT,TEXT,TEXT) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.reward_wallet_currency(TEXT,TEXT,BIGINT,TEXT,TEXT,TEXT) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON public.wallets, public.wallet_balances, public.wallet_transactions,
  public.fiat_currencies, public.coin_conversion_rules, public.conversion_quotes,
  public.financial_ledger, public.payment_intents, public.payout_requests, public.kyc_profiles
  FROM PUBLIC,anon,authenticated,service_role;

-- Remove permissive legacy policies as defense in depth if table grants are later changed.
DROP POLICY IF EXISTS "Allow public read on wallets" ON public.wallets;
DROP POLICY IF EXISTS "Allow public read on balances" ON public.wallet_balances;
DROP POLICY IF EXISTS "Allow public read on transactions" ON public.wallet_transactions;
DROP POLICY IF EXISTS "Public read wallet" ON public.wallets;
DROP POLICY IF EXISTS "Public read wallet balances" ON public.wallet_balances;
DROP POLICY IF EXISTS "Public read wallet transactions" ON public.wallet_transactions;
DROP POLICY IF EXISTS "wallets_select_policy" ON public.wallets;
DROP POLICY IF EXISTS "wallets_insert_policy" ON public.wallets;
DROP POLICY IF EXISTS "wallets_update_policy" ON public.wallets;
DROP POLICY IF EXISTS "wallets_delete_policy" ON public.wallets;
DROP POLICY IF EXISTS "balances_select_policy" ON public.wallet_balances;
DROP POLICY IF EXISTS "balances_insert_policy" ON public.wallet_balances;
DROP POLICY IF EXISTS "balances_update_policy" ON public.wallet_balances;
DROP POLICY IF EXISTS "balances_delete_policy" ON public.wallet_balances;
DROP POLICY IF EXISTS "transactions_select_policy" ON public.wallet_transactions;
DROP POLICY IF EXISTS "transactions_insert_policy" ON public.wallet_transactions;
DROP POLICY IF EXISTS "transactions_update_policy" ON public.wallet_transactions;
DROP POLICY IF EXISTS "transactions_delete_policy" ON public.wallet_transactions;
DROP POLICY IF EXISTS "Public read active conversion rules" ON public.coin_conversion_rules;
DROP POLICY IF EXISTS "Public read fiat currencies" ON public.fiat_currencies;
DROP POLICY IF EXISTS "Users view own conversion quotes" ON public.conversion_quotes;
DROP POLICY IF EXISTS "Users insert own conversion quotes" ON public.conversion_quotes;
DROP POLICY IF EXISTS "Users view own payment intents" ON public.payment_intents;
DROP POLICY IF EXISTS "Users insert own payment intents" ON public.payment_intents;
DROP POLICY IF EXISTS "Users view own payout requests" ON public.payout_requests;
DROP POLICY IF EXISTS "Users insert own payout requests" ON public.payout_requests;
DROP POLICY IF EXISTS "Users view own KYC" ON public.kyc_profiles;
DROP POLICY IF EXISTS "Users insert own KYC" ON public.kyc_profiles;
DROP POLICY IF EXISTS "Users update own KYC" ON public.kyc_profiles;
