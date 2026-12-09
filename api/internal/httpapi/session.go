package httpapi

import (
	"context"
	"errors"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"paysplit/api/internal/auth"
)

const (
	sessionCookieName = "ps_session"
	sessionTTL        = 30 * 24 * time.Hour
)

type User struct {
	ID              string     `json:"id"`
	FirstName       string     `json:"first_name"`
	LastName        string     `json:"last_name"`
	Email           string     `json:"email"`
	Phone           *string    `json:"phone"`
	Country         string     `json:"country"`
	KYCStatus       string     `json:"kyc_status"`
	EmailVerified   bool       `json:"email_verified"`
	CreatedAt       time.Time  `json:"created_at"`
	EmailVerifiedAt *time.Time `json:"email_verified_at,omitempty"`
}

type userContextKey struct{}

func userFrom(ctx context.Context) *User {
	u, _ := ctx.Value(userContextKey{}).(*User)
	return u
}

func withUser(ctx context.Context, u *User) context.Context {
	return context.WithValue(ctx, userContextKey{}, u)
}

type execer interface {
	Exec(ctx context.Context, sql string, arguments ...any) (pgconn.CommandTag, error)
}

var _ execer = (pgx.Tx)(nil)

// createSession inserts a hashed session and returns the raw cookie value.
func (s *Server) createSession(ctx context.Context, q execer, userID string, r *http.Request) (string, time.Time, error) {
	raw, err := auth.RandomToken(32)
	if err != nil {
		return "", time.Time{}, err
	}
	expires := time.Now().Add(sessionTTL)
	ip := clientIP(r)
	ua := r.UserAgent()
	if len(ua) > 300 {
		ua = ua[:300]
	}
	var ipValue any
	if ip != "" {
		ipValue = ip
	}
	if _, err := q.Exec(ctx, `
		INSERT INTO sessions (user_id, token_hash, ip, user_agent, expires_at)
		VALUES ($1, $2, $3, $4, $5)`,
		userID, auth.HashToken(raw), ipValue, ua, expires); err != nil {
		return "", time.Time{}, err
	}
	return raw, expires, nil
}

func (s *Server) setSessionCookie(w http.ResponseWriter, token string, expires time.Time) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		Secure:   s.cfg.IsProduction(),
		SameSite: http.SameSiteLaxMode,
		Expires:  expires,
		MaxAge:   int(time.Until(expires).Seconds()),
	})
}

func (s *Server) clearSessionCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		Secure:   s.cfg.IsProduction(),
		SameSite: http.SameSiteLaxMode,
		MaxAge:   -1,
		Expires:  time.Unix(1, 0),
	})
}

func (s *Server) requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, err := s.currentUser(r)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				Error(w, r, http.StatusUnauthorized, "unauthorized", "Sign in to continue.", nil)
				return
			}
			s.logRequestError(r, err, "session lookup failed")
			Error(w, r, http.StatusInternalServerError, "session_error", "Could not check your session.", nil)
			return
		}
		next.ServeHTTP(w, r.WithContext(withUser(r.Context(), user)))
	})
}

func (s *Server) currentUser(r *http.Request) (*User, error) {
	cookie, err := r.Cookie(sessionCookieName)
	if err != nil || cookie.Value == "" {
		return nil, pgx.ErrNoRows
	}
	return s.userBySessionHash(r.Context(), auth.HashToken(cookie.Value))
}

func (s *Server) userBySessionHash(ctx context.Context, hash string) (*User, error) {
	var u User
	var verifiedAt *time.Time
	err := s.db.QueryRow(ctx, `
		SELECT u.id::text, u.first_name, u.last_name, u.email, u.phone, u.country,
		       u.kyc_status, u.email_verified_at, u.created_at
		FROM sessions s
		JOIN users u ON u.id = s.user_id
		WHERE s.token_hash = $1
		  AND s.expires_at > now()
		  AND u.status = 'active'`, hash).
		Scan(&u.ID, &u.FirstName, &u.LastName, &u.Email, &u.Phone, &u.Country,
			&u.KYCStatus, &verifiedAt, &u.CreatedAt)
	if err != nil {
		return nil, err
	}
	if verifiedAt != nil {
		u.EmailVerified = true
		u.EmailVerifiedAt = verifiedAt
	}
	return &u, nil
}

func (s *Server) userByID(ctx context.Context, q queryRower, id string) (*User, error) {
	var u User
	var verifiedAt *time.Time
	err := q.QueryRow(ctx, `
		SELECT id::text, first_name, last_name, email, phone, country,
		       kyc_status, email_verified_at, created_at
		FROM users WHERE id = $1`, id).
		Scan(&u.ID, &u.FirstName, &u.LastName, &u.Email, &u.Phone, &u.Country,
			&u.KYCStatus, &verifiedAt, &u.CreatedAt)
	if err != nil {
		return nil, err
	}
	if verifiedAt != nil {
		u.EmailVerified = true
		u.EmailVerifiedAt = verifiedAt
	}
	return &u, nil
}

type queryRower interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

var _ queryRower = (*pgxpool.Pool)(nil)

// requireApprovedKYC blocks money movement until identity verification is
// approved. Phase 3+ money routes mount behind this middleware.
func (s *Server) requireApprovedKYC(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user := userFrom(r.Context())
		if user == nil {
			Error(w, r, http.StatusUnauthorized, "unauthorized", "Sign in to continue.", nil)
			return
		}
		if user.KYCStatus != "approved" {
			Error(w, r, http.StatusForbidden, "kyc_required", "Complete identity verification before moving money.", nil)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func clientIP(r *http.Request) string {
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		return host
	}
	return strings.TrimSpace(r.RemoteAddr)
}
