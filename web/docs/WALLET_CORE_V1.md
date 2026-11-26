# MagnopVS Wallet Core V1 — local security design

This document describes local source only. The migration has not been executed and no deployed Supabase protections are asserted.

## Wallet boundary

- The backend requires `WALLET_ENVIRONMENT=sandbox` or `WALLET_ENVIRONMENT=production`; missing or invalid values stop startup. The client cannot choose an environment.
- Each account is unique by `(player_id, environment)`. Balances, transactions and ledger rows are scoped through that account.
- Firebase UID to canonical player ID mappings must be provisioned by a reviewed trusted operator process. Wallet RPCs never create or rebind a mapping. No such provisioning workflow is implemented yet, so an unmapped user receives no wallet access.
- The backend uses the Supabase service role only server-side. New wallet table access is revoked even from `service_role`; it receives `EXECUTE` only on narrow Wallet RPCs.
- Browser reads and debits use the authenticated backend. The browser cannot directly read or write Wallet tables/RPCs.
- Browser operations permit `DEBIT` only. `CREDIT` and `REWARD` fail closed until a verified event issuer exists. Top-ups and payouts remain disabled.
- Transaction amounts and balances cross the backend/JSON boundary as canonical decimal integer strings, limited to 38 digits (`NUMERIC(38,0)`). Frontend exact APIs are `getCoreBalances()` and `getCoreTransactionHistory()`; legacy UI projections convert only values within JavaScript's exact integer range and reject larger values rather than rounding them.

## Firebase authentication

The current verifier checks the RS256 signature against Google Secure Token certificates, exact project `aud` and `iss`, `sub`, expiry, issue time, auth time and the one-hour token lifetime bound. Certificate fetch has a timeout and bounded cache. The verified UID is the only Firebase identity passed to Wallet RPCs.

The custom verifier does **not** check token revocation or disabled-user status. A recent `auth_time` is not a revocation check. Before enabling Wallet for production, replace/use Firebase Admin SDK `verifyIdToken(token, true)` with server-only ADC/service-account permissions. Admin SDK is not currently installed in the backend, so revocation checking remains a deployment blocker.

Even a valid UID cannot choose a player ID. The UID must already have an immutable row in `wallet_player_identities`; profile data supplied by the client and arbitrary Firestore profile fields are not identity proof.

## SQL functions and access

Every `SECURITY DEFINER` function has `SET search_path = ''`; table/function references in bodies are schema-qualified. Owner is explicitly set to `postgres`. There are no RLS policies for the new tables, and all table/sequence privileges are revoked from `PUBLIC`, `anon`, `authenticated` and `service_role`. RPC execution is revoked from `PUBLIC`, `anon` and `authenticated`, then granted to `service_role` only. The trigger function is not directly executable by application roles.

Exact new function signatures in the draft:

- `public.wallet_core_reject_immutable_mutation() RETURNS trigger` — ordinary invoker; rejects UPDATE/DELETE for identity, transaction and ledger rows.
- `public.wallet_core_apply(text,text,text,text,numeric,text,text,text,text,jsonb) RETURNS jsonb` — `SECURITY DEFINER`; resolves Firebase UID through the pre-provisioned mapping; allows only `DEBIT`; locks the account and balance; compares the complete JSONB request payload for idempotency; updates balance, transaction and ledger atomically.
- `public.wallet_core_read_balances(text,text) RETURNS jsonb` — `SECURITY DEFINER`; reads one Firebase UID and one server-selected environment; returns all integer balances as strings.
- `public.wallet_core_read_transactions(text,text,integer,integer) RETURNS jsonb` — `SECURITY DEFINER`; bounded authenticated history page; returns numeric fields as strings.
- `public.wallet_core_convert_mp_mc(text,text,numeric,text) RETURNS jsonb` — `SECURITY DEFINER`; always raises the pending-approved-rule error. It cannot convert.

The apply function stores `request_payload JSONB`; a repeated key compares UID, environment, currency, operation, amount, source, reference, description and metadata with `IS DISTINCT FROM`. It does not hash or concatenate fields. The account row lock serializes operations for that account; the balance row is also locked; the unique `(account_id,idempotency_key)` constraint is a second guard. Replay returns the prior transaction without another ledger row; changed parameters raise an error.

The ledger and transaction tables reject UPDATE/DELETE by trigger and have no application-role table privileges. Database owners/superusers remain privileged and can bypass these controls; migration ownership and operational access must be reviewed. TRUNCATE/DDL are controlled through privileges/ownership, not row triggers.

The migration also revokes browser and service-role execution from the previously audited legacy financial RPC signatures. This SQL is still an unexecuted local draft. Check the live schema, actual function owners, default privileges and Supabase advisors before any later deployment authorization.

## Economic rules

- MP→MC is a permitted direction only; execution remains disabled until an approved rate, fee basis and rounding rule are configured together.
- MC→MP is prohibited. No MP/USD parity or fiat value is calculated by `FinancialSystemService`; top-ups and payouts fail closed.
- No asset equivalence is inferred. `MICROCOIN` remains only as a frontend compatibility alias to `µC`; legacy database values must not be transferred under that alias until the asset owner confirms identity.
- No reward or credit RPC is enabled. Quest claims remain unclaimed and `rewardCurrency` returns a disabled result.

## Legacy data reconciliation plan (design only; no reads/backfill performed)

Legacy sources found in migrations:

- `public.wallets`: `id`, `player_id`, aggregate fields including `total_earned_mp`, `total_spent_mp`, `total_converted_mp`, `total_earned_microcoins`, `total_spent_microcoins`, and timestamps. These aggregates are not a substitute for posted entries.
- `public.wallet_balances`: `wallet_id`, `currency`, `balance` (`BIGINT`), and in MFS V1.1 `balance_pending`, `balance_locked`, `balance_withdrawing`, `updated_at`. Older checks include `MP`, `MC`, `MICROCOIN`, and `FIAT_USD`; the newer schema has only MP/MC/MICROCOIN.
- `public.wallet_transactions`: transaction UUID, wallet ID, type, currency, amount (some legacy functions write signed amounts), before/after balances, source/reference, idempotency key, description, metadata, status, timestamp. Its definition evolved across migrations.
- `public.financial_ledger`: transaction ID, account type, debit/credit amounts, currency, balance after, idempotency key and audit hash.
- `public.payment_intents`, `public.payout_requests`, and `public.conversion_quotes`: pending workflow records; do not treat these as settled wallet movements.
- `public.coin_conversion_rules` and `public.fiat_currencies`: legacy rate/configuration reference data. Their stored or seeded values are not approved Wallet Core economic rules.

Before any future backfill, take an immutable snapshot and build a read-only reconciliation report. Match a legacy wallet to a canonical player only through an independently verified identity source; legacy `player_id` is not assumed to be a Firebase UID. Legacy rows have no reliable environment column, so do not assign them to sandbox or production without an approved mapping.

For each player and currency, compare the stored available/pending/locked/withdrawing balances against transaction before/after chains and the financial ledger debit-credit totals. Group candidate duplicates by non-null idempotency key, transaction UUID, source reference and normalized full payload; investigate collisions rather than deleting/deduplicating automatically. Flag missing wallets, orphan balances, missing transaction/ledger pairs, impossible balance chains, negative or out-of-range values, unknown status/type/currency, and aggregate counters that disagree. Preserve source rows and quarantine unresolved cases. The draft revokes client privileges and drops known permissive wallet/financial read and write policies from the legacy sources; verify policy names and effective grants against the live database before any later deployment.

Do not transfer `MICROCOIN` to `µC`, `FIAT_USD` to any Wallet asset, pending/locked values to available balances, or aggregate totals as initial balances without explicit business and accounting approval. Validate totals by source category and signed asset movement before and after a separately approved backfill. No initial balances are assumed here.

Rollback planning must freeze writes, retain pre-cutover snapshots, record the last committed transaction per account, and reconcile core-only movements. Do not erase core ledger rows or reverse financial history with UPDATE/DELETE. Any rollback/replay requires an audited compensating-operation design and a tested reconciliation plan.

## Runtime configuration and deployment blockers

Backend-only variables: `FIREBASE_PROJECT_ID`, explicit `WALLET_ENVIRONMENT`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `WALLET_ALLOWED_ORIGINS`. The frontend receives only `VITE_WALLET_API_URL`; never put Supabase service-role or Firebase administrative credentials in a `VITE_` variable.

Wallet Core is **not production-ready**. Blockers include Firebase revocation checks, a reviewed UID/player mapping provisioning process, live-schema/owner/default-privilege review, verified SQL parsing and concurrency tests against an isolated local database, legacy reconciliation, and approved economic terms before MP→MC. Rewards, top-ups and withdrawals need separate trusted event/payment systems. No migration or remote integration has been run in this phase.
