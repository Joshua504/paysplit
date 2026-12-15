package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"paysplit/api/internal/ledger"
	"paysplit/api/internal/money"
	"paysplit/api/internal/split"
)

const clearingAccountID = "00000000-0000-0000-0000-000000000001"

var errNoActiveRules = errors.New("no active split rules")
var errNoSalaryFunds = errors.New("no salary funds left to split")

// ---------------------------------------------------------------------------
// Requests and responses
// ---------------------------------------------------------------------------

type salaryPaymentRunSummary struct {
	ID             string     `json:"id"`
	Status         string     `json:"status"`
	RequestedTotal int64      `json:"requested_total"`
	AllocatedTotal int64      `json:"allocated_total"`
	CompletedAt    *time.Time `json:"completed_at"`
}

type salaryPaymentResponse struct {
	ID                string                   `json:"id"`
	ProviderReference string                   `json:"provider_reference"`
	Amount            int64                    `json:"amount"`
	PaidAt            time.Time                `json:"paid_at"`
	SenderName        *string                  `json:"sender_name"`
	SenderBank        *string                  `json:"sender_bank"`
	Narration         *string                  `json:"narration"`
	AccountNumber     *string                  `json:"account_number"`
	CreatedAt         time.Time                `json:"created_at"`
	Run               *salaryPaymentRunSummary `json:"run"`
}

type transferResponse struct {
	ID                string     `json:"id"`
	Reference         string     `json:"reference"`
	Status            string     `json:"status"`
	ProviderReference *string    `json:"provider_reference"`
	Amount            int64      `json:"amount"`
	BankCode          string     `json:"bank_code"`
	AccountNumber     string     `json:"account_number"`
	AccountName       string     `json:"account_name"`
	Narration         *string    `json:"narration"`
	Attempts          int        `json:"attempts"`
	LastError         *string    `json:"last_error"`
	CompletedAt       *time.Time `json:"completed_at"`
}

type runItemResponse struct {
	ID              string            `json:"id"`
	RuleID          *string           `json:"rule_id"`
	DestinationType string            `json:"destination_type"`
	WalletID        *string           `json:"wallet_id"`
	BeneficiaryID   *string           `json:"beneficiary_id"`
	DestinationName string            `json:"destination_name"`
	Method          string            `json:"method"`
	Value           int64             `json:"value"`
	Priority        int               `json:"priority"`
	RequestedAmount int64             `json:"requested_amount"`
	ActualAmount    int64             `json:"actual_amount"`
	Status          string            `json:"status"`
	Reason          *string           `json:"reason"`
	Transfer        *transferResponse `json:"transfer"`
}

type runResponse struct {
	ID             string                 `json:"id"`
	SalaryPayment  salaryPaymentResponse  `json:"salary_payment"`
	Trigger        string                 `json:"trigger"`
	Status         string                 `json:"status"`
	RequestedTotal int64                  `json:"requested_total"`
	AllocatedTotal int64                  `json:"allocated_total"`
	CreatedAt      time.Time              `json:"created_at"`
	CompletedAt    *time.Time             `json:"completed_at"`
	Items          []runItemResponse      `json:"items"`
	Counts         map[string]int         `json:"counts"`
	Metadata       map[string]interface{} `json:"metadata"`
}

// ---------------------------------------------------------------------------
// Money parsing
// ---------------------------------------------------------------------------

func parseKobo(value any) (int64, error) {
	switch v := value.(type) {
	case nil:
		return 0, errors.New("amount is missing")
	case float64:
		if math.IsNaN(v) || math.IsInf(v, 0) || v <= 0 {
			return 0, errors.New("amount must be positive")
		}
		return int64(math.Round(v * 100)), nil
	case int64:
		if v <= 0 {
			return 0, errors.New("amount must be positive")
		}
		return v * 100, nil
	case json.Number:
		return parseNairaString(string(v))
	case string:
		return parseNairaString(v)
	default:
		return parseNairaString(fmt.Sprint(v))
	}
}

func parseNairaString(raw string) (int64, error) {
	value := strings.TrimSpace(strings.ReplaceAll(raw, ",", ""))
	if value == "" {
		return 0, errors.New("amount is empty")
	}
	parts := strings.SplitN(value, ".", 2)
	naira, err := strconv.ParseInt(parts[0], 10, 64)
	if err != nil || naira < 0 {
		return 0, fmt.Errorf("invalid amount %q", raw)
	}
	var fraction int64
	if len(parts) == 2 {
		frac := (parts[1] + "00")[:2]
		fraction, err = strconv.ParseInt(frac, 10, 64)
		if err != nil {
			return 0, fmt.Errorf("invalid amount %q", raw)
		}
	}
	return naira*100 + fraction, nil
}

// ---------------------------------------------------------------------------
// Core money flow
// ---------------------------------------------------------------------------

// creditSalary inserts the salary payment once and posts the matching ledger
// transaction. It is safe to call for a duplicate webhook.
func (s *Server) creditSalary(ctx context.Context, userID string, amount int64, paidAt time.Time, providerReference, senderName, senderBank, narration, accountNumber, eventID string) (string, error) {
	if amount <= 0 {
		return "", errors.New("salary amount must be positive")
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)

	var paymentID string
	err = tx.QueryRow(ctx, `
		INSERT INTO salary_payments
			(user_id, provider, provider_reference, amount, paid_at, sender_name, sender_bank, narration, account_number, webhook_event_id)
		VALUES ($1, 'monnify', $2, $3, $4, $5, $6, $7, $8, $9)
		ON CONFLICT (provider_reference) DO NOTHING
		RETURNING id::text`,
		userID, providerReference, amount, paidAt, nullableText(senderName), nullableText(senderBank),
		nullableText(narration), nullableText(accountNumber), nullableText(eventID)).Scan(&paymentID)
	if errors.Is(err, pgx.ErrNoRows) {
		if err := tx.Commit(ctx); err != nil {
			return "", err
		}
		return s.salaryPaymentID(ctx, providerReference)
	}
	if err != nil {
		return "", err
	}

	salaryAccountID, _, err := ledger.EnsureUserAccountsTx(ctx, tx, userID, "Salary account")
	if err != nil {
		return "", err
	}

	txID, err := ledger.PostTx(ctx, tx, "salary-"+paymentID, "salary:"+paymentID, "salary_received",
		"Salary received", []ledger.Entry{
			{AccountID: clearingAccountID, Amount: amount},
			{AccountID: salaryAccountID, Amount: -amount},
		})
	if err != nil {
		return "", err
	}
	if _, err := tx.Exec(ctx, `UPDATE ledger_transactions SET salary_payment_id = $1 WHERE id = $2`, paymentID, txID); err != nil {
		return "", err
	}
	if err := tx.Commit(ctx); err != nil {
		return "", err
	}
	amountText := money.String(amount)
	s.notifyUser(ctx, userID,
		"salary-received:"+paymentID,
		"salary_received",
		"Salary received: "+amountText,
		fmt.Sprintf("%s was credited to your salary account.", amountText),
		"Salary received on PaySplit",
		fmt.Sprintf("Your salary account was credited with %s (reference %s).", amountText, providerReference),
	)
	return paymentID, nil
}

func (s *Server) salaryPaymentID(ctx context.Context, providerReference string) (string, error) {
	var id string
	err := s.db.QueryRow(ctx,
		`SELECT id::text FROM salary_payments WHERE provider_reference = $1`, providerReference).Scan(&id)
	return id, err
}

type activeRule struct {
	ID              string
	Priority        int
	CreatedAt       time.Time
	Method          string
	Value           int64
	DestinationType string
	WalletID        *string
	BeneficiaryID   *string
	DestinationName string
	BankCode        string
	AccountNumber   string
	AccountName     string
	Narration       string
}

type queryer interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

func (s *Server) activeRules(ctx context.Context, q queryer, userID string) ([]activeRule, error) {
	rows, err := q.Query(ctx, `
		SELECT r.id::text, r.priority, r.created_at, r.method, r.value, r.destination_type,
		       r.wallet_id::text, r.beneficiary_id::text,
		       COALESCE(w.name, b.name, '') AS destination_name,
		       COALESCE(b.bank_code, ''), COALESCE(b.account_number, ''), COALESCE(b.account_name, ''),
		       COALESCE(b.narration, '')
		FROM split_rules r
		LEFT JOIN wallets w ON w.id = r.wallet_id
		LEFT JOIN beneficiaries b ON b.id = r.beneficiary_id
		WHERE r.user_id = $1 AND r.status = 'active' AND r.deleted_at IS NULL
		ORDER BY r.priority, r.created_at, r.id`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	rules := []activeRule{}
	for rows.Next() {
		var rule activeRule
		if err := rows.Scan(&rule.ID, &rule.Priority, &rule.CreatedAt, &rule.Method, &rule.Value,
			&rule.DestinationType, &rule.WalletID, &rule.BeneficiaryID, &rule.DestinationName,
			&rule.BankCode, &rule.AccountNumber, &rule.AccountName, &rule.Narration); err != nil {
			return nil, err
		}
		rules = append(rules, rule)
	}
	return rules, rows.Err()
}

// ensureSplitRun creates and executes the split run for a salary payment. It is
// idempotent: only one run can exist per payment.
func (s *Server) ensureSplitRun(ctx context.Context, paymentID, trigger string) (*runResponse, error) {
	var existingRunID string
	err := s.db.QueryRow(ctx, `SELECT id::text FROM split_runs WHERE salary_payment_id = $1`, paymentID).Scan(&existingRunID)
	if err == nil {
		return s.loadRun(ctx, existingRunID)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var userID string
	var amount int64
	var paidAt time.Time
	var providerReference string
	err = tx.QueryRow(ctx, `
		SELECT user_id::text, amount, paid_at, provider_reference
		FROM salary_payments WHERE id = $1 FOR UPDATE`, paymentID).
		Scan(&userID, &amount, &paidAt, &providerReference)
	if err != nil {
		return nil, err
	}

	// Re-check under the lock; another worker may have created it.
	err = tx.QueryRow(ctx, `SELECT id::text FROM split_runs WHERE salary_payment_id = $1`, paymentID).Scan(&existingRunID)
	if err == nil {
		if err := tx.Commit(ctx); err != nil {
			return nil, err
		}
		return s.loadRun(ctx, existingRunID)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}

	rules, err := s.activeRules(ctx, tx, userID)
	if err != nil {
		return nil, err
	}
	if len(rules) == 0 {
		return nil, errNoActiveRules
	}

	salaryAccountID, _, err := ledger.EnsureUserAccountsTx(ctx, tx, userID, "Salary account")
	if err != nil {
		return nil, err
	}
	// Serialise runs for one user so two salaries cannot spend the same balance.
	if err := tx.QueryRow(ctx,
		`SELECT id::text FROM ledger_accounts WHERE id = $1 FOR UPDATE`, salaryAccountID).Scan(&salaryAccountID); err != nil {
		return nil, err
	}
	balance, err := ledger.Balance(ctx, tx, salaryAccountID, true)
	if err != nil {
		return nil, err
	}
	available := balance
	if amount < available {
		available = amount
	}
	if available <= 0 {
		return nil, errNoSalaryFunds
	}

	engineRules := make([]split.Rule, 0, len(rules))
	for _, rule := range rules {
		engineRules = append(engineRules, split.Rule{
			ID: rule.ID, Priority: rule.Priority, CreatedAt: rule.CreatedAt, Method: rule.Method, Value: rule.Value,
		})
	}
	plan := split.AllocateWithAvailable(amount, available, engineRules)

	var requestedTotal int64
	for _, item := range plan.Items {
		requestedTotal += item.Requested
	}

	var runID string
	err = tx.QueryRow(ctx, `
		INSERT INTO split_runs (salary_payment_id, user_id, trigger, status, requested_total, allocated_total)
		VALUES ($1, $2, $3, 'pending', $4, $5)
		ON CONFLICT (salary_payment_id) DO NOTHING
		RETURNING id::text`, paymentID, userID, trigger, requestedTotal, plan.Allocated).Scan(&runID)
	if errors.Is(err, pgx.ErrNoRows) {
		if err := tx.Commit(ctx); err != nil {
			return nil, err
		}
		if err := s.db.QueryRow(ctx, `SELECT id::text FROM split_runs WHERE salary_payment_id = $1`, paymentID).Scan(&runID); err != nil {
			return nil, err
		}
		return s.loadRun(ctx, runID)
	}
	if err != nil {
		return nil, err
	}

	ruleByID := make(map[string]activeRule, len(rules))
	for _, rule := range rules {
		ruleByID[rule.ID] = rule
	}

	for _, planItem := range plan.Items {
		rule := ruleByID[planItem.RuleID]
		status := "skipped"
		reason := planItem.Reason
		if planItem.Status == split.StatusSucceeded {
			status = "succeeded"
			reason = ""
		}
		if rule.DestinationType == "beneficiary" && planItem.Status == split.StatusSucceeded {
			status = "pending"
		}

		var itemID string
		err = tx.QueryRow(ctx, `
			INSERT INTO split_run_items
				(run_id, rule_id, destination_type, wallet_id, beneficiary_id, destination_name,
				 method, value, priority, requested_amount, actual_amount, status, reason)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
			RETURNING id::text`,
			runID, rule.ID, rule.DestinationType, rule.WalletID, rule.BeneficiaryID, rule.DestinationName,
			rule.Method, rule.Value, rule.Priority, planItem.Requested, planItem.Allocated, status, nullableText(reason)).
			Scan(&itemID)
		if err != nil {
			return nil, err
		}

		if planItem.Status != split.StatusSucceeded {
			continue
		}

		if rule.DestinationType == "wallet" && rule.WalletID != nil {
			walletAccountID, err := ledger.EnsureWalletAccountTx(ctx, tx, *rule.WalletID, userID, rule.DestinationName)
			if err != nil {
				return nil, err
			}
			ledgerTx, err := ledger.PostTx(ctx, tx, "wallet-"+itemID, "wallet-allocation:"+itemID,
				"wallet_allocation", "Salary split to "+rule.DestinationName, []ledger.Entry{
					{AccountID: salaryAccountID, Amount: planItem.Allocated},
					{AccountID: walletAccountID, Amount: -planItem.Allocated},
				})
			if err != nil {
				return nil, err
			}
			if _, err := tx.Exec(ctx, `
				UPDATE ledger_transactions SET split_run_item_id = $1, salary_payment_id = $2 WHERE id = $3`,
				itemID, paymentID, ledgerTx); err != nil {
				return nil, err
			}
			continue
		}

		if rule.DestinationType == "beneficiary" && rule.BeneficiaryID != nil {
			transferReference := "PS" + strings.ReplaceAll(itemID, "-", "")[:24]
			narration := rule.Narration
			if narration == "" {
				narration = "PaySplit salary split"
			}
			var transferID string
			err = tx.QueryRow(ctx, `
				INSERT INTO transfers
					(run_item_id, user_id, reference, amount, bank_code, account_number, account_name, narration)
				VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
				RETURNING id::text`,
				itemID, userID, transferReference, planItem.Allocated, rule.BankCode, rule.AccountNumber,
				rule.AccountName, narration).Scan(&transferID)
			if err != nil {
				return nil, err
			}
			_, pendingPayoutID, err := ledger.EnsureUserAccountsTx(ctx, tx, userID, "Salary account")
			if err != nil {
				return nil, err
			}
			ledgerTx, err := ledger.PostTx(ctx, tx, "transfer-start-"+itemID, "transfer-start:"+transferID,
				"transfer_started", "Payout to "+rule.DestinationName, []ledger.Entry{
					{AccountID: salaryAccountID, Amount: planItem.Allocated},
					{AccountID: pendingPayoutID, Amount: -planItem.Allocated},
				})
			if err != nil {
				return nil, err
			}
			if _, err := tx.Exec(ctx, `
				UPDATE ledger_transactions
				SET split_run_item_id = $1, salary_payment_id = $2, transfer_id = $3 WHERE id = $4`,
				itemID, paymentID, transferID, ledgerTx); err != nil {
				return nil, err
			}
		}
	}

	if _, err := tx.Exec(ctx, `
		UPDATE split_runs SET requested_total = $2, allocated_total = $3 WHERE id = $1`,
		runID, requestedTotal, plan.Allocated); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	if err := s.recalcRunStatus(ctx, runID); err != nil {
		s.log.Error("recalculate run failed", "run_id", runID, "error", err)
	}
	return s.loadRun(ctx, runID)
}

// recalcRunStatus settles a run from its items. A run stays pending while any
// item is pending, succeeds only when every item succeeded, and is partially
// completed when a mix succeeded and failed or skipped.
func (s *Server) recalcRunStatus(ctx context.Context, runID string) error {
	var pending, succeeded, notSucceeded, total int
	err := s.db.QueryRow(ctx, `
		SELECT
			COALESCE(COUNT(*) FILTER (WHERE status = 'pending'), 0),
			COALESCE(COUNT(*) FILTER (WHERE status = 'succeeded'), 0),
			COALESCE(COUNT(*) FILTER (WHERE status IN ('failed', 'skipped')), 0),
			COUNT(*)
		FROM split_run_items WHERE run_id = $1`, runID).
		Scan(&pending, &succeeded, &notSucceeded, &total)
	if err != nil {
		return err
	}

	status := "pending"
	switch {
	case pending > 0:
		status = "pending"
	case total == 0:
		status = "failed"
	case succeeded == 0:
		status = "failed"
	case notSucceeded == 0:
		status = "successful"
	default:
		status = "partially_completed"
	}

	if status == "pending" {
		_, err = s.db.Exec(ctx, `UPDATE split_runs SET status = $2, completed_at = NULL WHERE id = $1`, runID, status)
	} else {
		_, err = s.db.Exec(ctx, `UPDATE split_runs SET status = $2, completed_at = COALESCE(completed_at, now()) WHERE id = $1`, runID, status)
	}
	return err
}

// ---------------------------------------------------------------------------
// Loading runs
// ---------------------------------------------------------------------------

func (s *Server) loadRun(ctx context.Context, runID string) (*runResponse, error) {
	var run runResponse
	var payment salaryPaymentResponse
	var completedAt *time.Time
	err := s.db.QueryRow(ctx, `
		SELECT r.id::text, r.trigger, r.status, r.requested_total, r.allocated_total, r.created_at, r.completed_at,
		       p.id::text, p.provider_reference, p.amount, p.paid_at, p.sender_name, p.sender_bank,
		       p.narration, p.account_number, p.created_at
		FROM split_runs r
		JOIN salary_payments p ON p.id = r.salary_payment_id
		WHERE r.id = $1`, runID).
		Scan(&run.ID, &run.Trigger, &run.Status, &run.RequestedTotal, &run.AllocatedTotal, &run.CreatedAt, &completedAt,
			&payment.ID, &payment.ProviderReference, &payment.Amount, &payment.PaidAt, &payment.SenderName,
			&payment.SenderBank, &payment.Narration, &payment.AccountNumber, &payment.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}
	if err != nil {
		return nil, err
	}
	run.CompletedAt = completedAt
	payment.Run = &salaryPaymentRunSummary{
		ID: run.ID, Status: run.Status, RequestedTotal: run.RequestedTotal, AllocatedTotal: run.AllocatedTotal, CompletedAt: completedAt,
	}
	run.SalaryPayment = payment
	run.Items = []runItemResponse{}

	rows, err := s.db.Query(ctx, `
		SELECT i.id::text, i.rule_id::text, i.destination_type, i.wallet_id::text, i.beneficiary_id::text,
		       i.destination_name, i.method, i.value, i.priority, i.requested_amount, i.actual_amount,
		       i.status, i.reason,
		       t.id::text, t.reference, t.status, t.provider_reference, t.amount, t.bank_code,
		       t.account_number, t.account_name, t.narration, t.attempts, t.last_error, t.completed_at
		FROM split_run_items i
		LEFT JOIN transfers t ON t.run_item_id = i.id
		WHERE i.run_id = $1
		ORDER BY i.priority, i.created_at, i.id`, runID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	counts := map[string]int{}
	for rows.Next() {
		var item runItemResponse
		var transferID, transferReference, transferStatus, transferProviderRef, transferBankCode,
			transferAccountNumber, transferAccountName, transferNarration, transferLastError *string
		var transferAmount *int64
		var transferAttempts *int
		var transferCompletedAt *time.Time
		if err := rows.Scan(&item.ID, &item.RuleID, &item.DestinationType, &item.WalletID, &item.BeneficiaryID,
			&item.DestinationName, &item.Method, &item.Value, &item.Priority, &item.RequestedAmount,
			&item.ActualAmount, &item.Status, &item.Reason,
			&transferID, &transferReference, &transferStatus, &transferProviderRef, &transferAmount,
			&transferBankCode, &transferAccountNumber, &transferAccountName, &transferNarration,
			&transferAttempts, &transferLastError, &transferCompletedAt); err != nil {
			return nil, err
		}
		counts[item.Status]++
		if transferID != nil {
			item.Transfer = &transferResponse{
				ID:                *transferID,
				Reference:         derefString(transferReference),
				Status:            derefString(transferStatus),
				ProviderReference: transferProviderRef,
				Amount:            derefInt64(transferAmount),
				BankCode:          derefString(transferBankCode),
				AccountNumber:     derefString(transferAccountNumber),
				AccountName:       derefString(transferAccountName),
				Narration:         transferNarration,
				Attempts:          derefIntPtr(transferAttempts),
				LastError:         transferLastError,
				CompletedAt:       transferCompletedAt,
			}
		}
		run.Items = append(run.Items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	run.Counts = counts
	run.Metadata = map[string]interface{}{}
	return &run, nil
}

// ---------------------------------------------------------------------------
// HTTP handlers
// ---------------------------------------------------------------------------

func (s *Server) listSalaryPayments(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	rows, err := s.db.Query(r.Context(), `
		SELECT p.id::text, p.provider_reference, p.amount, p.paid_at, p.sender_name, p.sender_bank,
		       p.narration, p.account_number, p.created_at,
		       r.id::text, r.status, r.requested_total, r.allocated_total, r.completed_at
		FROM salary_payments p
		LEFT JOIN split_runs r ON r.salary_payment_id = p.id
		WHERE p.user_id = $1
		ORDER BY p.paid_at DESC
		LIMIT 50`, user.ID)
	if err != nil {
		s.logRequestError(r, err, "list salary payments failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load salary payments.", nil)
		return
	}
	defer rows.Close()

	payments := []salaryPaymentResponse{}
	for rows.Next() {
		var payment salaryPaymentResponse
		var runID, runStatus *string
		var requested, allocated *int64
		var completedAt *time.Time
		if err := rows.Scan(&payment.ID, &payment.ProviderReference, &payment.Amount, &payment.PaidAt,
			&payment.SenderName, &payment.SenderBank, &payment.Narration, &payment.AccountNumber, &payment.CreatedAt,
			&runID, &runStatus, &requested, &allocated, &completedAt); err != nil {
			s.logRequestError(r, err, "scan salary payment failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load salary payments.", nil)
			return
		}
		if runID != nil && runStatus != nil {
			payment.Run = &salaryPaymentRunSummary{
				ID: *runID, Status: *runStatus, RequestedTotal: derefInt(requested), AllocatedTotal: derefInt(allocated), CompletedAt: completedAt,
			}
		}
		payments = append(payments, payment)
	}
	JSON(w, r, http.StatusOK, map[string]any{"salary_payments": payments})
}

func (s *Server) listSplitRuns(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	rows, err := s.db.Query(r.Context(), `
		SELECT r.id::text
		FROM split_runs r
		WHERE r.user_id = $1
		ORDER BY r.created_at DESC
		LIMIT 50`, user.ID)
	if err != nil {
		s.logRequestError(r, err, "list split runs failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load split runs.", nil)
		return
	}
	ids := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			s.logRequestError(r, err, "scan split run failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load split runs.", nil)
			return
		}
		ids = append(ids, id)
	}
	rows.Close()

	runs := []*runResponse{}
	for _, id := range ids {
		run, err := s.loadRun(r.Context(), id)
		if err != nil {
			s.logRequestError(r, err, "load split run failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load split runs.", nil)
			return
		}
		runs = append(runs, run)
	}
	JSON(w, r, http.StatusOK, map[string]any{"split_runs": runs})
}

func (s *Server) getSplitRun(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	runID := chi.URLParam(r, "id")
	if !isUUID(runID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid run id.", nil)
		return
	}
	var owned bool
	if err := s.db.QueryRow(r.Context(),
		`SELECT EXISTS(SELECT 1 FROM split_runs WHERE id = $1 AND user_id = $2)`, runID, user.ID).Scan(&owned); err != nil {
		s.logRequestError(r, err, "run ownership check failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the split run.", nil)
		return
	}
	if !owned {
		Error(w, r, http.StatusNotFound, "not_found", "Split run not found.", nil)
		return
	}
	run, err := s.loadRun(r.Context(), runID)
	if err != nil {
		s.logRequestError(r, err, "load split run failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the split run.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"split_run": run})
}

func (s *Server) previewSplitRun(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	paymentID := r.URL.Query().Get("salary_payment_id")
	if !isUUID(paymentID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "A valid salary_payment_id is required.", nil)
		return
	}

	var amount int64
	var paidAt time.Time
	var providerReference string
	err := s.db.QueryRow(r.Context(), `
		SELECT amount, paid_at, provider_reference FROM salary_payments WHERE id = $1 AND user_id = $2`,
		paymentID, user.ID).Scan(&amount, &paidAt, &providerReference)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Salary payment not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "preview salary payment failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not preview the split.", nil)
		return
	}

	var existingRunID string
	err = s.db.QueryRow(r.Context(), `SELECT id::text FROM split_runs WHERE salary_payment_id = $1`, paymentID).Scan(&existingRunID)
	if err == nil {
		run, err := s.loadRun(r.Context(), existingRunID)
		if err != nil {
			s.logRequestError(r, err, "preview existing run failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not preview the split.", nil)
			return
		}
		JSON(w, r, http.StatusOK, map[string]any{
			"salary_payment_id": paymentID, "amount": amount, "paid_at": paidAt,
			"provider_reference": providerReference, "run": run, "items": run.Items,
			"allocated": run.AllocatedTotal, "remaining": amount - run.AllocatedTotal,
		})
		return
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		s.logRequestError(r, err, "preview run lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not preview the split.", nil)
		return
	}

	rules, err := s.activeRules(r.Context(), s.db, user.ID)
	if err != nil {
		s.logRequestError(r, err, "preview rules failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not preview the split.", nil)
		return
	}

	// Reading the salary balance is done with a direct query so preview never
	// mutates accounts.
	var balance int64
	if err := s.db.QueryRow(r.Context(), `
		SELECT COALESCE(-SUM(e.amount), 0)
		FROM ledger_entries e
		JOIN ledger_accounts a ON a.id = e.account_id
		WHERE a.user_id = $1 AND a.type = 'user_salary'`, user.ID).Scan(&balance); err != nil {
		s.logRequestError(r, err, "preview balance failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not preview the split.", nil)
		return
	}
	available := balance
	if amount < available {
		available = amount
	}
	if available < 0 {
		available = 0
	}

	engineRules := make([]split.Rule, 0, len(rules))
	ruleByID := make(map[string]activeRule, len(rules))
	for _, rule := range rules {
		engineRules = append(engineRules, split.Rule{
			ID: rule.ID, Priority: rule.Priority, CreatedAt: rule.CreatedAt, Method: rule.Method, Value: rule.Value,
		})
		ruleByID[rule.ID] = rule
	}
	plan := split.AllocateWithAvailable(amount, available, engineRules)

	items := make([]map[string]any, 0, len(plan.Items))
	for _, planItem := range plan.Items {
		rule := ruleByID[planItem.RuleID]
		items = append(items, map[string]any{
			"rule_id":          planItem.RuleID,
			"destination_type": rule.DestinationType,
			"destination_name": rule.DestinationName,
			"method":           planItem.Method,
			"value":            planItem.Value,
			"priority":         planItem.Priority,
			"requested":        planItem.Requested,
			"allocated":        planItem.Allocated,
			"status":           planItem.Status,
			"reason":           planItem.Reason,
		})
	}
	JSON(w, r, http.StatusOK, map[string]any{
		"salary_payment_id": paymentID, "amount": amount, "paid_at": paidAt,
		"provider_reference": providerReference, "run": nil, "items": items,
		"allocated": plan.Allocated, "remaining": plan.Remaining,
	})
}

func (s *Server) createSplitRun(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	var req struct {
		SalaryPaymentID string `json:"salary_payment_id"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	if !isUUID(req.SalaryPaymentID) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Choose a salary payment.", map[string]string{"salary_payment_id": "Choose a salary payment."})
		return
	}
	var owned bool
	if err := s.db.QueryRow(r.Context(),
		`SELECT EXISTS(SELECT 1 FROM salary_payments WHERE id = $1 AND user_id = $2)`, req.SalaryPaymentID, user.ID).Scan(&owned); err != nil {
		s.logRequestError(r, err, "run salary payment ownership failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create the split run.", nil)
		return
	}
	if !owned {
		Error(w, r, http.StatusNotFound, "not_found", "Salary payment not found.", nil)
		return
	}

	run, err := s.ensureSplitRun(r.Context(), req.SalaryPaymentID, "manual")
	switch {
	case errors.Is(err, errNoActiveRules):
		Error(w, r, http.StatusUnprocessableEntity, "no_active_rules", "Activate at least one split rule first.", nil)
		return
	case errors.Is(err, errNoSalaryFunds):
		Error(w, r, http.StatusConflict, "no_funds", "This salary has already been split.", nil)
		return
	case err != nil:
		s.logRequestError(r, err, "create split run failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create the split run.", nil)
		return
	}
	if run.SalaryPayment.Run == nil {
		run.SalaryPayment.Run = &salaryPaymentRunSummary{ID: run.ID, Status: run.Status}
	}
	s.writeAudit(r.Context(), r, "user", user.ID, "split_run_manual", "split_run", run.ID, map[string]any{
		"salary_payment_id": req.SalaryPaymentID, "allocated_total": run.AllocatedTotal, "status": run.Status,
	})
	JSON(w, r, http.StatusCreated, map[string]any{"split_run": run})
}

func nullableText(value string) any {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	return value
}

func derefInt(value *int64) int64 {
	if value == nil {
		return 0
	}
	return *value
}

func derefString(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

func derefInt64(value *int64) int64 {
	if value == nil {
		return 0
	}
	return *value
}

func derefIntPtr(value *int) int {
	if value == nil {
		return 0
	}
	return *value
}
