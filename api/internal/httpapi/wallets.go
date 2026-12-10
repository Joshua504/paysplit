package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"

	"paysplit/api/internal/ledger"
)

var walletCategories = map[string]bool{
	"savings": true, "emergency": true, "rent": true, "bills": true,
	"education": true, "travel": true, "investment": true, "other": true,
}

type walletPayload struct {
	Name         string  `json:"name"`
	Category     string  `json:"category"`
	TargetAmount *int64  `json:"target_amount"`
	Description  *string `json:"description"`
}

type walletUpdatePayload struct {
	Name         *string `json:"name"`
	Category     *string `json:"category"`
	TargetAmount *int64  `json:"target_amount"`
	Description  *string `json:"description"`
}

type walletResponse struct {
	ID           string    `json:"id"`
	Name         string    `json:"name"`
	Category     string    `json:"category"`
	TargetAmount *int64    `json:"target_amount"`
	Description  *string   `json:"description"`
	Balance      int64     `json:"balance"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

func (s *Server) listWallets(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	rows, err := s.db.Query(r.Context(), `
		SELECT id::text, name, category, target_amount, description, created_at, updated_at
		FROM wallets
		WHERE user_id = $1 AND deleted_at IS NULL
		ORDER BY created_at`, user.ID)
	if err != nil {
		s.logRequestError(r, err, "list wallets failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your wallets.", nil)
		return
	}
	defer rows.Close()

	wallets := []walletResponse{}
	for rows.Next() {
		var wallet walletResponse
		if err := rows.Scan(&wallet.ID, &wallet.Name, &wallet.Category, &wallet.TargetAmount,
			&wallet.Description, &wallet.CreatedAt, &wallet.UpdatedAt); err != nil {
			s.logRequestError(r, err, "scan wallet failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your wallets.", nil)
			return
		}
		wallet.Balance, err = s.walletBalance(r.Context(), wallet.ID)
		if err != nil {
			s.logRequestError(r, err, "wallet balance failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your wallets.", nil)
			return
		}
		wallets = append(wallets, wallet)
	}
	if err := rows.Err(); err != nil {
		s.logRequestError(r, err, "wallet rows failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your wallets.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"wallets": wallets})
}

func (s *Server) createWallet(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	var req walletPayload
	if !decodeJSON(w, r, &req) {
		return
	}
	name := strings.TrimSpace(req.Name)
	category := strings.ToLower(strings.TrimSpace(req.Category))
	if name == "" || len([]rune(name)) > 80 {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a wallet name.", map[string]string{"name": "Enter a wallet name."})
		return
	}
	if !walletCategories[category] {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Choose a valid category.", map[string]string{"category": "Choose a valid category."})
		return
	}
	if req.TargetAmount != nil && *req.TargetAmount <= 0 {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Target must be greater than zero.", map[string]string{"target_amount": "Target must be greater than zero."})
		return
	}
	if req.Description != nil && len([]rune(*req.Description)) > 500 {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Description is too long.", map[string]string{"description": "Description is too long."})
		return
	}

	ctx := r.Context()
	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.logRequestError(r, err, "begin wallet failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create the wallet.", nil)
		return
	}
	defer tx.Rollback(ctx)

	var id string
	err = tx.QueryRow(ctx, `
		INSERT INTO wallets (user_id, name, category, target_amount, description)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id::text`,
		user.ID, name, category, req.TargetAmount, req.Description).Scan(&id)
	if err != nil {
		if isUniqueViolation(err) {
			Error(w, r, http.StatusConflict, "wallet_name_taken", "You already have a wallet with this name.", map[string]string{"name": "Choose a different name."})
			return
		}
		s.logRequestError(r, err, "insert wallet failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create the wallet.", nil)
		return
	}
	if _, err := ledger.EnsureWalletAccountTx(ctx, tx, id, user.ID, name); err != nil {
		s.logRequestError(r, err, "ensure wallet account failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create the wallet.", nil)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		s.logRequestError(r, err, "commit wallet failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create the wallet.", nil)
		return
	}

	JSON(w, r, http.StatusCreated, map[string]any{"wallet": walletResponse{
		ID: id, Name: name, Category: category, TargetAmount: req.TargetAmount, Description: req.Description,
		Balance: 0, CreatedAt: time.Now().UTC(), UpdatedAt: time.Now().UTC(),
	}})
}

func (s *Server) getWallet(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	walletID := chi.URLParam(r, "id")
	if !isUUID(walletID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid wallet id.", nil)
		return
	}
	var wallet walletResponse
	err := s.db.QueryRow(r.Context(), `
		SELECT id::text, name, category, target_amount, description, created_at, updated_at
		FROM wallets WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
		walletID, user.ID).
		Scan(&wallet.ID, &wallet.Name, &wallet.Category, &wallet.TargetAmount,
			&wallet.Description, &wallet.CreatedAt, &wallet.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Wallet not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "get wallet failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the wallet.", nil)
		return
	}
	wallet.Balance, err = s.walletBalance(r.Context(), wallet.ID)
	if err != nil {
		s.logRequestError(r, err, "wallet balance failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the wallet.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"wallet": wallet})
}

func (s *Server) updateWallet(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	walletID := chi.URLParam(r, "id")
	if !isUUID(walletID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid wallet id.", nil)
		return
	}
	var req walletUpdatePayload
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.Name != nil && (strings.TrimSpace(*req.Name) == "" || len([]rune(*req.Name)) > 80) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a valid wallet name.", map[string]string{"name": "Enter a valid wallet name."})
		return
	}
	var categoryPtr *string
	if req.Category != nil {
		if !walletCategories[strings.ToLower(strings.TrimSpace(*req.Category))] {
			Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Choose a valid category.", map[string]string{"category": "Choose a valid category."})
			return
		}
		v := strings.ToLower(strings.TrimSpace(*req.Category))
		categoryPtr = &v
	}
	if req.TargetAmount != nil && *req.TargetAmount <= 0 {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Target must be greater than zero.", map[string]string{"target_amount": "Target must be greater than zero."})
		return
	}

	var wallet walletResponse
	err := s.db.QueryRow(r.Context(), `
		UPDATE wallets
		SET name = COALESCE($3, name),
		    category = COALESCE($4, category),
		    target_amount = COALESCE($5, target_amount),
		    description = COALESCE($6, description)
		WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
		RETURNING id::text, name, category, target_amount, description, created_at, updated_at`,
		walletID, user.ID, req.Name, categoryPtr, req.TargetAmount, req.Description).
		Scan(&wallet.ID, &wallet.Name, &wallet.Category, &wallet.TargetAmount,
			&wallet.Description, &wallet.CreatedAt, &wallet.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Wallet not found.", nil)
		return
	}
	if err != nil {
		if isUniqueViolation(err) {
			Error(w, r, http.StatusConflict, "wallet_name_taken", "You already have a wallet with this name.", map[string]string{"name": "Choose a different name."})
			return
		}
		s.logRequestError(r, err, "update wallet failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update the wallet.", nil)
		return
	}
	wallet.Balance, err = s.walletBalance(r.Context(), wallet.ID)
	if err != nil {
		s.logRequestError(r, err, "wallet balance failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update the wallet.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"wallet": wallet})
}

func (s *Server) deleteWallet(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	walletID := chi.URLParam(r, "id")
	if !isUUID(walletID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid wallet id.", nil)
		return
	}

	balance, err := s.walletBalance(r.Context(), walletID)
	if err != nil {
		s.logRequestError(r, err, "wallet balance failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not delete the wallet.", nil)
		return
	}
	if balance != 0 {
		Error(w, r, http.StatusConflict, "wallet_not_empty", "Move the balance out before deleting this wallet.", nil)
		return
	}
	var ruleRefs int
	if err := s.db.QueryRow(r.Context(),
		`SELECT COUNT(*) FROM split_rules WHERE wallet_id = $1 AND deleted_at IS NULL`, walletID).Scan(&ruleRefs); err != nil {
		s.logRequestError(r, err, "wallet rule check failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not delete the wallet.", nil)
		return
	}
	if ruleRefs > 0 {
		Error(w, r, http.StatusConflict, "wallet_in_use", "Delete the rules linked to this wallet first.", nil)
		return
	}

	tag, err := s.db.Exec(r.Context(),
		`UPDATE wallets SET deleted_at = now() WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`, walletID, user.ID)
	if err != nil {
		s.logRequestError(r, err, "delete wallet failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not delete the wallet.", nil)
		return
	}
	if tag.RowsAffected() == 0 {
		Error(w, r, http.StatusNotFound, "not_found", "Wallet not found.", nil)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

type moveWalletPayload struct {
	Amount int64 `json:"amount"`
}

func (s *Server) moveWalletToSalary(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	walletID := chi.URLParam(r, "id")
	if !isUUID(walletID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid wallet id.", nil)
		return
	}
	idempotencyKey := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if idempotencyKey == "" {
		Error(w, r, http.StatusBadRequest, "idempotency_required", "An Idempotency-Key header is required for money movement.", nil)
		return
	}
	var req moveWalletPayload
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.Amount <= 0 {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter an amount greater than zero.", map[string]string{"amount": "Enter an amount greater than zero."})
		return
	}

	ctx := r.Context()
	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.logRequestError(r, err, "begin move failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not move the funds.", nil)
		return
	}
	defer tx.Rollback(ctx)

	var walletAccountID, salaryAccountID string
	err = tx.QueryRow(ctx,
		`SELECT id::text FROM ledger_accounts WHERE wallet_id = $1 AND type = 'wallet'`, walletID).Scan(&walletAccountID)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Wallet not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "wallet account lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not move the funds.", nil)
		return
	}
	salaryAccountID, _, err = ledger.EnsureUserAccountsTx(ctx, tx, user.ID, "Salary account")
	if err != nil {
		s.logRequestError(r, err, "ensure salary account failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not move the funds.", nil)
		return
	}

	balance, err := ledger.Balance(ctx, tx, walletAccountID, true)
	if err != nil {
		s.logRequestError(r, err, "wallet balance failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not move the funds.", nil)
		return
	}
	if balance < req.Amount {
		Error(w, r, http.StatusConflict, "insufficient_funds", "This wallet does not have enough funds.", nil)
		return
	}

	reference := ledger.NewReference("w2s")
	if _, err := ledger.PostTx(ctx, tx, reference, idempotencyKey, "wallet_to_salary",
		"Move from wallet to salary account",
		[]ledger.Entry{
			{AccountID: walletAccountID, Amount: req.Amount},
			{AccountID: salaryAccountID, Amount: -req.Amount},
		}); err != nil {
		s.logRequestError(r, err, "post move failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not move the funds.", nil)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		s.logRequestError(r, err, "commit move failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not move the funds.", nil)
		return
	}

	newBalance, _ := ledger.Balance(ctx, s.db, walletAccountID, true)
	salaryBalance, _ := ledger.Balance(ctx, s.db, salaryAccountID, true)
	JSON(w, r, http.StatusOK, map[string]any{
		"wallet_balance": newBalance,
		"salary_balance": salaryBalance,
		"moved":          req.Amount,
	})
}

// walletBalance resolves a wallet's ledger balance by wallet id.
func (s *Server) walletBalance(ctx context.Context, walletID string) (int64, error) {
	var accountID string
	err := s.db.QueryRow(ctx,
		`SELECT id::text FROM ledger_accounts WHERE wallet_id = $1 AND type = 'wallet'`, walletID).Scan(&accountID)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	return ledger.Balance(ctx, s.db, accountID, true)
}
