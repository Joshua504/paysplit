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
	AccentColor  string  `json:"accent_color"`
}

type walletUpdatePayload struct {
	Name         *string `json:"name"`
	Category     *string `json:"category"`
	TargetAmount *int64  `json:"target_amount"`
	Description  *string `json:"description"`
	AccentColor  *string `json:"accent_color"`
	ClearTarget  bool    `json:"clear_target"`
}

type walletResponse struct {
	ID             string      `json:"id"`
	Name           string      `json:"name"`
	Category       string      `json:"category"`
	TargetAmount   *int64      `json:"target_amount"`
	Description    *string     `json:"description"`
	AccentColor    string      `json:"accent_color"`
	Balance        int64       `json:"balance"`
	TotalAllocated int64       `json:"total_allocated"`
	TotalMovedBack int64       `json:"total_moved_back"`
	LinkedRule     *walletRule `json:"linked_rule,omitempty"`
	CreatedAt      time.Time   `json:"created_at"`
	UpdatedAt      time.Time   `json:"updated_at"`
}

type walletRule struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Method string `json:"method"`
	Value  int64  `json:"value"`
	Status string `json:"status"`
}

var walletAccents = map[string]bool{
	"green": true, "orange": true, "purple": true, "blue": true, "gold": true, "red": true,
}

func normalizeAccent(value string) string {
	value = strings.ToLower(strings.TrimSpace(value))
	if !walletAccents[value] {
		return "green"
	}
	return value
}

func (s *Server) listWallets(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	rows, err := s.db.Query(r.Context(), `
		SELECT id::text, name, category, target_amount, description, accent_color, created_at, updated_at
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
			&wallet.Description, &wallet.AccentColor, &wallet.CreatedAt, &wallet.UpdatedAt); err != nil {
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
	accent := normalizeAccent(req.AccentColor)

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
		INSERT INTO wallets (user_id, name, category, target_amount, description, accent_color)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id::text`,
		user.ID, name, category, req.TargetAmount, req.Description, accent).Scan(&id)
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
		AccentColor: accent, Balance: 0, CreatedAt: time.Now().UTC(), UpdatedAt: time.Now().UTC(),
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
		SELECT id::text, name, category, target_amount, description, accent_color, created_at, updated_at
		FROM wallets WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
		walletID, user.ID).
		Scan(&wallet.ID, &wallet.Name, &wallet.Category, &wallet.TargetAmount,
			&wallet.Description, &wallet.AccentColor, &wallet.CreatedAt, &wallet.UpdatedAt)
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
	s.fillWalletDetail(r.Context(), &wallet)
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
	var accentPtr *string
	if req.AccentColor != nil {
		accent := normalizeAccent(*req.AccentColor)
		accentPtr = &accent
	}

	var wallet walletResponse
	err := s.db.QueryRow(r.Context(), `
		UPDATE wallets
		SET name = COALESCE($3, name),
		    category = COALESCE($4, category),
		    target_amount = CASE WHEN $8 THEN NULL ELSE COALESCE($5, target_amount) END,
		    description = COALESCE($6, description),
		    accent_color = COALESCE($7, accent_color)
		WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
		RETURNING id::text, name, category, target_amount, description, accent_color, created_at, updated_at`,
		walletID, user.ID, req.Name, categoryPtr, req.TargetAmount, req.Description, accentPtr, req.ClearTarget).
		Scan(&wallet.ID, &wallet.Name, &wallet.Category, &wallet.TargetAmount,
			&wallet.Description, &wallet.AccentColor, &wallet.CreatedAt, &wallet.UpdatedAt)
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
	s.writeAudit(ctx, r, "user", user.ID, "wallet_move_to_salary", "wallet", walletID, map[string]any{
		"amount": req.Amount, "reference": reference,
	})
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

// fillWalletDetail adds allocation totals and the linked rule to a wallet.
func (s *Server) fillWalletDetail(ctx context.Context, wallet *walletResponse) {
	var accountID string
	err := s.db.QueryRow(ctx,
		`SELECT id::text FROM ledger_accounts WHERE wallet_id = $1 AND type = 'wallet'`, wallet.ID).Scan(&accountID)
	if err == nil {
		_ = s.db.QueryRow(ctx, `
			SELECT COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0),
			       COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0)
			FROM ledger_entries WHERE account_id = $1`, accountID).
			Scan(&wallet.TotalAllocated, &wallet.TotalMovedBack)
	}

	var rule walletRule
	err = s.db.QueryRow(ctx, `
		SELECT id::text, name, method, value, status
		FROM split_rules
		WHERE wallet_id = $1 AND deleted_at IS NULL
		ORDER BY created_at DESC LIMIT 1`, wallet.ID).
		Scan(&rule.ID, &rule.Name, &rule.Method, &rule.Value, &rule.Status)
	if err == nil {
		wallet.LinkedRule = &rule
	}
}

type walletActivityItem struct {
	ID          string    `json:"id"`
	Reference   string    `json:"reference"`
	Type        string    `json:"type"`
	Description string    `json:"description"`
	Amount      int64     `json:"amount"`
	CreatedAt   time.Time `json:"created_at"`
}

func (s *Server) walletActivity(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	walletID := chi.URLParam(r, "id")
	if !isUUID(walletID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid wallet id.", nil)
		return
	}
	var owns bool
	err := s.db.QueryRow(r.Context(),
		`SELECT EXISTS(SELECT 1 FROM wallets WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL)`,
		walletID, user.ID).Scan(&owns)
	if err != nil {
		s.logRequestError(r, err, "wallet activity ownership failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load wallet activity.", nil)
		return
	}
	if !owns {
		Error(w, r, http.StatusNotFound, "not_found", "Wallet not found.", nil)
		return
	}

	rows, err := s.db.Query(r.Context(), `
		SELECT t.id::text, t.reference, t.type, COALESCE(t.description, ''), e.amount, t.created_at
		FROM ledger_entries e
		JOIN ledger_transactions t ON t.id = e.transaction_id
		WHERE e.account_id = (
			SELECT id FROM ledger_accounts WHERE wallet_id = $1 AND type = 'wallet'
		)
		ORDER BY t.created_at DESC, e.id DESC
		LIMIT 50`, walletID)
	if err != nil {
		s.logRequestError(r, err, "wallet activity query failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load wallet activity.", nil)
		return
	}
	defer rows.Close()

	items := []walletActivityItem{}
	for rows.Next() {
		var item walletActivityItem
		if err := rows.Scan(&item.ID, &item.Reference, &item.Type, &item.Description, &item.Amount, &item.CreatedAt); err != nil {
			s.logRequestError(r, err, "wallet activity scan failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load wallet activity.", nil)
			return
		}
		items = append(items, item)
	}
	JSON(w, r, http.StatusOK, map[string]any{"activity": items})
}
