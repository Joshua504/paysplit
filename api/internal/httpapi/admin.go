package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5"

	"paysplit/api/internal/auth"
	"paysplit/api/internal/ledger"
)

const (
	adminCookieName = "ps_admin_session"
	adminSessionTTL = 12 * time.Hour
)

// ---------------------------------------------------------------------------
// Admin identity
// ---------------------------------------------------------------------------

type Admin struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	Email       string     `json:"email"`
	CreatedAt   time.Time  `json:"created_at"`
	LastLoginAt *time.Time `json:"last_login_at,omitempty"`
}

type adminContextKey struct{}

func adminFrom(ctx context.Context) *Admin {
	admin, _ := ctx.Value(adminContextKey{}).(*Admin)
	return admin
}

func withAdmin(ctx context.Context, admin *Admin) context.Context {
	return context.WithValue(ctx, adminContextKey{}, admin)
}

func (s *Server) createAdminSession(ctx context.Context, adminID string, r *http.Request) (string, time.Time, error) {
	raw, err := auth.RandomToken(32)
	if err != nil {
		return "", time.Time{}, err
	}
	expires := time.Now().Add(adminSessionTTL)
	ip := clientIP(r)
	ua := r.UserAgent()
	if len(ua) > 300 {
		ua = ua[:300]
	}
	var ipValue any
	if ip != "" {
		ipValue = ip
	}
	if _, err := s.db.Exec(ctx, `
		INSERT INTO admin_sessions (admin_id, token_hash, ip, user_agent, expires_at)
		VALUES ($1, $2, $3, $4, $5)`,
		adminID, auth.HashToken(raw), ipValue, ua, expires); err != nil {
		return "", time.Time{}, err
	}
	return raw, expires, nil
}

func (s *Server) setAdminCookie(w http.ResponseWriter, token string, expires time.Time) {
	http.SetCookie(w, &http.Cookie{
		Name:     adminCookieName,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		Secure:   s.cfg.IsProduction(),
		SameSite: http.SameSiteLaxMode,
		Expires:  expires,
		MaxAge:   int(time.Until(expires).Seconds()),
	})
}

func (s *Server) clearAdminCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     adminCookieName,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   s.cfg.IsProduction(),
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
		Expires:  time.Unix(1, 0),
	})
}

func (s *Server) requireAdmin(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		admin, err := s.currentAdmin(r)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				Error(w, r, http.StatusUnauthorized, "unauthorized", "Sign in as an administrator.", nil)
				return
			}
			s.logRequestError(r, err, "admin session lookup failed")
			Error(w, r, http.StatusInternalServerError, "session_error", "Could not check the admin session.", nil)
			return
		}
		next.ServeHTTP(w, r.WithContext(withAdmin(r.Context(), admin)))
	})
}

func (s *Server) currentAdmin(r *http.Request) (*Admin, error) {
	cookie, err := r.Cookie(adminCookieName)
	if err != nil || cookie.Value == "" {
		return nil, pgx.ErrNoRows
	}
	return s.adminBySessionHash(r.Context(), auth.HashToken(cookie.Value))
}

func (s *Server) adminBySessionHash(ctx context.Context, hash string) (*Admin, error) {
	var admin Admin
	var lastLogin *time.Time
	err := s.db.QueryRow(ctx, `
		SELECT a.id::text, a.name, a.email, a.created_at, a.last_login_at
		FROM admin_sessions s
		JOIN admin_users a ON a.id = s.admin_id
		WHERE s.token_hash = $1 AND s.expires_at > now() AND a.status = 'active'`, hash).
		Scan(&admin.ID, &admin.Name, &admin.Email, &admin.CreatedAt, &lastLogin)
	if err != nil {
		return nil, err
	}
	admin.LastLoginAt = lastLogin
	return &admin, nil
}

// ---------------------------------------------------------------------------
// Admin auth
// ---------------------------------------------------------------------------

type adminLoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (s *Server) adminLogin(w http.ResponseWriter, r *http.Request) {
	if !s.allow(w, r, ipKey(r, "admin-login"), 10, time.Hour) {
		return
	}
	var req adminLoginRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	email := auth.NormalizeEmail(req.Email)
	if !s.allow(w, r, "admin-login:"+email, 5, 15*time.Minute) {
		return
	}

	var admin Admin
	var passwordHash string
	err := s.db.QueryRow(r.Context(), `
		SELECT id::text, name, email, created_at, last_login_at, password_hash
		FROM admin_users WHERE lower(email) = lower($1) AND status = 'active'`, email).
		Scan(&admin.ID, &admin.Name, &admin.Email, &admin.CreatedAt, &admin.LastLoginAt, &passwordHash)
	if errors.Is(err, pgx.ErrNoRows) {
		auth.VerifyDummy(req.Password)
		Error(w, r, http.StatusUnauthorized, "invalid_credentials", "Email or password is incorrect.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "admin login lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not sign in.", nil)
		return
	}
	ok, verifyErr := auth.VerifyPassword(passwordHash, req.Password)
	if verifyErr != nil || !ok {
		Error(w, r, http.StatusUnauthorized, "invalid_credentials", "Email or password is incorrect.", nil)
		return
	}

	token, expires, err := s.createAdminSession(r.Context(), admin.ID, r)
	if err != nil {
		s.logRequestError(r, err, "admin session create failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not sign in.", nil)
		return
	}
	if _, err := s.db.Exec(r.Context(), `UPDATE admin_users SET last_login_at = now() WHERE id = $1`, admin.ID); err != nil {
		s.logRequestError(r, err, "admin last login update failed")
	}
	s.limiter.Reset("admin-login:" + email)
	s.setAdminCookie(w, token, expires)
	s.writeAudit(r.Context(), r, "admin", admin.ID, "admin_login", "admin", admin.ID, nil)
	JSON(w, r, http.StatusOK, map[string]any{"admin": admin})
}

func (s *Server) adminLogout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(adminCookieName); err == nil && cookie.Value != "" {
		_, _ = s.db.Exec(r.Context(), `DELETE FROM admin_sessions WHERE token_hash = $1`, auth.HashToken(cookie.Value))
	}
	s.clearAdminCookie(w)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) adminMe(w http.ResponseWriter, r *http.Request) {
	JSON(w, r, http.StatusOK, map[string]any{"admin": adminFrom(r.Context())})
}

type adminProfileRequest struct {
	Name            *string `json:"name"`
	CurrentPassword *string `json:"current_password"`
	NewPassword     *string `json:"new_password"`
}

func (s *Server) adminUpdateProfile(w http.ResponseWriter, r *http.Request) {
	admin := adminFrom(r.Context())
	var req adminProfileRequest
	if !decodeJSON(w, r, &req) {
		return
	}

	name := admin.Name
	if req.Name != nil {
		normalized, ok := normalizeName(*req.Name)
		if !ok {
			Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a name.", map[string]string{"name": "Enter a name."})
			return
		}
		name = normalized
	}

	passwordHash := ""
	if req.NewPassword != nil && *req.NewPassword != "" {
		if req.CurrentPassword == nil {
			Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter your current password.", map[string]string{"current_password": "Enter your current password."})
			return
		}
		var stored string
		if err := s.db.QueryRow(r.Context(), `SELECT password_hash FROM admin_users WHERE id = $1`, admin.ID).Scan(&stored); err != nil {
			s.logRequestError(r, err, "admin password lookup failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update the profile.", nil)
			return
		}
		ok, _ := auth.VerifyPassword(stored, *req.CurrentPassword)
		if !ok {
			Error(w, r, http.StatusUnprocessableEntity, "invalid_password", "Current password is incorrect.", map[string]string{"current_password": "Current password is incorrect."})
			return
		}
		if err := auth.ValidatePassword(*req.NewPassword); err != nil {
			title, detail := passwordError(err)
			Error(w, r, http.StatusUnprocessableEntity, "weak_password", title, map[string]string{"new_password": detail})
			return
		}
		hash, err := auth.HashPassword(*req.NewPassword)
		if err != nil {
			s.logRequestError(r, err, "admin hash password failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update the profile.", nil)
			return
		}
		passwordHash = hash
	}

	if passwordHash != "" {
		if _, err := s.db.Exec(r.Context(), `UPDATE admin_users SET name = $1, password_hash = $2 WHERE id = $3`, name, passwordHash, admin.ID); err != nil {
			s.logRequestError(r, err, "admin update failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update the profile.", nil)
			return
		}
	} else {
		if _, err := s.db.Exec(r.Context(), `UPDATE admin_users SET name = $1 WHERE id = $2`, name, admin.ID); err != nil {
			s.logRequestError(r, err, "admin update failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update the profile.", nil)
			return
		}
	}
	admin.Name = name
	s.writeAudit(r.Context(), r, "admin", admin.ID, "admin_profile_update", "admin", admin.ID, map[string]any{"password_changed": passwordHash != ""})
	JSON(w, r, http.StatusOK, map[string]any{"admin": admin})
}

func (s *Server) adminForgotPassword(w http.ResponseWriter, r *http.Request) {
	if !s.allow(w, r, ipKey(r, "admin-forgot"), 10, time.Hour) {
		return
	}
	var req struct {
		Email string `json:"email"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}
	email := auth.NormalizeEmail(req.Email)
	if !validEmail(email) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a valid email address.", nil)
		return
	}
	ctx := r.Context()
	var adminID, name string
	err := s.db.QueryRow(ctx, `SELECT id::text, name FROM admin_users WHERE lower(email) = lower($1) AND status = 'active'`, email).
		Scan(&adminID, &name)
	if err == nil {
		rawToken, tokenErr := auth.RandomToken(32)
		if tokenErr == nil {
			_, _ = s.db.Exec(ctx, `UPDATE auth_tokens SET used_at = now() WHERE admin_id = $1 AND purpose = 'reset_password' AND used_at IS NULL`, adminID)
			_, insertErr := s.db.Exec(ctx, `
				INSERT INTO auth_tokens (admin_id, purpose, token_hash, expires_at)
				VALUES ($1, 'reset_password', $2, $3)`,
				adminID, auth.HashToken(rawToken), time.Now().Add(resetTokenTTL))
			if insertErr == nil {
				link := fmt.Sprintf("%s/admin/reset-password?token=%s", strings.TrimRight(s.cfg.AppURL, "/"), url.QueryEscape(rawToken))
				mailCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
				defer cancel()
				if err := s.mailer.SendPasswordReset(mailCtx, email, name, link); err != nil {
					s.log.Error("admin reset email failed", "admin_id", adminID, "error", err)
				}
			}
		}
	}
	JSON(w, r, http.StatusAccepted, map[string]any{"message": "If an admin exists for that email, a reset link is on its way."})
}

func (s *Server) adminResetPassword(w http.ResponseWriter, r *http.Request) {
	var req resetPasswordRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.Token == "" {
		Error(w, r, http.StatusBadRequest, "invalid_token", "This reset link is invalid.", nil)
		return
	}
	if req.Confirm != "" && req.Password != req.Confirm {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Passwords do not match.", nil)
		return
	}
	if err := auth.ValidatePassword(req.Password); err != nil {
		title, detail := passwordError(err)
		Error(w, r, http.StatusUnprocessableEntity, "weak_password", title, map[string]string{"password": detail})
		return
	}
	ctx := r.Context()
	var tokenID, adminID string
	err := s.db.QueryRow(ctx, `
		SELECT id::text, admin_id::text FROM auth_tokens
		WHERE token_hash = $1 AND purpose = 'reset_password' AND used_at IS NULL AND expires_at > now()`,
		auth.HashToken(req.Token)).Scan(&tokenID, &adminID)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusBadRequest, "invalid_token", "This reset link is invalid or has expired.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "admin reset token lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not reset the password.", nil)
		return
	}
	passwordHash, err := auth.HashPassword(req.Password)
	if err != nil {
		title, detail := passwordError(err)
		Error(w, r, http.StatusUnprocessableEntity, "weak_password", title, map[string]string{"password": detail})
		return
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.logRequestError(r, err, "admin begin reset failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not reset the password.", nil)
		return
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `UPDATE admin_users SET password_hash = $1 WHERE id = $2`, passwordHash, adminID); err != nil {
		s.logRequestError(r, err, "admin update password failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not reset the password.", nil)
		return
	}
	if _, err := tx.Exec(ctx, `UPDATE auth_tokens SET used_at = now() WHERE admin_id = $1 AND purpose = 'reset_password' AND used_at IS NULL`, adminID); err != nil {
		s.logRequestError(r, err, "admin consume token failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not reset the password.", nil)
		return
	}
	if _, err := tx.Exec(ctx, `DELETE FROM admin_sessions WHERE admin_id = $1`, adminID); err != nil {
		s.logRequestError(r, err, "admin revoke sessions failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not reset the password.", nil)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		s.logRequestError(r, err, "admin commit reset failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not reset the password.", nil)
		return
	}
	s.writeAudit(ctx, r, "admin", adminID, "admin_password_reset", "admin", adminID, nil)
	w.WriteHeader(http.StatusNoContent)
}

// ---------------------------------------------------------------------------
// Admin data
// ---------------------------------------------------------------------------

func (s *Server) adminStats(w http.ResponseWriter, r *http.Request) {
	var stats struct {
		Users               int64 `json:"users"`
		ApprovedUsers       int64 `json:"approved_users"`
		UnverifiedUsers     int64 `json:"unverified_users"`
		Salaries            int64 `json:"salaries"`
		SalaryVolume        int64 `json:"salary_volume"`
		SalaryRecipients    int64 `json:"salary_recipients"`
		SplitRuns           int64 `json:"split_runs"`
		SuccessfulTransfers int64 `json:"successful_transfers"`
		Wallets             int64 `json:"wallets"`
		Beneficiaries       int64 `json:"beneficiaries"`
	}
	err := s.db.QueryRow(r.Context(), `
		SELECT
			(SELECT count(*) FROM users WHERE status = 'active'),
			(SELECT count(*) FROM users WHERE status = 'active' AND kyc_status = 'approved'),
			(SELECT count(*) FROM users WHERE status = 'active' AND kyc_status <> 'approved'),
			(SELECT count(*) FROM salary_payments),
			(SELECT coalesce(sum(amount), 0) FROM salary_payments),
			(SELECT count(DISTINCT user_id) FROM salary_payments),
			(SELECT count(*) FROM split_runs),
			(SELECT count(*) FROM transfers WHERE status = 'successful'),
			(SELECT count(*) FROM wallets WHERE deleted_at IS NULL),
			(SELECT count(*) FROM beneficiaries WHERE deleted_at IS NULL)`).
		Scan(&stats.Users, &stats.ApprovedUsers, &stats.UnverifiedUsers, &stats.Salaries, &stats.SalaryVolume,
			&stats.SalaryRecipients, &stats.SplitRuns, &stats.SuccessfulTransfers, &stats.Wallets, &stats.Beneficiaries)
	if err != nil {
		s.logRequestError(r, err, "admin stats failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load stats.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"stats": stats})
}

type adminUserRow struct {
	ID                  string     `json:"id"`
	Name                string     `json:"name"`
	Email               string     `json:"email"`
	Country             string     `json:"country"`
	KYCStatus           string     `json:"kyc_status"`
	Status              string     `json:"status"`
	HasSalaryAccount    bool       `json:"has_salary_account"`
	SalaryAccountBank   string     `json:"salary_account_bank"`
	SalaryAccountNumber string     `json:"salary_account_number"`
	SalaryDay           *int       `json:"salary_day"`
	CreatedAt           time.Time  `json:"created_at"`
	Wallets             int        `json:"wallets"`
	Beneficiaries       int        `json:"beneficiaries"`
	SalaryVolume        int64      `json:"salary_volume"`
	LastSalaryAmount    int64      `json:"last_salary_amount"`
	LastSalaryPaidAt    *time.Time `json:"last_salary_paid_at"`
}

func (s *Server) adminUsers(w http.ResponseWriter, r *http.Request) {
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	kyc := r.URL.Query().Get("kyc_status")
	limit, offset := parsePagination(r)

	conditions := []string{"($1 = '' OR u.email ILIKE '%' || $1 || '%' OR u.first_name ILIKE '%' || $1 || '%' OR u.last_name ILIKE '%' || $1 || '%')"}
	args := []any{query}
	if kyc != "" {
		if kyc == "unverified" {
			conditions = append(conditions, "u.kyc_status <> 'approved'")
		} else {
			args = append(args, kyc)
			conditions = append(conditions, fmt.Sprintf("u.kyc_status = $%d", len(args)))
		}
	}
	where := strings.Join(conditions, " AND ")
	total := 0
	if err := s.db.QueryRow(r.Context(), fmt.Sprintf(`SELECT count(*) FROM users u WHERE %s`, where), args...).Scan(&total); err != nil {
		s.logRequestError(r, err, "admin user count failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load users.", nil)
		return
	}

	rows, err := s.db.Query(r.Context(), fmt.Sprintf(`
		SELECT u.id::text, u.first_name || ' ' || u.last_name, u.email, u.country, u.kyc_status, u.status,
		       EXISTS(SELECT 1 FROM salary_accounts sa WHERE sa.user_id = u.id AND sa.status = 'active'),
		       COALESCE((SELECT sa.bank_name FROM salary_accounts sa WHERE sa.user_id = u.id LIMIT 1), ''),
		       COALESCE((SELECT sa.account_number FROM salary_accounts sa WHERE sa.user_id = u.id LIMIT 1), ''),
		       (SELECT sa.salary_day FROM salary_accounts sa WHERE sa.user_id = u.id LIMIT 1),
		       u.created_at,
		       (SELECT count(*) FROM wallets w WHERE w.user_id = u.id AND w.deleted_at IS NULL),
		       (SELECT count(*) FROM beneficiaries b WHERE b.user_id = u.id AND b.deleted_at IS NULL),
		       (SELECT coalesce(sum(p.amount), 0) FROM salary_payments p WHERE p.user_id = u.id),
		       COALESCE((SELECT p.amount FROM salary_payments p WHERE p.user_id = u.id ORDER BY p.paid_at DESC LIMIT 1), 0),
		       (SELECT p.paid_at FROM salary_payments p WHERE p.user_id = u.id ORDER BY p.paid_at DESC LIMIT 1)
		FROM users u
		WHERE %s
		ORDER BY u.created_at DESC
		LIMIT $%d OFFSET $%d`, where, len(args)+1, len(args)+2),
		append(args, limit, offset)...)
	if err != nil {
		s.logRequestError(r, err, "admin users failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load users.", nil)
		return
	}
	defer rows.Close()

	users := []adminUserRow{}
	for rows.Next() {
		var u adminUserRow
		if err := rows.Scan(&u.ID, &u.Name, &u.Email, &u.Country, &u.KYCStatus, &u.Status, &u.HasSalaryAccount,
			&u.SalaryAccountBank, &u.SalaryAccountNumber, &u.SalaryDay, &u.CreatedAt, &u.Wallets, &u.Beneficiaries,
			&u.SalaryVolume, &u.LastSalaryAmount, &u.LastSalaryPaidAt); err != nil {
			s.logRequestError(r, err, "admin user scan failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load users.", nil)
			return
		}
		if u.SalaryAccountNumber != "" {
			u.SalaryAccountNumber = maskAccountNumber(u.SalaryAccountNumber)
		}
		users = append(users, u)
	}
	JSON(w, r, http.StatusOK, map[string]any{"users": users, "total": total, "limit": limit, "offset": offset})
}

func (s *Server) adminUserDetail(w http.ResponseWriter, r *http.Request) {
	userID := chi.URLParam(r, "id")
	if !isUUID(userID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid user id.", nil)
		return
	}
	ctx := r.Context()
	user, err := s.userByID(ctx, s.db, userID)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "User not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "admin user detail lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the user.", nil)
		return
	}

	var kycRecord map[string]any
	var method, kycState, liveness, masked string
	var failure *string
	var submittedAt, decidedAt *time.Time
	if err := s.db.QueryRow(ctx, `
		SELECT method, status, liveness_status, COALESCE(identifier_masked, ''), failure_reason, submitted_at, decided_at
		FROM kyc_verifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, userID).
		Scan(&method, &kycState, &liveness, &masked, &failure, &submittedAt, &decidedAt); err == nil {
		kycRecord = map[string]any{
			"method": method, "status": kycState, "liveness_status": liveness,
			"identifier_masked": masked, "failure_reason": failure,
			"submitted_at": submittedAt, "decided_at": decidedAt,
		}
	}

	var salaryAccount *salaryAccountResponse
	if sa, err := s.salaryAccountByUser(ctx, userID); err == nil {
		salaryAccount = sa
	}

	var incomeProfile map[string]any
	var incomeSource string
	var employerName, businessType, businessCategory *string
	var monthlyAmount int64
	var payday *int16
	var incomeUpdatedAt time.Time
	if err := s.db.QueryRow(ctx, `
		SELECT income_source, employer_name, business_type, business_category, monthly_amount, payday, updated_at
		FROM income_profiles WHERE user_id = $1`, userID).
		Scan(&incomeSource, &employerName, &businessType, &businessCategory, &monthlyAmount, &payday, &incomeUpdatedAt); err == nil {
		incomeProfile = map[string]any{
			"income_source": incomeSource, "employer_name": employerName, "business_type": businessType,
			"business_category": businessCategory, "monthly_amount": monthlyAmount, "payday": payday,
			"updated_at": incomeUpdatedAt,
		}
	}

	wallets := []walletResponse{}
	if rows, err := s.db.Query(ctx, `
		SELECT id::text, name, category, target_amount, description, accent_color, created_at, updated_at
		FROM wallets WHERE user_id = $1 AND deleted_at IS NULL ORDER BY created_at`, userID); err == nil {
		for rows.Next() {
			var wl walletResponse
			if rows.Scan(&wl.ID, &wl.Name, &wl.Category, &wl.TargetAmount, &wl.Description, &wl.AccentColor, &wl.CreatedAt, &wl.UpdatedAt) == nil {
				wl.Balance, _ = s.walletBalance(ctx, wl.ID)
				wallets = append(wallets, wl)
			}
		}
		rows.Close()
	}

	beneficiaries := []map[string]any{}
	if rows, err := s.db.Query(ctx, `
		SELECT id::text, name, category, bank_name, account_number, account_name, created_at
		FROM beneficiaries WHERE user_id = $1 AND deleted_at IS NULL ORDER BY created_at`, userID); err == nil {
		for rows.Next() {
			var id, name, category, bankName, accNum, accName string
			var createdAt time.Time
			if rows.Scan(&id, &name, &category, &bankName, &accNum, &accName, &createdAt) == nil {
				beneficiaries = append(beneficiaries, map[string]any{
					"id": id, "name": name, "category": category, "bank_name": bankName,
					"account_number": maskAccountNumber(accNum), "account_name": accName, "created_at": createdAt,
				})
			}
		}
		rows.Close()
	}

	rules := []ruleResponse{}
	if rows, err := s.db.Query(ctx, `
		SELECT r.id::text, r.name, r.destination_type, r.wallet_id::text, r.beneficiary_id::text,
		       COALESCE(w.name, b.name, ''), r.method, r.value, r.priority, r.status, r.activated_at, r.created_at, r.updated_at
		FROM split_rules r
		LEFT JOIN wallets w ON w.id = r.wallet_id
		LEFT JOIN beneficiaries b ON b.id = r.beneficiary_id
		WHERE r.user_id = $1 AND r.deleted_at IS NULL ORDER BY r.priority, r.created_at`, userID); err == nil {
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

	runs := []*runResponse{}
	if rows, err := s.db.Query(ctx, `SELECT id::text FROM split_runs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`, userID); err == nil {
		ids := []string{}
		for rows.Next() {
			var id string
			if rows.Scan(&id) == nil {
				ids = append(ids, id)
			}
		}
		rows.Close()
		for _, id := range ids {
			if run, err := s.loadRun(ctx, id); err == nil {
				runs = append(runs, run)
			}
		}
	}

	monthlyRuleAllocations := map[string]int64{}
	if rows, err := s.db.Query(ctx, `
		SELECT i.rule_id::text, COALESCE(sum(i.actual_amount), 0)
		FROM split_run_items i
		JOIN split_runs r ON r.id = i.run_id
		JOIN salary_payments p ON p.id = r.salary_payment_id
		WHERE r.user_id = $1 AND i.rule_id IS NOT NULL
		  AND p.paid_at >= date_trunc('month', CURRENT_DATE)
		  AND p.paid_at < date_trunc('month', CURRENT_DATE) + interval '1 month'
		GROUP BY i.rule_id`, userID); err == nil {
		for rows.Next() {
			var ruleID string
			var amount int64
			if rows.Scan(&ruleID, &amount) == nil {
				monthlyRuleAllocations[ruleID] = amount
			}
		}
		rows.Close()
	}

	JSON(w, r, http.StatusOK, map[string]any{
		"user":                     user,
		"kyc":                      kycRecord,
		"salary_account":           salaryAccount,
		"income_profile":           incomeProfile,
		"wallets":                  wallets,
		"beneficiaries":            beneficiaries,
		"rules":                    rules,
		"split_runs":               runs,
		"monthly_rule_allocations": monthlyRuleAllocations,
	})
}

func (s *Server) adminSalaries(w http.ResponseWriter, r *http.Request) {
	query := strings.TrimSpace(r.URL.Query().Get("q"))
	runStatus := strings.TrimSpace(r.URL.Query().Get("status"))
	limit, offset := parsePagination(r)

	conditions := []string{"($1 = '' OR u.email ILIKE '%' || $1 || '%' OR u.first_name || ' ' || u.last_name ILIKE '%' || $1 || '%' OR p.provider_reference ILIKE '%' || $1 || '%')"}
	args := []any{query}
	if runStatus != "" {
		if runStatus == "unsplit" {
			conditions = append(conditions, "r.id IS NULL")
		} else {
			args = append(args, runStatus)
			conditions = append(conditions, fmt.Sprintf("r.status = $%d", len(args)))
		}
	}
	where := strings.Join(conditions, " AND ")

	rows, err := s.db.Query(r.Context(), fmt.Sprintf(`
		SELECT p.id::text, p.user_id::text, u.email, u.first_name || ' ' || u.last_name, p.amount, p.paid_at, p.provider_reference,
		       COALESCE(r.id::text, ''), COALESCE(r.status, ''), COALESCE(r.allocated_total, 0)
		FROM salary_payments p
		JOIN users u ON u.id = p.user_id
		LEFT JOIN split_runs r ON r.salary_payment_id = p.id
		WHERE %s
		ORDER BY p.paid_at DESC
		LIMIT $%d OFFSET $%d`, where, len(args)+1, len(args)+2), append(args, limit, offset)...)
	if err != nil {
		s.logRequestError(r, err, "admin salaries failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load salary transactions.", nil)
		return
	}
	defer rows.Close()

	items := []map[string]any{}
	for rows.Next() {
		var id, userID, email, name, reference, runID, rStatus string
		var amount, allocated int64
		var paidAt time.Time
		if err := rows.Scan(&id, &userID, &email, &name, &amount, &paidAt, &reference, &runID, &rStatus, &allocated); err != nil {
			s.logRequestError(r, err, "admin salary scan failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load salary transactions.", nil)
			return
		}
		items = append(items, map[string]any{
			"id": id, "user_id": userID, "email": email, "name": name, "amount": amount,
			"paid_at": paidAt, "provider_reference": reference,
			"run_id": runID, "run_status": rStatus, "allocated_total": allocated,
		})
	}
	JSON(w, r, http.StatusOK, map[string]any{"salaries": items})
}

func (s *Server) adminRunsList(w http.ResponseWriter, r *http.Request) {
	limit, offset := parsePagination(r)
	rows, err := s.db.Query(r.Context(), `
		SELECT r.id::text, r.user_id::text, u.email, u.first_name || ' ' || u.last_name
		FROM split_runs r
		JOIN users u ON u.id = r.user_id
		ORDER BY r.created_at DESC
		LIMIT $1 OFFSET $2`, limit, offset)
	if err != nil {
		s.logRequestError(r, err, "admin runs list failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load split runs.", nil)
		return
	}
	type rowRef struct{ id, userID, email, name string }
	refs := []rowRef{}
	for rows.Next() {
		var rr rowRef
		if rows.Scan(&rr.id, &rr.userID, &rr.email, &rr.name) == nil {
			refs = append(refs, rr)
		}
	}
	rows.Close()

	items := []map[string]any{}
	for _, rr := range refs {
		run, err := s.loadRun(r.Context(), rr.id)
		if err != nil {
			continue
		}
		items = append(items, map[string]any{
			"user_id": rr.userID, "user_email": rr.email, "user_name": rr.name,
			"split_run": run,
		})
	}
	JSON(w, r, http.StatusOK, map[string]any{"runs": items})
}

func (s *Server) adminRunDetail(w http.ResponseWriter, r *http.Request) {
	runID := chi.URLParam(r, "id")
	if !isUUID(runID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid run id.", nil)
		return
	}
	run, err := s.loadRun(r.Context(), runID)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Split run not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "admin run detail failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the split run.", nil)
		return
	}
	var userID, userEmail, userName string
	_ = s.db.QueryRow(r.Context(), `
		SELECT u.id::text, u.email, u.first_name || ' ' || u.last_name
		FROM split_runs r JOIN users u ON u.id = r.user_id WHERE r.id = $1`, runID).
		Scan(&userID, &userEmail, &userName)
	JSON(w, r, http.StatusOK, map[string]any{
		"user_id": userID, "user_email": userEmail, "user_name": userName, "split_run": run,
	})
}

type adminPayinRequest struct {
	UserID    string `json:"user_id"`
	Amount    int64  `json:"amount"`
	Narration string `json:"narration"`
}

func (s *Server) adminPayinCreate(w http.ResponseWriter, r *http.Request) {
	admin := adminFrom(r.Context())
	var req adminPayinRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	if !isUUID(req.UserID) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Choose a user.", map[string]string{"user_id": "Choose a user."})
		return
	}
	if req.Amount <= 0 {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter an amount greater than zero.", map[string]string{"amount": "Enter an amount greater than zero."})
		return
	}
	ctx := r.Context()

	var userEmail, userName, kycStatus string
	err := s.db.QueryRow(ctx, `SELECT email, first_name || ' ' || last_name, kyc_status FROM users WHERE id = $1 AND status = 'active'`, req.UserID).
		Scan(&userEmail, &userName, &kycStatus)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "User not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "admin payin user lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create the pay-in.", nil)
		return
	}
	if kycStatus != "approved" {
		Error(w, r, http.StatusUnprocessableEntity, "kyc_required", "Test pay-ins require an approved KYC user.", nil)
		return
	}
	var accountNumber string
	err = s.db.QueryRow(ctx, `SELECT account_number FROM salary_accounts WHERE user_id = $1 AND status = 'active'`, req.UserID).Scan(&accountNumber)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusUnprocessableEntity, "salary_account_required", "This user does not have an active salary account yet.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "admin payin salary account lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create the pay-in.", nil)
		return
	}

	reference := "ADMIN-" + strings.ReplaceAll(ledger.NewReference(""), "-", "")[:20]
	narration := strings.TrimSpace(req.Narration)
	if narration == "" {
		narration = "Admin test pay-in"
	}

	var payinID string
	err = s.db.QueryRow(ctx, `
		INSERT INTO admin_payins (admin_id, user_id, amount, provider_reference)
		VALUES ($1, $2, $3, $4)
		RETURNING id::text`, admin.ID, req.UserID, req.Amount, reference).Scan(&payinID)
	if err != nil {
		s.logRequestError(r, err, "admin payin insert failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create the pay-in.", nil)
		return
	}

	paymentID, err := s.creditSalary(ctx, req.UserID, req.Amount, time.Now().UTC(), reference,
		"Admin test pay-in", "", narration, accountNumber, "")
	if err != nil {
		s.failPayin(ctx, payinID, err)
		s.logRequestError(r, err, "admin payin credit failed")
		Error(w, r, http.StatusBadGateway, "payin_failed", "The pay-in could not be credited.", nil)
		return
	}

	result := map[string]any{"payment_id": paymentID}
	run, runErr := s.ensureSplitRun(ctx, paymentID, "automatic")
	switch {
	case runErr == nil:
		result["run_id"] = run.ID
		result["run_status"] = run.Status
	case errors.Is(runErr, errNoActiveRules):
		result["run_status"] = "no_active_rules"
	case errors.Is(runErr, errNoSalaryFunds):
		result["run_status"] = "no_funds"
	default:
		result["run_error"] = runErr.Error()
	}

	resultJSON, _ := json.Marshal(result)
	_, _ = s.db.Exec(ctx, `
		UPDATE admin_payins SET status = 'completed', result = $2, completed_at = now() WHERE id = $1`,
		payinID, string(resultJSON))

	s.writeAudit(ctx, r, "admin", admin.ID, "payin_create", "user", req.UserID,
		map[string]any{"amount": req.Amount, "payment_id": paymentID, "payin_id": payinID})

	JSON(w, r, http.StatusCreated, map[string]any{
		"payin": map[string]any{
			"id": payinID, "user_id": req.UserID, "user_email": userEmail, "user_name": userName,
			"amount": req.Amount, "status": "completed", "result": result,
		},
	})
}

func (s *Server) failPayin(ctx context.Context, payinID string, cause error) {
	_, _ = s.db.Exec(ctx, `
		UPDATE admin_payins SET status = 'failed', error = $2, completed_at = now() WHERE id = $1`,
		payinID, cause.Error())
}

func (s *Server) adminPayinsList(w http.ResponseWriter, r *http.Request) {
	limit, offset := parsePagination(r)
	rows, err := s.db.Query(r.Context(), `
		SELECT p.id::text, p.user_id::text, u.email, u.first_name || ' ' || u.last_name, p.amount,
		       p.status, p.provider_reference, p.result, p.created_at, p.completed_at, coalesce(p.error, '')
		FROM admin_payins p
		JOIN users u ON u.id = p.user_id
		ORDER BY p.created_at DESC
		LIMIT $1 OFFSET $2`, limit, offset)
	if err != nil {
		s.logRequestError(r, err, "admin payins list failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load pay-ins.", nil)
		return
	}
	defer rows.Close()

	items := []map[string]any{}
	for rows.Next() {
		var id, userID, email, name, status, reference, errText string
		var amount int64
		var result []byte
		var createdAt time.Time
		var completedAt *time.Time
		if err := rows.Scan(&id, &userID, &email, &name, &amount, &status, &reference, &result, &createdAt, &completedAt, &errText); err != nil {
			s.logRequestError(r, err, "admin payin scan failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load pay-ins.", nil)
			return
		}
		var resultRaw json.RawMessage
		if len(result) > 0 {
			resultRaw = json.RawMessage(result)
		}
		items = append(items, map[string]any{
			"id": id, "user_id": userID, "email": email, "name": name, "amount": amount,
			"status": status, "provider_reference": reference, "result": resultRaw,
			"created_at": createdAt, "completed_at": completedAt, "error": errText,
		})
	}
	JSON(w, r, http.StatusOK, map[string]any{"payins": items})
}

func (s *Server) adminPayinDetail(w http.ResponseWriter, r *http.Request) {
	payinID := chi.URLParam(r, "id")
	if !isUUID(payinID) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid pay-in id.", nil)
		return
	}
	ctx := r.Context()
	var id, userID, email, name, status, reference, errText string
	var amount int64
	var result []byte
	var createdAt time.Time
	var completedAt *time.Time
	err := s.db.QueryRow(ctx, `
		SELECT p.id::text, p.user_id::text, u.email, u.first_name || ' ' || u.last_name, p.amount,
		       p.status, p.provider_reference, p.result, p.created_at, p.completed_at, coalesce(p.error, '')
		FROM admin_payins p
		JOIN users u ON u.id = p.user_id
		WHERE p.id = $1`, payinID).
		Scan(&id, &userID, &email, &name, &amount, &status, &reference, &result, &createdAt, &completedAt, &errText)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Pay-in not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "admin payin detail failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the pay-in.", nil)
		return
	}

	var resultMap map[string]any
	if len(result) > 0 {
		_ = json.Unmarshal(result, &resultMap)
	}
	var splitRun *runResponse
	if runID, ok := resultMap["run_id"].(string); ok && isUUID(runID) {
		splitRun, _ = s.loadRun(ctx, runID)
	}

	JSON(w, r, http.StatusOK, map[string]any{
		"payin": map[string]any{
			"id": id, "user_id": userID, "email": email, "name": name, "amount": amount,
			"status": status, "provider_reference": reference, "result": resultMap,
			"created_at": createdAt, "completed_at": completedAt, "error": errText,
		},
		"split_run": splitRun,
	})
}

func (s *Server) adminAudit(w http.ResponseWriter, r *http.Request) {
	limit, offset := parsePagination(r)
	actorType := strings.TrimSpace(r.URL.Query().Get("actor_type"))
	query := strings.TrimSpace(r.URL.Query().Get("q"))

	conditions := []string{"($1 = '' OR action ILIKE '%' || $1 || '%' OR COALESCE(target_type, '') ILIKE '%' || $1 || '%')"}
	args := []any{query}
	if actorType != "" {
		args = append(args, actorType)
		conditions = append(conditions, fmt.Sprintf("actor_type = $%d", len(args)))
	}
	where := strings.Join(conditions, " AND ")

	rows, err := s.db.Query(r.Context(), fmt.Sprintf(`
		SELECT id::text, actor_type, actor_id::text, action, COALESCE(target_type, ''), COALESCE(target_id::text, ''),
		       metadata, COALESCE(host(ip), ''), COALESCE(request_id, ''), created_at
		FROM audit_logs
		WHERE %s
		ORDER BY created_at DESC
		LIMIT $%d OFFSET $%d`, where, len(args)+1, len(args)+2), append(args, limit, offset)...)
	if err != nil {
		s.logRequestError(r, err, "admin audit failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the audit log.", nil)
		return
	}
	defer rows.Close()

	items := []map[string]any{}
	for rows.Next() {
		var id, actorType, action, targetType, targetID, ip, requestID string
		var actorID *string
		var metadata []byte
		var createdAt time.Time
		if err := rows.Scan(&id, &actorType, &actorID, &action, &targetType, &targetID, &metadata, &ip, &requestID, &createdAt); err != nil {
			s.logRequestError(r, err, "audit scan failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the audit log.", nil)
			return
		}
		items = append(items, map[string]any{
			"id": id, "actor_type": actorType, "actor_id": derefString(actorID), "action": action,
			"target_type": targetType, "target_id": targetID, "metadata": json.RawMessage(metadata),
			"ip": ip, "request_id": requestID, "created_at": createdAt,
		})
	}
	JSON(w, r, http.StatusOK, map[string]any{"audit": items})
}

// ---------------------------------------------------------------------------
// Audit helper
// ---------------------------------------------------------------------------

func (s *Server) writeAudit(ctx context.Context, r *http.Request, actorType, actorID, action, targetType, targetID string, metadata map[string]any) {
	metadataJSON, _ := json.Marshal(metadata)
	ip := clientIP(r)
	var ipValue any
	if ip != "" {
		ipValue = ip
	}
	if _, err := s.db.Exec(ctx, `
		INSERT INTO audit_logs (actor_type, actor_id, action, target_type, target_id, metadata, ip, request_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
		actorType, nullableUUID(actorID), action, nullableText(targetType), nullableUUID(targetID),
		string(metadataJSON), ipValue, nullableText(middleware.GetReqID(ctx))); err != nil {
		s.log.Error("audit log failed", "action", action, "error", err)
	}
}

func nullableUUID(value string) any {
	if value == "" {
		return nil
	}
	return value
}

func parsePagination(r *http.Request) (int, int) {
	limit := 50
	offset := 0
	if value := r.URL.Query().Get("limit"); value != "" {
		if n, err := parsePositiveInt(value); err == nil && n <= 200 {
			limit = n
		}
	}
	if value := r.URL.Query().Get("offset"); value != "" {
		if n, err := parsePositiveInt(value); err == nil {
			offset = n
		}
	}
	return limit, offset
}

func parsePositiveInt(value string) (int, error) {
	var n int
	_, err := fmt.Sscan(value, &n)
	if err != nil || n < 0 {
		return 0, errors.New("not a non-negative integer")
	}
	return n, nil
}
