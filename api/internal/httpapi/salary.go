package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"paysplit/api/internal/ledger"
	"paysplit/api/internal/monnify"
)

type salaryAccountResponse struct {
	ID               string    `json:"id"`
	AccountReference string    `json:"account_reference"`
	AccountNumber    string    `json:"account_number"`
	BankName         string    `json:"bank_name"`
	BankCode         string    `json:"bank_code"`
	AccountName      string    `json:"account_name"`
	Status           string    `json:"status"`
	SalaryDay        *int      `json:"salary_day"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

func (s *Server) getSalaryAccount(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	account, err := s.salaryAccountByUser(r.Context(), user.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		JSON(w, r, http.StatusOK, map[string]any{"salary_account": nil, "provisioning_required": true})
		return
	}
	if err != nil {
		s.logRequestError(r, err, "get salary account failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your salary account.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"salary_account": account})
}

type provisionSalaryPayload struct {
	BVN string `json:"bvn"`
	NIN string `json:"nin"`
}

func (s *Server) provisionSalaryAccount(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	if s.monnify == nil || !s.monnify.Configured() {
		Error(w, r, http.StatusServiceUnavailable, "provider_unavailable", "Salary accounts are not available yet.", nil)
		return
	}

	existing, err := s.salaryAccountByUser(r.Context(), user.ID)
	if err == nil {
		JSON(w, r, http.StatusOK, map[string]any{"salary_account": existing})
		return
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		s.logRequestError(r, err, "existing salary account check failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not provision your salary account.", nil)
		return
	}

	var req provisionSalaryPayload
	if !decodeJSON(w, r, &req) {
		return
	}
	bvn := strings.TrimSpace(req.BVN)
	nin := strings.TrimSpace(req.NIN)
	if bvn == "" && nin == "" {
		if s.cfg.IsProduction() {
			Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Provide your BVN or NIN to reserve your salary account.", nil)
			return
		}
		bvn = "22222222222"
	}

	customerName := strings.TrimSpace(user.FirstName + " " + user.LastName)
	reference := "PS" + strings.ReplaceAll(user.ID, "-", "")[:20]

	account, err := s.monnify.CreateReservedAccount(r.Context(), monnify.ReservedAccountRequest{
		AccountReference: reference,
		AccountName:      customerName,
		CustomerEmail:    user.Email,
		CustomerName:     customerName,
		BVN:              bvn,
		NIN:              nin,
	})
	if err != nil {
		s.log.Error("monnify reserved account failed", "user_id", user.ID, "error", err)
		Error(w, r, http.StatusBadGateway, "provider_error", "We could not reserve your salary account. Try again.", nil)
		return
	}
	if len(account.Accounts) == 0 {
		Error(w, r, http.StatusBadGateway, "provider_error", "The provider returned no account. Try again.", nil)
		return
	}

	primary := account.Accounts[0]
	providerPayload, _ := json.Marshal(account)

	ctx := r.Context()
	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.logRequestError(r, err, "begin provision failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not provision your salary account.", nil)
		return
	}
	defer tx.Rollback(ctx)

	var id string
	err = tx.QueryRow(ctx, `
		INSERT INTO salary_accounts
			(user_id, provider, account_reference, account_number, bank_name, bank_code, account_name, status, provider_payload)
		VALUES ($1, 'monnify', $2, $3, $4, $5, $6, 'active', $7::jsonb)
		RETURNING id::text`,
		user.ID, reference, primary.AccountNumber, primary.BankName, primary.BankCode, primary.AccountName, string(providerPayload)).Scan(&id)
	if err != nil {
		if isUniqueViolation(err) {
			Error(w, r, http.StatusConflict, "already_provisioned", "Your salary account already exists.", nil)
			return
		}
		s.logRequestError(r, err, "insert salary account failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not provision your salary account.", nil)
		return
	}
	if _, _, err := ledger.EnsureUserAccountsTx(ctx, tx, user.ID, "Salary account"); err != nil {
		s.logRequestError(r, err, "ensure ledger accounts failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not provision your salary account.", nil)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		s.logRequestError(r, err, "commit provision failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not provision your salary account.", nil)
		return
	}

	created, _ := s.salaryAccountByUser(ctx, user.ID)
	JSON(w, r, http.StatusCreated, map[string]any{"salary_account": created})
}

type salaryDayPayload struct {
	SalaryDay int `json:"salary_day"`
}

func (s *Server) updateSalaryDay(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	var req salaryDayPayload
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.SalaryDay < 1 || req.SalaryDay > 31 {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Salary day must be 1 to 31.", map[string]string{"salary_day": "Salary day must be 1 to 31."})
		return
	}
	account, err := s.salaryAccountByUser(r.Context(), user.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Provision your salary account first.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "get salary account for day failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update your salary day.", nil)
		return
	}
	account.SalaryDay = &req.SalaryDay

	if _, err := s.db.Exec(r.Context(),
		`UPDATE salary_accounts SET salary_day = $1 WHERE id = $2`, req.SalaryDay, account.ID); err != nil {
		s.logRequestError(r, err, "update salary day failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update your salary day.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"salary_account": account})
}

func (s *Server) salaryAccountByUser(ctx context.Context, userID string) (*salaryAccountResponse, error) {
	var account salaryAccountResponse
	err := s.db.QueryRow(ctx, `
		SELECT id::text, account_reference, account_number, bank_name, bank_code, account_name, status, salary_day, created_at, updated_at
		FROM salary_accounts WHERE user_id = $1`, userID).
		Scan(&account.ID, &account.AccountReference, &account.AccountNumber, &account.BankName, &account.BankCode,
			&account.AccountName, &account.Status, &account.SalaryDay, &account.CreatedAt, &account.UpdatedAt)
	return &account, err
}
