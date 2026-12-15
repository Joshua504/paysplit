package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"

	"paysplit/api/internal/auth"
)

type changePasswordRequest struct {
	CurrentPassword string `json:"current_password"`
	NewPassword     string `json:"new_password"`
}

func (s *Server) changePassword(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	var req changePasswordRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.NewPassword == "" {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a new password.", map[string]string{"new_password": "Enter a new password."})
		return
	}
	if err := auth.ValidatePassword(req.NewPassword); err != nil {
		title, detail := passwordError(err)
		Error(w, r, http.StatusUnprocessableEntity, "weak_password", title, map[string]string{"new_password": detail})
		return
	}
	var stored string
	if err := s.db.QueryRow(r.Context(), `SELECT password_hash FROM users WHERE id = $1`, user.ID).Scan(&stored); err != nil {
		s.logRequestError(r, err, "password lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not change your password.", nil)
		return
	}
	ok, _ := auth.VerifyPassword(stored, req.CurrentPassword)
	if !ok {
		Error(w, r, http.StatusUnprocessableEntity, "invalid_password", "Current password is incorrect.", map[string]string{"current_password": "Current password is incorrect."})
		return
	}
	passwordHash, err := auth.HashPassword(req.NewPassword)
	if err != nil {
		title, detail := passwordError(err)
		Error(w, r, http.StatusUnprocessableEntity, "weak_password", title, map[string]string{"new_password": detail})
		return
	}
	if _, err := s.db.Exec(r.Context(), `UPDATE users SET password_hash = $1 WHERE id = $2`, passwordHash, user.ID); err != nil {
		s.logRequestError(r, err, "update password failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not change your password.", nil)
		return
	}
	s.writeAudit(r.Context(), r, "user", user.ID, "password_change", "user", user.ID, nil)
	w.WriteHeader(http.StatusNoContent)
}

// exportData returns a JSON dump of the signed-in user's data for the account
// export setting.
func (s *Server) exportData(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	ctx := r.Context()

	data := map[string]any{
		"user":     user,
		"exported_at": time.Now().UTC(),
	}

	if profile, err := s.incomeProfileByUser(ctx, user.ID); err == nil {
		data["income_profile"] = profile
	} else if !errors.Is(err, pgx.ErrNoRows) {
		s.logRequestError(r, err, "export income profile failed")
	}

	if account, err := s.salaryAccountByUser(ctx, user.ID); err == nil {
		data["salary_account"] = account
	} else if !errors.Is(err, pgx.ErrNoRows) {
		s.logRequestError(r, err, "export salary account failed")
	}

	wallets := []walletResponse{}
	if rows, err := s.db.Query(ctx, `
		SELECT id::text, name, category, target_amount, description, accent_color, created_at, updated_at
		FROM wallets WHERE user_id = $1 AND deleted_at IS NULL ORDER BY created_at`, user.ID); err == nil {
		for rows.Next() {
			var w walletResponse
			if rows.Scan(&w.ID, &w.Name, &w.Category, &w.TargetAmount, &w.Description, &w.AccentColor, &w.CreatedAt, &w.UpdatedAt) == nil {
				wallets = append(wallets, w)
			}
		}
		rows.Close()
	}
	data["wallets"] = wallets

	beneficiaries := []beneficiaryResponse{}
	if rows, err := s.db.Query(ctx, `
		SELECT id::text, name, category, bank_code, bank_name, account_number, account_name, narration, created_at, updated_at
		FROM beneficiaries WHERE user_id = $1 AND deleted_at IS NULL ORDER BY created_at`, user.ID); err == nil {
		for rows.Next() {
			var b beneficiaryResponse
			if rows.Scan(&b.ID, &b.Name, &b.Category, &b.BankCode, &b.BankName, &b.AccountNumber, &b.AccountName, &b.Narration, &b.CreatedAt, &b.UpdatedAt) == nil {
				beneficiaries = append(beneficiaries, b)
			}
		}
		rows.Close()
	}
	data["beneficiaries"] = beneficiaries

	rules := []ruleResponse{}
	if rows, err := s.db.Query(ctx, `
		SELECT r.id::text, r.name, r.destination_type, r.wallet_id::text, r.beneficiary_id::text,
		       COALESCE(w.name, b.name, ''), r.method, r.value, r.priority, r.status, r.activated_at, r.created_at, r.updated_at
		FROM split_rules r
		LEFT JOIN wallets w ON w.id = r.wallet_id
		LEFT JOIN beneficiaries b ON b.id = r.beneficiary_id
		WHERE r.user_id = $1 AND r.deleted_at IS NULL ORDER BY r.priority, r.created_at`, user.ID); err == nil {
		for rows.Next() {
			var rule ruleResponse
			if rows.Scan(&rule.ID, &rule.Name, &rule.DestinationType, &rule.WalletID, &rule.BeneficiaryID,
				&rule.DestinationName, &rule.Method, &rule.Value, &rule.Priority, &rule.Status,
				&rule.ActivatedAt, &rule.CreatedAt, &rule.UpdatedAt) == nil {
				rules = append(rules, rule)
			}
		}
		rows.Close()
	}
	data["rules"] = rules

	var transactionCount int
	if err := s.db.QueryRow(ctx, `
		SELECT count(*) FROM ledger_transactions lt
		JOIN ledger_entries e ON e.transaction_id = lt.id
		JOIN ledger_accounts a ON a.id = e.account_id
		WHERE a.user_id = $1`, user.ID).Scan(&transactionCount); err == nil {
		data["transaction_count"] = transactionCount
	}

	encoded, err := json.MarshalIndent(data, "", "  ")
	if err != nil {
		s.logRequestError(r, err, "encode export failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not build the export.", nil)
		return
	}
	s.writeAudit(ctx, r, "user", user.ID, "data_export", "user", user.ID, nil)
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="paysplit-export.json"`)
	_, _ = w.Write(encoded)
}

func (s *Server) closeAccount(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	ctx := r.Context()
	if _, err := s.db.Exec(ctx, `
		UPDATE users SET status = 'closed', closed_at = now() WHERE id = $1`, user.ID); err != nil {
		s.logRequestError(r, err, "close account failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not close your account.", nil)
		return
	}
	if _, err := s.db.Exec(ctx, `DELETE FROM sessions WHERE user_id = $1`, user.ID); err != nil {
		s.logRequestError(r, err, "revoke sessions failed")
	}
	s.writeAudit(ctx, r, "user", user.ID, "account_close", "user", user.ID, nil)
	s.clearSessionCookie(w)
	w.WriteHeader(http.StatusNoContent)
}
