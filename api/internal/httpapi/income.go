package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

type incomeProfilePayload struct {
	IncomeSource     string  `json:"income_source"`
	EmployerName     *string `json:"employer_name"`
	BusinessType     *string `json:"business_type"`
	BusinessCategory *string `json:"business_category"`
	MonthlyAmount    int64   `json:"monthly_amount"`
	Payday           *int    `json:"payday"`
}

type incomeProfileResponse struct {
	IncomeSource     string    `json:"income_source"`
	EmployerName     *string   `json:"employer_name"`
	BusinessType     *string   `json:"business_type"`
	BusinessCategory *string   `json:"business_category"`
	MonthlyAmount    int64     `json:"monthly_amount"`
	Payday           *int      `json:"payday"`
	UpdatedAt        time.Time `json:"updated_at"`
}

func (s *Server) getIncomeProfile(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	profile, err := s.incomeProfileByUser(r.Context(), user.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		JSON(w, r, http.StatusOK, map[string]any{"income_profile": nil})
		return
	}
	if err != nil {
		s.logRequestError(r, err, "get income profile failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your income details.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"income_profile": profile})
}

func (s *Server) putIncomeProfile(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	var req incomeProfilePayload
	if !decodeJSON(w, r, &req) {
		return
	}

	source := strings.ToLower(strings.TrimSpace(req.IncomeSource))
	if source != "salary" && source != "business" {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Choose a salary or business income source.", map[string]string{"income_source": "Choose a salary or business income source."})
		return
	}
	if req.MonthlyAmount <= 0 {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter your monthly amount.", map[string]string{"monthly_amount": "Enter an amount greater than zero."})
		return
	}
	employer := trimPtr(req.EmployerName)
	if source == "salary" && (employer == nil || *employer == "") {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter your employer's name.", map[string]string{"employer_name": "Enter your employer's name."})
		return
	}
	if source == "business" && trimPtr(req.BusinessType) == nil {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter your business type.", map[string]string{"business_type": "Enter your business type."})
		return
	}
	if req.Payday != nil && (*req.Payday < 1 || *req.Payday > 31) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Payday must be between 1 and 31.", map[string]string{"payday": "Payday must be between 1 and 31."})
		return
	}

	var profile incomeProfileResponse
	err := s.db.QueryRow(r.Context(), `
		INSERT INTO income_profiles
			(user_id, income_source, employer_name, business_type, business_category, monthly_amount, payday)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		ON CONFLICT (user_id) DO UPDATE SET
			income_source = EXCLUDED.income_source,
			employer_name = EXCLUDED.employer_name,
			business_type = EXCLUDED.business_type,
			business_category = EXCLUDED.business_category,
			monthly_amount = EXCLUDED.monthly_amount,
			payday = EXCLUDED.payday
		RETURNING income_source, employer_name, business_type, business_category, monthly_amount, payday, updated_at`,
		user.ID, source, employer, trimPtr(req.BusinessType), trimPtr(req.BusinessCategory), req.MonthlyAmount, req.Payday).
		Scan(&profile.IncomeSource, &profile.EmployerName, &profile.BusinessType, &profile.BusinessCategory,
			&profile.MonthlyAmount, &profile.Payday, &profile.UpdatedAt)
	if err != nil {
		s.logRequestError(r, err, "save income profile failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not save your income details.", nil)
		return
	}

	// Keep the salary account payday in sync when it already exists.
	if req.Payday != nil {
		_, _ = s.db.Exec(r.Context(),
			`UPDATE salary_accounts SET salary_day = $1 WHERE user_id = $2`, *req.Payday, user.ID)
	}

	JSON(w, r, http.StatusOK, map[string]any{"income_profile": profile})
}

func (s *Server) incomeProfileByUser(ctx context.Context, userID string) (*incomeProfileResponse, error) {
	var profile incomeProfileResponse
	err := s.db.QueryRow(ctx, `
		SELECT income_source, employer_name, business_type, business_category, monthly_amount, payday, updated_at
		FROM income_profiles WHERE user_id = $1`, userID).
		Scan(&profile.IncomeSource, &profile.EmployerName, &profile.BusinessType, &profile.BusinessCategory,
			&profile.MonthlyAmount, &profile.Payday, &profile.UpdatedAt)
	if err != nil {
		return nil, err
	}
	return &profile, nil
}

func trimPtr(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}
