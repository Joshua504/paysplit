package httpapi

import (
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"paysplit/api/internal/auth"
)

const (
	otpTTL         = 10 * time.Minute
	resetTokenTTL  = 30 * time.Minute
	maxOTPAttempts = 5
)

type registerRequest struct {
	FirstName string `json:"first_name"`
	LastName  string `json:"last_name"`
	Email     string `json:"email"`
	Password  string `json:"password"`
	Confirm   string `json:"password_confirmation"`
}

func (s *Server) register(w http.ResponseWriter, r *http.Request) {
	if !s.allow(w, r, ipKey(r, "register"), 5, time.Hour) {
		return
	}
	var req registerRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	firstName, ok := normalizeName(req.FirstName)
	if !ok {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter your first name.", map[string]string{"first_name": "Enter your first name."})
		return
	}
	lastName, ok := normalizeName(req.LastName)
	if !ok {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter your last name.", map[string]string{"last_name": "Enter your last name."})
		return
	}
	email := auth.NormalizeEmail(req.Email)
	if !validEmail(email) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a valid email address.", map[string]string{"email": "Enter a valid email address."})
		return
	}
	if req.Confirm != "" && req.Password != req.Confirm {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Passwords do not match.", map[string]string{"password_confirmation": "Passwords do not match."})
		return
	}
	if err := auth.ValidatePassword(req.Password); err != nil {
		title, detail := passwordError(err)
		Error(w, r, http.StatusUnprocessableEntity, "weak_password", title, map[string]string{"password": detail})
		return
	}
	if !s.allow(w, r, "register:email:"+email, 3, time.Hour) {
		return
	}

	passwordHash, err := auth.HashPassword(req.Password)
	if err != nil {
		s.logRequestError(r, err, "hash password failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create your account.", nil)
		return
	}
	code, err := auth.NewOTP()
	if err != nil {
		s.logRequestError(r, err, "generate otp failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create your account.", nil)
		return
	}

	ctx := r.Context()
	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.logRequestError(r, err, "begin registration failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create your account.", nil)
		return
	}
	defer tx.Rollback(ctx)

	var userID string
	err = tx.QueryRow(ctx, `
		INSERT INTO users (first_name, last_name, email, password_hash, country)
		VALUES ($1, $2, $3, $4, 'NG')
		RETURNING id::text`,
		firstName, lastName, email, passwordHash).Scan(&userID)
	if err != nil {
		if isUniqueViolation(err) {
			Error(w, r, http.StatusConflict, "email_taken", "An account with this email already exists.", map[string]string{"email": "Try signing in instead."})
			return
		}
		s.logRequestError(r, err, "insert user failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create your account.", nil)
		return
	}
	if _, err := tx.Exec(ctx, `INSERT INTO notification_preferences (user_id) VALUES ($1)`, userID); err != nil {
		s.logRequestError(r, err, "insert preferences failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create your account.", nil)
		return
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at)
		VALUES ($1, 'verify_email', $2, $3)`,
		userID, auth.HashCode(s.cfg.SessionSecret, email, code), time.Now().Add(otpTTL)); err != nil {
		s.logRequestError(r, err, "insert verification token failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create your account.", nil)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		s.logRequestError(r, err, "commit registration failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create your account.", nil)
		return
	}

	// Email failure must not roll back the account; the user can resend.
	mailCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
	defer cancel()
	if err := s.mailer.SendVerificationCode(mailCtx, email, firstName, code); err != nil {
		s.log.Error("verification email failed", "user_id", userID, "error", err)
	}

	JSON(w, r, http.StatusCreated, map[string]any{
		"email":                 email,
		"verification_required": true,
		"message":               "We sent a six-digit code to your email.",
	})
}

type verifyEmailRequest struct {
	Email string `json:"email"`
	Code  string `json:"code"`
}

func (s *Server) verifyEmail(w http.ResponseWriter, r *http.Request) {
	if !s.allow(w, r, ipKey(r, "verify"), 30, 15*time.Minute) {
		return
	}
	var req verifyEmailRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	email := auth.NormalizeEmail(req.Email)
	code := strings.TrimSpace(req.Code)
	if !validEmail(email) || len(code) != 6 {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter the six-digit code.", map[string]string{"code": "Enter the six-digit code."})
		return
	}
	if !s.allow(w, r, "verify:email:"+email, 10, 15*time.Minute) {
		return
	}

	ctx := r.Context()
	var userID string
	var verified bool
	err := s.db.QueryRow(ctx, `SELECT id::text, email_verified_at IS NOT NULL FROM users WHERE lower(email) = lower($1) AND status = 'active'`, email).Scan(&userID, &verified)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusUnprocessableEntity, "invalid_code", "That code is not valid or has expired.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "verify email lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not verify your email.", nil)
		return
	}
	if verified {
		Error(w, r, http.StatusConflict, "already_verified", "This email is already verified. Sign in instead.", nil)
		return
	}

	var tokenID, tokenHash string
	var attempts int
	var expiresAt time.Time
	err = s.db.QueryRow(ctx, `
		SELECT id::text, token_hash, attempts, expires_at
		FROM auth_tokens
		WHERE user_id = $1 AND purpose = 'verify_email' AND used_at IS NULL
		ORDER BY created_at DESC LIMIT 1`, userID).
		Scan(&tokenID, &tokenHash, &attempts, &expiresAt)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusUnprocessableEntity, "invalid_code", "That code is not valid or has expired.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "verification token lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not verify your email.", nil)
		return
	}
	if time.Now().After(expiresAt) {
		_, _ = s.db.Exec(ctx, `UPDATE auth_tokens SET used_at = now() WHERE id = $1`, tokenID)
		Error(w, r, http.StatusGone, "code_expired", "That code has expired. Request a new one.", nil)
		return
	}
	if attempts >= maxOTPAttempts {
		Error(w, r, http.StatusTooManyRequests, "code_attempts", "Too many incorrect attempts. Request a new code.", nil)
		return
	}

	expected := auth.HashCode(s.cfg.SessionSecret, email, code)
	if subtle.ConstantTimeCompare([]byte(expected), []byte(tokenHash)) != 1 {
		_, _ = s.db.Exec(ctx, `UPDATE auth_tokens SET attempts = attempts + 1 WHERE id = $1`, tokenID)
		Error(w, r, http.StatusUnprocessableEntity, "invalid_code", "That code is not correct.", nil)
		return
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.logRequestError(r, err, "begin verify failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not verify your email.", nil)
		return
	}
	defer tx.Rollback(ctx)

	if _, err := tx.Exec(ctx, `UPDATE auth_tokens SET used_at = now() WHERE id = $1`, tokenID); err != nil {
		s.logRequestError(r, err, "consume verification token failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not verify your email.", nil)
		return
	}
	if _, err := tx.Exec(ctx, `UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1`, userID); err != nil {
		s.logRequestError(r, err, "mark email verified failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not verify your email.", nil)
		return
	}
	if _, err := tx.Exec(ctx, `UPDATE auth_tokens SET used_at = now() WHERE user_id = $1 AND purpose = 'verify_email' AND used_at IS NULL`, userID); err != nil {
		s.logRequestError(r, err, "expire verification tokens failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not verify your email.", nil)
		return
	}

	rawToken, expires, err := s.createSession(ctx, tx, userID, r)
	if err != nil {
		s.logRequestError(r, err, "create session failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not start your session.", nil)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		s.logRequestError(r, err, "commit verify failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not verify your email.", nil)
		return
	}
	s.setSessionCookie(w, rawToken, expires)

	user, err := s.userByID(ctx, s.db, userID)
	if err != nil {
		s.logRequestError(r, err, "load verified user failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Email verified, but the profile could not be loaded.", nil)
		return
	}
	s.limiter.Reset("verify:email:" + email)
	JSON(w, r, http.StatusOK, map[string]any{"user": user})
}

type resendRequest struct {
	Email string `json:"email"`
}

func (s *Server) resendVerification(w http.ResponseWriter, r *http.Request) {
	if !s.allow(w, r, ipKey(r, "resend"), 10, time.Hour) {
		return
	}
	var req resendRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	email := auth.NormalizeEmail(req.Email)
	if !validEmail(email) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a valid email address.", map[string]string{"email": "Enter a valid email address."})
		return
	}
	if !s.allow(w, r, "resend:email:"+email, 3, 15*time.Minute) {
		return
	}

	ctx := r.Context()
	var userID, firstName string
	var verified bool
	err := s.db.QueryRow(ctx, `SELECT id::text, first_name, email_verified_at IS NOT NULL FROM users WHERE lower(email) = lower($1) AND status = 'active'`, email).
		Scan(&userID, &firstName, &verified)
	if err == nil && !verified {
		code, codeErr := auth.NewOTP()
		if codeErr == nil {
			tx, txErr := s.db.Begin(ctx)
			if txErr == nil {
				defer tx.Rollback(ctx)
				_, _ = tx.Exec(ctx, `UPDATE auth_tokens SET used_at = now() WHERE user_id = $1 AND purpose = 'verify_email' AND used_at IS NULL`, userID)
				_, insertErr := tx.Exec(ctx, `
					INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at)
					VALUES ($1, 'verify_email', $2, $3)`,
					userID, auth.HashCode(s.cfg.SessionSecret, email, code), time.Now().Add(otpTTL))
				if insertErr == nil && tx.Commit(ctx) == nil {
					mailCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
					defer cancel()
					if err := s.mailer.SendVerificationCode(mailCtx, email, firstName, code); err != nil {
						s.log.Error("resend verification email failed", "user_id", userID, "error", err)
					}
				}
			}
		}
	}

	JSON(w, r, http.StatusAccepted, map[string]any{"message": "If the email needs verification, a new code is on its way."})
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	if !s.allow(w, r, ipKey(r, "login"), 20, 15*time.Minute) {
		return
	}
	var req loginRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	email := auth.NormalizeEmail(req.Email)
	if req.Password == "" || !validEmail(email) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter your email and password.", nil)
		return
	}
	if !s.allow(w, r, "login:email:"+email, 10, 15*time.Minute) {
		return
	}

	ctx := r.Context()
	var userID, passwordHash string
	var verified bool
	var status string
	err := s.db.QueryRow(ctx, `
		SELECT id::text, password_hash, email_verified_at IS NOT NULL, status
		FROM users WHERE lower(email) = lower($1)`, email).
		Scan(&userID, &passwordHash, &verified, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		auth.VerifyDummy(req.Password)
		Error(w, r, http.StatusUnauthorized, "invalid_credentials", "Email or password is incorrect.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "login lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not sign you in.", nil)
		return
	}
	ok, verifyErr := auth.VerifyPassword(passwordHash, req.Password)
	if verifyErr != nil || !ok {
		Error(w, r, http.StatusUnauthorized, "invalid_credentials", "Email or password is incorrect.", nil)
		return
	}
	if status != "active" {
		Error(w, r, http.StatusForbidden, "account_closed", "This account is closed.", nil)
		return
	}
	if !verified {
		Error(w, r, http.StatusForbidden, "email_unverified", "Verify your email before signing in.", nil)
		return
	}

	rawToken, expires, err := s.createSession(ctx, s.db, userID, r)
	if err != nil {
		s.logRequestError(r, err, "create login session failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not start your session.", nil)
		return
	}
	s.setSessionCookie(w, rawToken, expires)
	s.limiter.Reset("login:email:" + email)
	s.writeAudit(ctx, r, "user", userID, "user_login", "user", userID, nil)

	user, err := s.userByID(ctx, s.db, userID)
	if err != nil {
		s.logRequestError(r, err, "load login user failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Signed in, but the profile could not be loaded.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"user": user})
}

func (s *Server) logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(sessionCookieName); err == nil && cookie.Value != "" {
		_, _ = s.db.Exec(r.Context(), `DELETE FROM sessions WHERE token_hash = $1`, auth.HashToken(cookie.Value))
	}
	s.clearSessionCookie(w)
	w.WriteHeader(http.StatusNoContent)
}

type forgotPasswordRequest struct {
	Email string `json:"email"`
}

func (s *Server) forgotPassword(w http.ResponseWriter, r *http.Request) {
	if !s.allow(w, r, ipKey(r, "forgot"), 10, time.Hour) {
		return
	}
	var req forgotPasswordRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	email := auth.NormalizeEmail(req.Email)
	if !validEmail(email) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a valid email address.", map[string]string{"email": "Enter a valid email address."})
		return
	}
	if !s.allow(w, r, "forgot:email:"+email, 3, 15*time.Minute) {
		return
	}

	ctx := r.Context()
	var userID, firstName, storedEmail string
	err := s.db.QueryRow(ctx, `SELECT id::text, first_name, email FROM users WHERE lower(email) = lower($1) AND status = 'active'`, email).
		Scan(&userID, &firstName, &storedEmail)
	if err == nil {
		rawToken, tokenErr := auth.RandomToken(32)
		if tokenErr == nil {
			tx, txErr := s.db.Begin(ctx)
			if txErr == nil {
				defer tx.Rollback(ctx)
				_, _ = tx.Exec(ctx, `UPDATE auth_tokens SET used_at = now() WHERE user_id = $1 AND purpose = 'reset_password' AND used_at IS NULL`, userID)
				_, insertErr := tx.Exec(ctx, `
					INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at)
					VALUES ($1, 'reset_password', $2, $3)`,
					userID, auth.HashToken(rawToken), time.Now().Add(resetTokenTTL))
				if insertErr == nil && tx.Commit(ctx) == nil {
					link := fmt.Sprintf("%s/reset-password?token=%s", strings.TrimRight(s.cfg.AppURL, "/"), url.QueryEscape(rawToken))
					mailCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
					defer cancel()
					if err := s.mailer.SendPasswordReset(mailCtx, storedEmail, firstName, link); err != nil {
						s.log.Error("password reset email failed", "user_id", userID, "error", err)
					}
				}
			}
		}
	}

	JSON(w, r, http.StatusAccepted, map[string]any{"message": "If an account exists for that email, a reset link is on its way."})
}

type resetPasswordRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
	Confirm  string `json:"password_confirmation"`
}

func (s *Server) resetPassword(w http.ResponseWriter, r *http.Request) {
	if !s.allow(w, r, ipKey(r, "reset"), 10, 15*time.Minute) {
		return
	}
	var req resetPasswordRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.Token == "" {
		Error(w, r, http.StatusBadRequest, "invalid_token", "This reset link is invalid.", nil)
		return
	}
	if req.Confirm != "" && req.Password != req.Confirm {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Passwords do not match.", map[string]string{"password_confirmation": "Passwords do not match."})
		return
	}
	if err := auth.ValidatePassword(req.Password); err != nil {
		title, detail := passwordError(err)
		Error(w, r, http.StatusUnprocessableEntity, "weak_password", title, map[string]string{"password": detail})
		return
	}

	ctx := r.Context()
	var tokenID, userID string
	err := s.db.QueryRow(ctx, `
		SELECT id::text, user_id::text FROM auth_tokens
		WHERE token_hash = $1 AND purpose = 'reset_password' AND used_at IS NULL AND expires_at > now()`,
		auth.HashToken(req.Token)).Scan(&tokenID, &userID)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusBadRequest, "invalid_token", "This reset link is invalid or has expired.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "reset token lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not reset your password.", nil)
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
		s.logRequestError(r, err, "begin reset failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not reset your password.", nil)
		return
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `UPDATE users SET password_hash = $1 WHERE id = $2`, passwordHash, userID); err != nil {
		s.logRequestError(r, err, "update password failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not reset your password.", nil)
		return
	}
	if _, err := tx.Exec(ctx, `UPDATE auth_tokens SET used_at = now() WHERE user_id = $1 AND purpose = 'reset_password' AND used_at IS NULL`, userID); err != nil {
		s.logRequestError(r, err, "consume reset token failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not reset your password.", nil)
		return
	}
	if _, err := tx.Exec(ctx, `DELETE FROM sessions WHERE user_id = $1`, userID); err != nil {
		s.logRequestError(r, err, "revoke sessions failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not reset your password.", nil)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		s.logRequestError(r, err, "commit reset failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not reset your password.", nil)
		return
	}
	s.writeAudit(ctx, r, "user", userID, "user_password_reset", "user", userID, nil)

	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	JSON(w, r, http.StatusOK, map[string]any{"user": userFrom(r.Context())})
}

type updateProfileRequest struct {
	FirstName *string `json:"first_name"`
	LastName  *string `json:"last_name"`
	Phone     *string `json:"phone"`
	Country   *string `json:"country"`
}

func (s *Server) updateProfile(w http.ResponseWriter, r *http.Request) {
	var req updateProfileRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	current := userFrom(r.Context())
	firstName, lastName := current.FirstName, current.LastName
	phone := ""
	if current.Phone != nil {
		phone = *current.Phone
	}
	country := current.Country

	if req.FirstName != nil {
		var ok bool
		firstName, ok = normalizeName(*req.FirstName)
		if !ok {
			Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter your first name.", map[string]string{"first_name": "Enter your first name."})
			return
		}
	}
	if req.LastName != nil {
		var ok bool
		lastName, ok = normalizeName(*req.LastName)
		if !ok {
			Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter your last name.", map[string]string{"last_name": "Enter your last name."})
			return
		}
	}
	if req.Phone != nil {
		normalized, ok := normalizePhone(*req.Phone)
		if !ok {
			Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a valid phone number.", map[string]string{"phone": "Include the country code, e.g. +2348034567890."})
			return
		}
		phone = normalized
	}
	if req.Country != nil {
		country = strings.ToUpper(strings.TrimSpace(*req.Country))
		if country != "NG" {
			Error(w, r, http.StatusUnprocessableEntity, "validation_error", "PaySplit is available in Nigeria only.", map[string]string{"country": "Select Nigeria."})
			return
		}
	}

	var phoneValue any
	if phone != "" {
		phoneValue = phone
	}
	ctx := r.Context()
	var updated User
	var verifiedAt *time.Time
	err := s.db.QueryRow(ctx, `
		UPDATE users
		SET first_name = $1, last_name = $2, phone = $3, country = $4
		WHERE id = $5
		RETURNING id::text, first_name, last_name, email, phone, country,
		          kyc_status, email_verified_at, created_at`,
		firstName, lastName, phoneValue, country, current.ID).
		Scan(&updated.ID, &updated.FirstName, &updated.LastName, &updated.Email, &updated.Phone, &updated.Country,
			&updated.KYCStatus, &verifiedAt, &updated.CreatedAt)
	if err != nil {
		s.logRequestError(r, err, "update profile failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not save your profile.", nil)
		return
	}
	if verifiedAt != nil {
		updated.EmailVerified = true
		updated.EmailVerifiedAt = verifiedAt
	}
	JSON(w, r, http.StatusOK, map[string]any{"user": &updated})
}
