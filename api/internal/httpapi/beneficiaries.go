package httpapi

import (
	"errors"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
)

var beneficiaryCategories = map[string]bool{
	"family": true, "personal": true, "rent": true, "utilities": true,
	"education": true, "bills": true, "other": true,
}

var accountNumberPattern = regexp.MustCompile(`^[0-9]{10}$`)

type beneficiaryPayload struct {
	Name          string `json:"name"`
	Category      string `json:"category"`
	BankCode      string `json:"bank_code"`
	BankName      string `json:"bank_name"`
	AccountNumber string `json:"account_number"`
	AccountName   string `json:"account_name"`
	Narration     string `json:"narration"`
}

type beneficiaryUpdatePayload struct {
	Name        *string `json:"name"`
	Category    *string `json:"category"`
	BankName    *string `json:"bank_name"`
	AccountName *string `json:"account_name"`
	Narration   *string `json:"narration"`
}

type beneficiaryResponse struct {
	ID            string    `json:"id"`
	Name          string    `json:"name"`
	Category      string    `json:"category"`
	BankCode      string    `json:"bank_code"`
	BankName      string    `json:"bank_name"`
	AccountNumber string    `json:"account_number"`
	AccountName   string    `json:"account_name"`
	Narration     string    `json:"narration"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

func (s *Server) listBanks(w http.ResponseWriter, r *http.Request) {
	if s.monnify == nil || !s.monnify.Configured() {
		Error(w, r, http.StatusServiceUnavailable, "provider_unavailable", "The bank list is not available yet.", nil)
		return
	}
	banks, err := s.monnify.Banks(r.Context())
	if err != nil {
		s.logRequestError(r, err, "list banks failed")
		Error(w, r, http.StatusBadGateway, "provider_error", "Could not load the bank list.", nil)
		return
	}
	type bankResponse struct {
		Code string `json:"code"`
		Name string `json:"name"`
	}
	out := make([]bankResponse, 0, len(banks))
	for _, bank := range banks {
		if bank.Code != "" && bank.Name != "" {
			out = append(out, bankResponse{Code: bank.Code, Name: bank.Name})
		}
	}
	JSON(w, r, http.StatusOK, map[string]any{"banks": out})
}

type lookupPayload struct {
	BankCode      string `json:"bank_code"`
	AccountNumber string `json:"account_number"`
}

func (s *Server) lookupBeneficiary(w http.ResponseWriter, r *http.Request) {
	if s.monnify == nil || !s.monnify.Configured() {
		Error(w, r, http.StatusServiceUnavailable, "provider_unavailable", "Account lookup is not available yet.", nil)
		return
	}
	var req lookupPayload
	if !decodeJSON(w, r, &req) {
		return
	}
	req.BankCode = strings.TrimSpace(req.BankCode)
	req.AccountNumber = strings.ReplaceAll(strings.TrimSpace(req.AccountNumber), " ", "")
	if req.BankCode == "" || !accountNumberPattern.MatchString(req.AccountNumber) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a bank and a valid 10-digit account number.", nil)
		return
	}
	out, err := s.monnify.ValidateAccount(r.Context(), req.AccountNumber, req.BankCode)
	if err != nil {
		Error(w, r, http.StatusUnprocessableEntity, "lookup_failed", "We could not resolve this account. Check the number and bank, or enter the account name manually.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{
		"account_number": out.AccountNumber,
		"account_name":   out.AccountName,
		"bank_code":      out.BankCode,
		"bank_name":      out.BankName,
	})
}

func (s *Server) listBeneficiaries(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	rows, err := s.db.Query(r.Context(), `
		SELECT id::text, name, category, bank_code, bank_name, account_number, account_name, narration, created_at, updated_at
		FROM beneficiaries
		WHERE user_id = $1 AND deleted_at IS NULL
		ORDER BY created_at`, user.ID)
	if err != nil {
		s.logRequestError(r, err, "list beneficiaries failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your beneficiaries.", nil)
		return
	}
	defer rows.Close()

	beneficiaries := []beneficiaryResponse{}
	for rows.Next() {
		var b beneficiaryResponse
		if err := rows.Scan(&b.ID, &b.Name, &b.Category, &b.BankCode, &b.BankName,
			&b.AccountNumber, &b.AccountName, &b.Narration, &b.CreatedAt, &b.UpdatedAt); err != nil {
			s.logRequestError(r, err, "scan beneficiary failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your beneficiaries.", nil)
			return
		}
		b.AccountNumber = maskAccountNumber(b.AccountNumber)
		beneficiaries = append(beneficiaries, b)
	}
	if err := rows.Err(); err != nil {
		s.logRequestError(r, err, "beneficiary rows failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your beneficiaries.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"beneficiaries": beneficiaries})
}

func (s *Server) createBeneficiary(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	var req beneficiaryPayload
	if !decodeJSON(w, r, &req) {
		return
	}
	name, category, accountNumber, accountName := strings.TrimSpace(req.Name),
		strings.ToLower(strings.TrimSpace(req.Category)), strings.TrimSpace(req.AccountNumber), strings.TrimSpace(req.AccountName)
	bankCode := strings.TrimSpace(req.BankCode)
	if name == "" || len([]rune(name)) > 120 {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a beneficiary name.", map[string]string{"name": "Enter a beneficiary name."})
		return
	}
	if !beneficiaryCategories[category] {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Choose a valid category.", map[string]string{"category": "Choose a valid category."})
		return
	}
	if bankCode == "" || !accountNumberPattern.MatchString(accountNumber) || accountName == "" {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter the bank, a valid account number and the account name.", nil)
		return
	}

	var id string
	err := s.db.QueryRow(r.Context(), `
		INSERT INTO beneficiaries (user_id, name, category, bank_code, bank_name, account_number, account_name, narration)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id::text`,
		user.ID, name, category, bankCode, req.BankName, accountNumber, accountName, req.Narration).Scan(&id)
	if err != nil {
		if isUniqueViolation(err) {
			Error(w, r, http.StatusConflict, "beneficiary_exists", "You already added this account.", nil)
			return
		}
		s.logRequestError(r, err, "insert beneficiary failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not add the beneficiary.", nil)
		return
	}
	JSON(w, r, http.StatusCreated, map[string]any{"beneficiary": beneficiaryResponse{
		ID: id, Name: name, Category: category, BankCode: bankCode, BankName: req.BankName,
		AccountNumber: maskAccountNumber(accountNumber), AccountName: accountName, Narration: req.Narration,
		CreatedAt: time.Now().UTC(), UpdatedAt: time.Now().UTC(),
	}})
}

func (s *Server) getBeneficiary(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	id := chi.URLParam(r, "id")
	if !isUUID(id) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid beneficiary id.", nil)
		return
	}
	var b beneficiaryResponse
	err := s.db.QueryRow(r.Context(), `
		SELECT id::text, name, category, bank_code, bank_name, account_number, account_name, narration, created_at, updated_at
		FROM beneficiaries WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`, id, user.ID).
		Scan(&b.ID, &b.Name, &b.Category, &b.BankCode, &b.BankName, &b.AccountNumber, &b.AccountName, &b.Narration, &b.CreatedAt, &b.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Beneficiary not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "get beneficiary failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the beneficiary.", nil)
		return
	}
	b.AccountNumber = maskAccountNumber(b.AccountNumber)
	JSON(w, r, http.StatusOK, map[string]any{"beneficiary": b})
}

func (s *Server) updateBeneficiary(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	id := chi.URLParam(r, "id")
	if !isUUID(id) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid beneficiary id.", nil)
		return
	}
	var req beneficiaryUpdatePayload
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.Name != nil && (strings.TrimSpace(*req.Name) == "" || len([]rune(*req.Name)) > 120) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a beneficiary name.", nil)
		return
	}
	var categoryPtr *string
	if req.Category != nil {
		if !beneficiaryCategories[strings.ToLower(strings.TrimSpace(*req.Category))] {
			Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Choose a valid category.", nil)
			return
		}
		v := strings.ToLower(strings.TrimSpace(*req.Category))
		categoryPtr = &v
	}

	var b beneficiaryResponse
	err := s.db.QueryRow(r.Context(), `
		UPDATE beneficiaries
		SET name = COALESCE($3, name),
		    category = COALESCE($4, category),
		    bank_name = COALESCE($5, bank_name),
		    account_name = COALESCE($6, account_name),
		    narration = COALESCE($7, narration)
		WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
		RETURNING id::text, name, category, bank_code, bank_name, account_number, account_name, narration, created_at, updated_at`,
		id, user.ID, req.Name, categoryPtr, req.BankName, req.AccountName, req.Narration).
		Scan(&b.ID, &b.Name, &b.Category, &b.BankCode, &b.BankName, &b.AccountNumber, &b.AccountName, &b.Narration, &b.CreatedAt, &b.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Beneficiary not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "update beneficiary failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update the beneficiary.", nil)
		return
	}
	b.AccountNumber = maskAccountNumber(b.AccountNumber)
	JSON(w, r, http.StatusOK, map[string]any{"beneficiary": b})
}

func (s *Server) deleteBeneficiary(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	id := chi.URLParam(r, "id")
	if !isUUID(id) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid beneficiary id.", nil)
		return
	}
	var ruleRefs int
	if err := s.db.QueryRow(r.Context(),
		`SELECT COUNT(*) FROM split_rules WHERE beneficiary_id = $1 AND deleted_at IS NULL`, id).Scan(&ruleRefs); err != nil {
		s.logRequestError(r, err, "beneficiary rule check failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not delete the beneficiary.", nil)
		return
	}
	if ruleRefs > 0 {
		Error(w, r, http.StatusConflict, "beneficiary_in_use", "Delete the rules linked to this beneficiary first.", nil)
		return
	}
	tag, err := s.db.Exec(r.Context(),
		`UPDATE beneficiaries SET deleted_at = now() WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`, id, user.ID)
	if err != nil {
		s.logRequestError(r, err, "delete beneficiary failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not delete the beneficiary.", nil)
		return
	}
	if tag.RowsAffected() == 0 {
		Error(w, r, http.StatusNotFound, "not_found", "Beneficiary not found.", nil)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
