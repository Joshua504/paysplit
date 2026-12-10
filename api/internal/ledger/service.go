// Package ledger posts double-entry transactions and reads balances. Debits
// are positive and credits are negative; every transaction must sum to zero,
// which the database also enforces with a deferred constraint trigger.
package ledger

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	AccountProviderClearing = "provider_clearing"
	AccountUserSalary       = "user_salary"
	AccountWallet           = "wallet"
	AccountPendingPayout    = "pending_payout"
)

// IsLiability reports whether an account is a liability from the user's point
// of view. Only the provider clearing account is an asset; its balance reads
// with the natural sign.
func IsLiability(accountType string) bool {
	return accountType != AccountProviderClearing
}

type Entry struct {
	AccountID string
	Amount    int64
}

type Querier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// Post writes one transaction and its entries atomically on the pool.
func Post(ctx context.Context, pool *pgxpool.Pool, reference, idempotencyKey, txType, description string, entries []Entry) (string, error) {
	tx, err := pool.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)
	id, err := PostTx(ctx, tx, reference, idempotencyKey, txType, description, entries)
	if err != nil {
		return "", err
	}
	return id, tx.Commit(ctx)
}

// PostTx writes one transaction and its entries using the supplied transaction.
func PostTx(ctx context.Context, tx pgx.Tx, reference, idempotencyKey, txType, description string, entries []Entry) (string, error) {
	if err := ValidateEntries(entries); err != nil {
		return "", err
	}
	if reference == "" {
		reference = NewReference("ledger")
	}

	if idempotencyKey != "" {
		var existing string
		err := tx.QueryRow(ctx,
			`SELECT id::text FROM ledger_transactions WHERE idempotency_key = $1`, idempotencyKey).Scan(&existing)
		if err == nil {
			return existing, nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return "", err
		}
	}

	var id string
	err := tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (reference, idempotency_key, type, description)
		VALUES ($1, $2, $3, $4)
		RETURNING id::text`,
		reference, nullable(idempotencyKey), txType, nullable(description)).Scan(&id)
	if err != nil {
		return "", err
	}

	for _, entry := range entries {
		if _, err := tx.Exec(ctx,
			`INSERT INTO ledger_entries (transaction_id, account_id, amount) VALUES ($1, $2, $3)`,
			id, entry.AccountID, entry.Amount); err != nil {
			return "", err
		}
	}
	return id, nil
}

// ValidateEntries checks the double-entry invariant before writing.
func ValidateEntries(entries []Entry) error {
	if len(entries) < 2 {
		return errors.New("ledger: a transaction needs at least two entries")
	}
	var sum int64
	for _, entry := range entries {
		if entry.AccountID == "" {
			return errors.New("ledger: entry has no account")
		}
		if entry.Amount == 0 {
			return errors.New("ledger: entry amount must not be zero")
		}
		sum += entry.Amount
	}
	if sum != 0 {
		return fmt.Errorf("ledger: entries sum to %d, want 0", sum)
	}
	return nil
}

// SignedBalance returns the balance with the correct sign for the account kind.
func SignedBalance(sum int64, liability bool) int64 {
	if liability {
		return -sum
	}
	return sum
}

// Balance returns the current balance of an account. Liability accounts
// (salary, wallet, pending payout) read positive when credited.
func Balance(ctx context.Context, q Querier, accountID string, liability bool) (int64, error) {
	var sum int64
	if err := q.QueryRow(ctx,
		`SELECT COALESCE(SUM(amount), 0) FROM ledger_entries WHERE account_id = $1`, accountID).Scan(&sum); err != nil {
		return 0, err
	}
	return SignedBalance(sum, liability), nil
}

// EnsureUserAccountsTx creates the salary and pending-payout accounts for a
// user if they do not exist yet, returning both IDs.
func EnsureUserAccountsTx(ctx context.Context, tx pgx.Tx, userID, salaryName string) (string, string, error) {
	if _, err := tx.Exec(ctx, `
		INSERT INTO ledger_accounts (type, user_id, name)
		VALUES ('user_salary', $1, $2)
		ON CONFLICT DO NOTHING`, userID, salaryName); err != nil {
		return "", "", err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO ledger_accounts (type, user_id, name)
		VALUES ('pending_payout', $1, 'Pending payouts')
		ON CONFLICT DO NOTHING`, userID); err != nil {
		return "", "", err
	}

	var salaryID string
	if err := tx.QueryRow(ctx,
		`SELECT id::text FROM ledger_accounts WHERE user_id = $1 AND type = 'user_salary'`, userID).Scan(&salaryID); err != nil {
		return "", "", err
	}
	var payoutID string
	if err := tx.QueryRow(ctx,
		`SELECT id::text FROM ledger_accounts WHERE user_id = $1 AND type = 'pending_payout'`, userID).Scan(&payoutID); err != nil {
		return "", "", err
	}
	return salaryID, payoutID, nil
}

// EnsureWalletAccountTx creates the ledger account backing a wallet.
func EnsureWalletAccountTx(ctx context.Context, tx pgx.Tx, walletID, userID, name string) (string, error) {
	if _, err := tx.Exec(ctx, `
		INSERT INTO ledger_accounts (type, user_id, wallet_id, name)
		VALUES ('wallet', $1, $2, $3)
		ON CONFLICT DO NOTHING`, userID, walletID, name); err != nil {
		return "", err
	}
	var id string
	if err := tx.QueryRow(ctx,
		`SELECT id::text FROM ledger_accounts WHERE wallet_id = $1 AND type = 'wallet'`, walletID).Scan(&id); err != nil {
		return "", err
	}
	return id, nil
}

// NewReference returns a unique transaction reference.
func NewReference(prefix string) string {
	buf := make([]byte, 16)
	if _, err := rand.Read(buf); err != nil {
		return prefix + "-" + fmt.Sprintf("%d", time.Now().UnixNano())
	}
	return prefix + "-" + hex.EncodeToString(buf)
}

func nullable(value string) any {
	if value == "" {
		return nil
	}
	return value
}
