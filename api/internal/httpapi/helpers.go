package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/mail"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5/middleware"

	"paysplit/api/internal/auth"
)

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(dst); err != nil {
		Error(w, r, http.StatusBadRequest, "invalid_json", "The request body is not valid JSON.", nil)
		return false
	}
	return true
}

// allow applies a fixed-window rate limit and writes a 429 when blocked.
func (s *Server) allow(w http.ResponseWriter, r *http.Request, key string, limit int, window time.Duration) bool {
	ok, retry := s.limiter.Allow(key, limit, window)
	if ok {
		return true
	}
	seconds := int(retry.Seconds())
	if seconds < 1 {
		seconds = 1
	}
	w.Header().Set("Retry-After", strconv.Itoa(seconds))
	Error(w, r, http.StatusTooManyRequests, "rate_limited", "Too many attempts. Try again shortly.", nil)
	return false
}

func ipKey(r *http.Request, prefix string) string {
	return prefix + ":ip:" + clientIP(r)
}

func validEmail(value string) bool {
	value = strings.TrimSpace(value)
	if len(value) < 5 || len(value) > 254 || strings.ContainsAny(value, " \t\r\n") {
		return false
	}
	addr, err := mail.ParseAddress(value)
	if err != nil {
		return false
	}
	return strings.EqualFold(addr.Address, value) && strings.Count(value, "@") == 1
}

func normalizeName(value string) (string, bool) {
	value = strings.TrimSpace(value)
	if value == "" || len([]rune(value)) > 80 {
		return "", false
	}
	return value, true
}

var phonePattern = regexp.MustCompile(`^\+[1-9][0-9]{7,14}$`)

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// normalizePhone converts Nigerian local formats to E.164.
func normalizePhone(value string) (string, bool) {
	value = strings.TrimSpace(value)
	if value == "" {
		return "", true
	}
	var b strings.Builder
	for _, r := range value {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		} else if r == '+' && b.Len() == 0 {
			b.WriteRune(r)
		}
	}
	digits := b.String()
	switch {
	case strings.HasPrefix(digits, "+"):
		// keep as supplied
	case strings.HasPrefix(digits, "234") && len(digits) == 13:
		digits = "+" + digits
	case strings.HasPrefix(digits, "0") && len(digits) == 11:
		digits = "+234" + digits[1:]
	case len(digits) == 10:
		digits = "+234" + digits
	}
	if !phonePattern.MatchString(digits) {
		return "", false
	}
	return digits, true
}

func isUUID(value string) bool {
	return uuidPattern.MatchString(value)
}

func maskAccountNumber(accountNumber string) string {
	if len(accountNumber) <= 4 {
		return "****"
	}
	return "****" + accountNumber[len(accountNumber)-4:]
}

func requestID(r *http.Request) string {
	return middleware.GetReqID(r.Context())
}

// isUniqueViolation reports a Postgres 23505 constraint error.
func isUniqueViolation(err error) bool {
	type sqlState interface{ SQLState() string }
	var state sqlState
	return errors.As(err, &state) && state.SQLState() == "23505"
}

func passwordError(err error) (string, string) {
	if errors.Is(err, auth.ErrWeakPassword) {
		return "Weak password", "Use at least 8 characters with a letter and a number."
	}
	return "Invalid password", "Choose a different password."
}
