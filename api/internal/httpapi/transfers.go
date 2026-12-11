package httpapi

import (
	"errors"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"paysplit/api/internal/ledger"
	"paysplit/api/internal/monnify"
)

type authorizeTransferPayload struct {
	OTP string `json:"otp"`
}

func (s *Server) transferForUser(r *http.Request, transferID, userID string) (reference, status, runID string, err error) {
	err = s.db.QueryRow(r.Context(), `
		SELECT t.reference, t.status, i.run_id::text
		FROM transfers t
		JOIN split_run_items i ON i.id = t.run_item_id
		JOIN split_runs r ON r.id = i.run_id
		WHERE t.id = $1 AND r.user_id = $2`, transferID, userID).Scan(&reference, &status, &runID)
	return
}

func (s *Server) authorizeTransfer(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	transferID := chi.URLParam(r, "id")
	if !isUUID(transferID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid transfer id.", nil)
		return
	}
	var req authorizeTransferPayload
	if !decodeJSON(w, r, &req) {
		return
	}
	otp := strings.TrimSpace(req.OTP)
	if len(otp) < 4 || len(otp) > 8 {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter the OTP sent by Monnify.", map[string]string{"otp": "Enter the OTP sent by Monnify."})
		return
	}

	reference, status, runID, err := s.transferForUser(r, transferID, user.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Transfer not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "transfer lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not authorize the transfer.", nil)
		return
	}
	if status == "successful" || status == "failed" || status == "reversed" {
		Error(w, r, http.StatusConflict, "already_resolved", "This transfer is already final.", nil)
		return
	}
	if s.monnify == nil || !s.monnify.Configured() {
		Error(w, r, http.StatusServiceUnavailable, "provider_unavailable", "Transfers are not available yet.", nil)
		return
	}

	out, err := s.monnify.AuthorizeTransfer(r.Context(), reference, otp)
	if err != nil {
		var apiErr *monnify.APIError
		if errors.As(err, &apiErr) {
			message := apiErr.Message
			if message == "" {
				message = apiErr.Code
			}
			if message == "" {
				message = "Monnify rejected the OTP."
			}
			Error(w, r, http.StatusUnprocessableEntity, "otp_rejected", message, nil)
			return
		}
		s.log.Error("authorize transfer failed", "transfer_id", transferID, "error", err)
		Error(w, r, http.StatusBadGateway, "provider_error", "Could not reach Monnify. Try again.", nil)
		return
	}

	if err := s.applyTransferResult(r.Context(), transferID, out.TransactionReference, out.Status, out.Message); err != nil {
		s.logRequestError(r, err, "apply authorized transfer failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "The OTP was accepted but the transfer could not be updated.", nil)
		return
	}

	run, err := s.loadRun(r.Context(), runID)
	if err != nil {
		s.logRequestError(r, err, "load run after authorize failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the run.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"split_run": run})
}

// retryTransfer re-queues a failed payout with a fresh provider reference and
// reserves the funds again, so the user can run the payout a second time.
func (s *Server) retryTransfer(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	transferID := chi.URLParam(r, "id")
	if !isUUID(transferID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid transfer id.", nil)
		return
	}

	ctx := r.Context()
	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.logRequestError(r, err, "begin retry failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not retry the transfer.", nil)
		return
	}
	defer tx.Rollback(ctx)

	var status, runItemID, runID, transferUserID string
	var amount int64
	err = tx.QueryRow(ctx, `
		SELECT t.status, t.run_item_id::text, t.user_id::text, t.amount, i.run_id::text
		FROM transfers t
		JOIN split_run_items i ON i.id = t.run_item_id
		WHERE t.id = $1
		FOR UPDATE OF t`, transferID).Scan(&status, &runItemID, &transferUserID, &amount, &runID)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Transfer not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "retry transfer lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not retry the transfer.", nil)
		return
	}
	if transferUserID != user.ID {
		Error(w, r, http.StatusNotFound, "not_found", "Transfer not found.", nil)
		return
	}
	if status != "failed" && status != "reversed" {
		Error(w, r, http.StatusConflict, "not_retryable", "Only failed payouts can be retried.", nil)
		return
	}

	newReference := strings.ReplaceAll(ledger.NewReference("PS"), "-", "")[:24]

	salaryAccountID, pendingPayoutID, err := ledger.EnsureUserAccountsTx(ctx, tx, transferUserID, "Salary account")
	if err != nil {
		s.logRequestError(r, err, "retry ensure accounts failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not retry the transfer.", nil)
		return
	}
	ledgerTx, err := ledger.PostTx(ctx, tx, "transfer-start-"+newReference, "transfer-start:"+newReference,
		"transfer_started", "Payout retry", []ledger.Entry{
			{AccountID: salaryAccountID, Amount: amount},
			{AccountID: pendingPayoutID, Amount: -amount},
		})
	if err != nil {
		s.logRequestError(r, err, "retry ledger failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not retry the transfer.", nil)
		return
	}
	if _, err := tx.Exec(ctx, `
		UPDATE ledger_transactions SET split_run_item_id = $1, transfer_id = $2 WHERE id = $3`,
		runItemID, transferID, ledgerTx); err != nil {
		s.logRequestError(r, err, "retry ledger link failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not retry the transfer.", nil)
		return
	}

	if _, err := tx.Exec(ctx, `
		UPDATE transfers
		SET reference = $2, status = 'queued', attempts = 0, last_error = NULL,
		    provider_reference = NULL, completed_at = NULL, last_checked_at = now(), updated_at = now()
		WHERE id = $1`, transferID, newReference); err != nil {
		s.logRequestError(r, err, "retry transfer update failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not retry the transfer.", nil)
		return
	}
	if _, err := tx.Exec(ctx, `
		UPDATE split_run_items SET status = 'pending', reason = NULL WHERE id = $1`, runItemID); err != nil {
		s.logRequestError(r, err, "retry item update failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not retry the transfer.", nil)
		return
	}

	if err := tx.Commit(ctx); err != nil {
		s.logRequestError(r, err, "retry commit failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not retry the transfer.", nil)
		return
	}
	if err := s.recalcRunStatus(ctx, runID); err != nil {
		s.logRequestError(r, err, "retry recalc failed")
	}

	run, err := s.loadRun(ctx, runID)
	if err != nil {
		s.logRequestError(r, err, "retry load run failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the run.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"split_run": run})
}

func (s *Server) resendTransferOTP(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	transferID := chi.URLParam(r, "id")
	if !isUUID(transferID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid transfer id.", nil)
		return
	}
	reference, status, _, err := s.transferForUser(r, transferID, user.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Transfer not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "transfer lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not resend the OTP.", nil)
		return
	}
	if status == "successful" || status == "failed" || status == "reversed" {
		Error(w, r, http.StatusConflict, "already_resolved", "This transfer is already final.", nil)
		return
	}
	if s.monnify == nil || !s.monnify.Configured() {
		Error(w, r, http.StatusServiceUnavailable, "provider_unavailable", "Transfers are not available yet.", nil)
		return
	}
	if err := s.monnify.ResendOTP(r.Context(), reference); err != nil {
		s.log.Error("resend transfer otp failed", "transfer_id", transferID, "error", err)
		Error(w, r, http.StatusBadGateway, "provider_error", "Could not resend the OTP.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"resent": true})
}
