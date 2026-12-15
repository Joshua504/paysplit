package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"paysplit/api/internal/ledger"
	"paysplit/api/internal/money"
	"paysplit/api/internal/monnify"
)

// ---------------------------------------------------------------------------
// Worker
// ---------------------------------------------------------------------------

// StartJobs runs the webhook and transfer loop until ctx is cancelled. It is
// safe to run alongside the HTTP server: every pass claims rows with SKIP
// LOCKED and every money movement is idempotent.
func (s *Server) StartJobs(ctx context.Context) {
	if s.db == nil {
		return
	}
	s.jobsPass(ctx)
	ticker := time.NewTicker(3 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			s.jobsPass(ctx)
		}
	}
}

func (s *Server) jobsPass(ctx context.Context) {
	passCtx, cancel := context.WithTimeout(ctx, 50*time.Second)
	defer cancel()
	s.processPendingWebhooks(passCtx)
	s.processQueuedTransfers(passCtx)
	s.reconcileTransfers(passCtx)
}

func (s *Server) processPendingWebhooks(ctx context.Context) {
	for i := 0; i < 5; i++ {
		var id string
		err := s.db.QueryRow(ctx, `
			UPDATE webhook_events
			SET attempts = attempts + 1, updated_at = now()
			WHERE id = (
				SELECT id FROM webhook_events
				WHERE provider = 'monnify' AND processed_at IS NULL AND attempts < 8
				ORDER BY created_at
				LIMIT 1
				FOR UPDATE SKIP LOCKED
			)
			RETURNING id::text`).Scan(&id)
		if errors.Is(err, pgx.ErrNoRows) {
			return
		}
		if err != nil {
			s.log.Error("claim webhook failed", "error", err)
			return
		}
		if err := s.processAndMarkWebhook(ctx, id); err != nil {
			s.log.Error("process webhook failed", "event_id", id, "error", err)
		}
	}
}

func (s *Server) processAndMarkWebhook(ctx context.Context, eventID string) error {
	if err := s.processWebhookEvent(ctx, eventID); err != nil {
		_, _ = s.db.Exec(ctx, `UPDATE webhook_events SET error = $2 WHERE id = $1`, eventID, err.Error())
		return err
	}
	_, err := s.db.Exec(ctx, `UPDATE webhook_events SET processed_at = now(), error = NULL WHERE id = $1`, eventID)
	return err
}

// ---------------------------------------------------------------------------
// Webhook processing
// ---------------------------------------------------------------------------

type monnifyEventData struct {
	TransactionReference string `json:"transactionReference"`
	PaymentReference     string `json:"paymentReference"`
	AccountReference     string `json:"accountReference"`
	PaymentStatus        string `json:"paymentStatus"`
	AmountPaid           any    `json:"amountPaid"`
	PaidOn               string `json:"paidOn"`
	PaymentMethod        string `json:"paymentMethod"`
	Currency             string `json:"currency"`
	Customer             struct {
		Name  string `json:"name"`
		Email string `json:"email"`
	} `json:"customer"`
	DestinationAccountInformation struct {
		AccountNumber string `json:"accountNumber"`
		BankCode      string `json:"bankCode"`
	} `json:"destinationAccountInformation"`

	// Disbursement notifications reuse the same envelope with different keys.
	Reference string `json:"reference"`
	Amount    any    `json:"amount"`
	Status    string `json:"status"`
	Narration string `json:"narration"`
}

type monnifyEvent struct {
	EventType string           `json:"eventType"`
	EventData monnifyEventData `json:"eventData"`
}

func (s *Server) processWebhookEvent(ctx context.Context, eventID string) error {
	var raw []byte
	var eventType string
	err := s.db.QueryRow(ctx,
		`SELECT payload, event_type FROM webhook_events WHERE id = $1`, eventID).Scan(&raw, &eventType)
	if err != nil {
		return err
	}

	var event monnifyEvent
	if err := json.Unmarshal(raw, &event); err != nil {
		return err
	}
	if event.EventType == "" {
		event.EventType = eventType
	}

	switch strings.ToUpper(event.EventType) {
	case "SUCCESSFUL_TRANSACTION":
		return s.processSalaryWebhook(ctx, event, eventID)
	case "SUCCESSFUL_DISBURSEMENT", "FAILED_DISBURSEMENT", "REVERSED_DISBURSEMENT":
		return s.processDisbursementWebhook(ctx, event)
	default:
		return nil
	}
}

func (s *Server) processSalaryWebhook(ctx context.Context, event monnifyEvent, eventID string) error {
	status := strings.ToUpper(strings.TrimSpace(event.EventData.PaymentStatus))
	if status != "" && status != "PAID" && status != "SUCCESSFUL" {
		return nil
	}

	amount, err := parseKobo(event.EventData.AmountPaid)
	if err != nil || amount <= 0 {
		return errors.New("salary webhook has no usable amount")
	}

	// Confirm with the provider in production. Sandbox webhooks are trusted so
	// the test flow can be simulated without a real collection.
	if s.cfg.IsProduction() && s.monnify != nil && s.monnify.Configured() {
		reference := event.EventData.TransactionReference
		if reference == "" {
			reference = event.EventData.PaymentReference
		}
		if reference != "" {
			transaction, err := s.monnify.VerifyTransaction(ctx, reference)
			if err != nil {
				return err
			}
			if verified, err := parseKobo(transaction.AmountPaid); err == nil && verified > 0 {
				amount = verified
			}
		}
	}

	var userID, accountNumber string
	err = s.db.QueryRow(ctx, `
		SELECT user_id::text, account_number
		FROM salary_accounts
		WHERE account_reference = $1 OR account_number = $2
		ORDER BY (account_reference = $1) DESC
		LIMIT 1`, event.EventData.AccountReference, event.EventData.DestinationAccountInformation.AccountNumber).
		Scan(&userID, &accountNumber)
	if errors.Is(err, pgx.ErrNoRows) {
		s.log.Warn("salary webhook has no matching account",
			"account_reference", event.EventData.AccountReference,
			"account_number", event.EventData.DestinationAccountInformation.AccountNumber)
		return nil
	}
	if err != nil {
		return err
	}

	providerReference := event.EventData.TransactionReference
	if providerReference == "" {
		providerReference = event.EventData.PaymentReference
	}
	if providerReference == "" {
		providerReference = "salary-" + event.EventData.AccountReference + "-" + time.Now().UTC().Format(time.RFC3339Nano)
	}
	paidAt := parseProviderTime(event.EventData.PaidOn)
	narration := event.EventData.Narration
	if narration == "" {
		narration = "Salary received"
	}

	paymentID, err := s.creditSalary(ctx, userID, amount, paidAt, providerReference,
		event.EventData.Customer.Name, "", narration, accountNumber, eventID)
	if err != nil {
		return err
	}

	_, err = s.ensureSplitRun(ctx, paymentID, "automatic")
	if errors.Is(err, errNoActiveRules) || errors.Is(err, errNoSalaryFunds) {
		s.log.Info("salary credited without a split run", "payment_id", paymentID, "reason", err)
		return nil
	}
	return err
}

func (s *Server) processDisbursementWebhook(ctx context.Context, event monnifyEvent) error {
	reference := event.EventData.Reference
	if reference == "" {
		reference = event.EventData.TransactionReference
	}
	if reference == "" {
		reference = event.EventData.PaymentReference
	}
	if reference == "" {
		return nil
	}
	status := event.EventData.Status
	if status == "" {
		status = event.EventData.PaymentStatus
	}
	message := event.EventData.Narration
	if message == "" {
		message = event.EventType
	}

	var transferID string
	err := s.db.QueryRow(ctx, `SELECT id::text FROM transfers WHERE reference = $1`, reference).Scan(&transferID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	return s.applyTransferResult(ctx, transferID, reference, status, message)
}

func parseProviderTime(value string) time.Time {
	layouts := []string{time.RFC3339Nano, time.RFC3339, "2006-01-02T15:04:05", "2006-01-02 15:04:05"}
	for _, layout := range layouts {
		if parsed, err := time.Parse(layout, value); err == nil {
			return parsed.UTC()
		}
	}
	return time.Now().UTC()
}

// ---------------------------------------------------------------------------
// Transfers
// ---------------------------------------------------------------------------

func (s *Server) processQueuedTransfers(ctx context.Context) {
	if s.monnify == nil || !s.monnify.Configured() || s.cfg.MonnifyWalletAccount == "" {
		return
	}
	for i := 0; i < 3; i++ {
		var id string
		err := s.db.QueryRow(ctx, `
			UPDATE transfers
			SET status = 'processing', attempts = attempts + 1, last_checked_at = now(), updated_at = now()
			WHERE id = (
				SELECT id FROM transfers
				WHERE status = 'queued' AND attempts < 12
				ORDER BY created_at
				LIMIT 1
				FOR UPDATE SKIP LOCKED
			)
			RETURNING id::text`).Scan(&id)
		if errors.Is(err, pgx.ErrNoRows) {
			return
		}
		if err != nil {
			s.log.Error("claim transfer failed", "error", err)
			return
		}
		if err := s.initiateTransfer(ctx, id); err != nil {
			s.log.Error("initiate transfer failed", "transfer_id", id, "error", err)
		}
	}
}

func (s *Server) initiateTransfer(ctx context.Context, transferID string) error {
	if s.monnify == nil || !s.monnify.Configured() || s.cfg.MonnifyWalletAccount == "" {
		_, err := s.db.Exec(ctx,
			`UPDATE transfers SET status = 'queued', last_error = $2, updated_at = now() WHERE id = $1`,
			transferID, "Monnify wallet account is not configured")
		return err
	}

	var reference, accountNumber, accountName, bankCode, narration string
	var amount int64
	err := s.db.QueryRow(ctx, `
		SELECT reference, amount, bank_code, account_number, account_name, COALESCE(narration, '')
		FROM transfers WHERE id = $1`, transferID).
		Scan(&reference, &amount, &bankCode, &accountNumber, &accountName, &narration)
	if err != nil {
		return err
	}

	out, err := s.monnify.InitiateTransfer(ctx, monnify.TransferRequest{
		Amount:                   monnify.Money(amount),
		Reference:                reference,
		Narration:                narration,
		DestinationBankCode:      bankCode,
		DestinationAccountNumber: accountNumber,
		DestinationAccountName:   accountName,
		SourceAccountNumber:      s.cfg.MonnifyWalletAccount,
	})
	if err != nil {
		var apiErr *monnify.APIError
		if errors.As(err, &apiErr) && apiErr.StatusCode >= 400 && apiErr.StatusCode < 500 && apiErr.StatusCode != 429 {
			message := apiErr.Message
			if message == "" {
				message = apiErr.Code
			}
			return s.applyTransferResult(ctx, transferID, reference, "FAILED", message)
		}
		_, _ = s.db.Exec(ctx, `
			UPDATE transfers
			SET status = 'processing', last_error = $2, last_checked_at = now(), updated_at = now()
			WHERE id = $1`, transferID, err.Error())
		return nil
	}

	providerReference := out.TransactionReference
	if providerReference == "" {
		providerReference = out.Reference
	}
	status := normalizeProviderTransferStatus(out.Status)
	if status == "" {
		status = normalizeProviderTransferStatus(out.TransactionDescription)
	}
	message := out.Message
	if strings.EqualFold(out.Status, "PENDING_AUTHORIZATION") && message == "" {
		message = "Waiting for OTP authorization"
	}
	return s.applyTransferResult(ctx, transferID, providerReference, status, message)
}

func (s *Server) reconcileTransfers(ctx context.Context) {
	rows, err := s.db.Query(ctx, `
		SELECT id::text FROM transfers
		WHERE status = 'processing'
		  AND (last_checked_at IS NULL OR last_checked_at < now() - interval '30 seconds')
		  AND attempts < 20
		ORDER BY created_at
		LIMIT 5`)
	if err != nil {
		s.log.Error("list transfers to reconcile failed", "error", err)
		return
	}
	ids := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err == nil {
			ids = append(ids, id)
		}
	}
	rows.Close()

	for _, id := range ids {
		var reference string
		if err := s.db.QueryRow(ctx, `SELECT reference FROM transfers WHERE id = $1`, id).Scan(&reference); err != nil {
			continue
		}
		if s.monnify == nil || !s.monnify.Configured() {
			return
		}
		out, err := s.monnify.TransferStatus(ctx, reference)
		if err != nil {
			_, _ = s.db.Exec(ctx, `
				UPDATE transfers SET last_error = $2, last_checked_at = now(), attempts = attempts + 1, updated_at = now()
				WHERE id = $1`, id, err.Error())
			continue
		}
		status := normalizeProviderTransferStatus(out.Status)
		if status == "" {
			status = normalizeProviderTransferStatus(out.TransactionDescription)
		}
		providerReference := out.TransactionReference
		if providerReference == "" {
			providerReference = reference
		}
		if strings.EqualFold(out.Status, "PENDING_AUTHORIZATION") && out.Message == "" {
			out.Message = "Waiting for OTP authorization"
		}
		if err := s.applyTransferResult(ctx, id, providerReference, status, out.Message); err != nil {
			s.log.Error("apply transfer result failed", "transfer_id", id, "error", err)
		}
	}
}

func normalizeProviderTransferStatus(status string) string {
	switch strings.ToUpper(strings.TrimSpace(status)) {
	case "SUCCESS", "SUCCESSFUL", "COMPLETED", "PAID":
		return "successful"
	case "FAILED", "FAILURE", "DECLINED", "EXPIRED", "CANCELLED", "CANCELED":
		return "failed"
	case "REVERSED", "REVERSAL":
		return "reversed"
	case "PENDING", "PENDING_AUTHORIZATION", "PROCESSING", "INITIATED", "QUEUED", "AWAITING_AUTHORIZATION":
		return "processing"
	default:
		return ""
	}
}

// applyTransferResult moves a transfer to a provider status and posts the
// matching ledger transaction exactly once.
func (s *Server) applyTransferResult(ctx context.Context, transferID, providerReference, providerStatus, message string) error {
	target := normalizeProviderTransferStatus(providerStatus)

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var current, reference, userID, runItemID, runID, destName string
	var amount int64
	err = tx.QueryRow(ctx, `
		SELECT t.status, t.reference, t.user_id::text, t.run_item_id::text, t.amount, i.run_id::text, i.destination_name
		FROM transfers t
		JOIN split_run_items i ON i.id = t.run_item_id
		WHERE t.id = $1
		FOR UPDATE OF t`, transferID).
		Scan(&current, &reference, &userID, &runItemID, &amount, &runID, &destName)
	if err != nil {
		return err
	}

	if providerReference != "" {
		reference = providerReference
	}

	if target == "" || target == "processing" {
		_, err = tx.Exec(ctx, `
			UPDATE transfers
			SET status = 'processing', provider_reference = COALESCE($2, provider_reference),
			    last_error = $3, last_checked_at = now(), updated_at = now()
			WHERE id = $1`, transferID, nullableText(providerReference), nullableText(message))
		if err != nil {
			return err
		}
		return tx.Commit(ctx)
	}

	// Final states do not move backwards. Only a successful payout can be
	// reversed; a failed or reversed transfer is final.
	if current == "reversed" || current == "failed" {
		return tx.Commit(ctx)
	}
	if current == "successful" && target != "reversed" {
		return tx.Commit(ctx)
	}

	salaryAccountID, pendingPayoutID, err := ledger.EnsureUserAccountsTx(ctx, tx, userID, "Salary account")
	if err != nil {
		return err
	}

	switch target {
	case "successful":
		ledgerTx, err := ledger.PostTx(ctx, tx, "transfer-success-"+transferID, "transfer-success:"+transferID,
			"transfer_succeeded", "Transfer completed", []ledger.Entry{
				{AccountID: pendingPayoutID, Amount: amount},
				{AccountID: clearingAccountID, Amount: -amount},
			})
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			UPDATE ledger_transactions SET split_run_item_id = $1, transfer_id = $2 WHERE id = $3`,
			runItemID, transferID, ledgerTx); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			UPDATE transfers
			SET status = 'successful', provider_reference = $2, last_error = NULL,
			    completed_at = now(), last_checked_at = now(), updated_at = now()
			WHERE id = $1`, transferID, nullableText(reference)); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			UPDATE split_run_items SET status = 'succeeded', reason = NULL WHERE id = $1`, runItemID); err != nil {
			return err
		}

	case "failed":
		ledgerTx, err := ledger.PostTx(ctx, tx, "transfer-failed-"+transferID, "transfer-failed:"+transferID,
			"transfer_failed", "Transfer failed", []ledger.Entry{
				{AccountID: pendingPayoutID, Amount: amount},
				{AccountID: salaryAccountID, Amount: -amount},
			})
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			UPDATE ledger_transactions SET split_run_item_id = $1, transfer_id = $2 WHERE id = $3`,
			runItemID, transferID, ledgerTx); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			UPDATE transfers
			SET status = 'failed', provider_reference = COALESCE($2, provider_reference), last_error = $3,
			    completed_at = now(), last_checked_at = now(), updated_at = now()
			WHERE id = $1`, transferID, nullableText(providerReference), nullableText(message)); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			UPDATE split_run_items SET status = 'failed', reason = $2 WHERE id = $1`,
			runItemID, nullableText(message)); err != nil {
			return err
		}

	case "reversed":
		// A reversed successful payout returns the provider's money to clearing,
		// then refunds the salary account.
		ledgerTx, err := ledger.PostTx(ctx, tx, "transfer-reversed-"+transferID, "transfer-reversed:"+transferID,
			"transfer_reversed", "Transfer reversed", []ledger.Entry{
				{AccountID: clearingAccountID, Amount: amount},
				{AccountID: salaryAccountID, Amount: -amount},
			})
		if err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			UPDATE ledger_transactions SET split_run_item_id = $1, transfer_id = $2 WHERE id = $3`,
			runItemID, transferID, ledgerTx); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			UPDATE transfers
			SET status = 'reversed', provider_reference = COALESCE($2, provider_reference), last_error = $3,
			    completed_at = now(), last_checked_at = now(), updated_at = now()
			WHERE id = $1`, transferID, nullableText(providerReference), nullableText(message)); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			UPDATE split_run_items SET status = 'failed', reason = 'reversed by provider' WHERE id = $1`, runItemID); err != nil {
			return err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return err
	}
	amountText := money.String(amount)
	switch target {
	case "successful":
		s.notifyUser(ctx, userID,
			"transfer-succeeded:"+transferID,
			"transfer_succeeded",
			"Payout sent to "+destName,
			fmt.Sprintf("%s was sent to %s.", amountText, destName),
			"PaySplit payout receipt: "+destName,
			fmt.Sprintf("Your payout of %s to %s succeeded (reference %s).", amountText, destName, reference),
		)
	case "failed":
		s.notifyUser(ctx, userID,
			"transfer-failed:"+transferID,
			"transfer_failed",
			"Payout failed: "+destName,
			fmt.Sprintf("%s to %s failed and was returned to your salary account.", amountText, destName),
			"PaySplit payout failed: "+destName,
			fmt.Sprintf("Your payout of %s to %s failed (%s). The funds were returned to your salary account.", amountText, destName, message),
		)
	case "reversed":
		s.notifyUser(ctx, userID,
			"transfer-reversed:"+transferID,
			"transfer_reversed",
			"Payout reversed: "+destName,
			fmt.Sprintf("%s to %s was reversed and credited back to your salary account.", amountText, destName),
			"PaySplit payout reversed: "+destName,
			fmt.Sprintf("Your payout of %s to %s was reversed and returned to your salary account.", amountText, destName),
		)
	}
	return s.recalcRunStatus(ctx, runID)
}
