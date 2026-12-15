package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
)

type notificationResponse struct {
	ID        string          `json:"id"`
	Type      string          `json:"type"`
	Title     string          `json:"title"`
	Body      string          `json:"body"`
	Metadata  json.RawMessage `json:"metadata"`
	ReadAt    *time.Time      `json:"read_at"`
	CreatedAt time.Time       `json:"created_at"`
}

type notificationPreferencesResponse struct {
	EmailKYC            bool `json:"email_kyc"`
	EmailSalaryReceived bool `json:"email_salary_received"`
	EmailReceipt        bool `json:"email_receipt"`
	EmailTransferFailed bool `json:"email_transfer_failed"`
	EmailMonthlySummary bool `json:"email_monthly_summary"`
	InAppEnabled        bool `json:"in_app_enabled"`
}

func (s *Server) listNotifications(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	rows, err := s.db.Query(r.Context(), `
		SELECT id::text, type, title, body, metadata, read_at, created_at
		FROM notifications
		WHERE user_id = $1
		ORDER BY created_at DESC
		LIMIT 50`, user.ID)
	if err != nil {
		s.logRequestError(r, err, "list notifications failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load notifications.", nil)
		return
	}
	defer rows.Close()

	items := []notificationResponse{}
	for rows.Next() {
		var n notificationResponse
		if err := rows.Scan(&n.ID, &n.Type, &n.Title, &n.Body, &n.Metadata, &n.ReadAt, &n.CreatedAt); err != nil {
			s.logRequestError(r, err, "notification scan failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load notifications.", nil)
			return
		}
		items = append(items, n)
	}
	JSON(w, r, http.StatusOK, map[string]any{"notifications": items})
}

func (s *Server) markNotificationRead(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	id := chi.URLParam(r, "id")
	if !isUUID(id) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid notification id.", nil)
		return
	}
	tag, err := s.db.Exec(r.Context(), `
		UPDATE notifications SET read_at = now()
		WHERE id = $1 AND user_id = $2 AND read_at IS NULL`, id, user.ID)
	if err != nil {
		s.logRequestError(r, err, "mark notification read failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update the notification.", nil)
		return
	}
	if tag.RowsAffected() == 0 {
		Error(w, r, http.StatusNotFound, "not_found", "Notification not found.", nil)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) markAllNotificationsRead(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	if _, err := s.db.Exec(r.Context(), `
		UPDATE notifications SET read_at = now()
		WHERE user_id = $1 AND read_at IS NULL`, user.ID); err != nil {
		s.logRequestError(r, err, "mark all notifications read failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update notifications.", nil)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) getNotificationPreferences(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	prefs := s.loadNotificationPreferences(r.Context(), user.ID)
	JSON(w, r, http.StatusOK, map[string]any{"preferences": prefs})
}

type notificationPreferencesPayload struct {
	EmailKYC            *bool `json:"email_kyc"`
	EmailSalaryReceived *bool `json:"email_salary_received"`
	EmailReceipt        *bool `json:"email_receipt"`
	EmailTransferFailed *bool `json:"email_transfer_failed"`
	EmailMonthlySummary *bool `json:"email_monthly_summary"`
	InAppEnabled        *bool `json:"in_app_enabled"`
}

func (s *Server) updateNotificationPreferences(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	var req notificationPreferencesPayload
	if !decodeJSON(w, r, &req) {
		return
	}
	current := s.loadNotificationPreferences(r.Context(), user.ID)
	emailKYC := valueOr(req.EmailKYC, current.EmailKYC)
	emailSalary := valueOr(req.EmailSalaryReceived, current.EmailSalaryReceived)
	emailReceipt := valueOr(req.EmailReceipt, current.EmailReceipt)
	emailTransfer := valueOr(req.EmailTransferFailed, current.EmailTransferFailed)
	emailMonthly := valueOr(req.EmailMonthlySummary, current.EmailMonthlySummary)
	inApp := valueOr(req.InAppEnabled, current.InAppEnabled)

	_, err := s.db.Exec(r.Context(), `
		INSERT INTO notification_preferences
			(user_id, email_kyc, email_salary_received, email_receipt, email_transfer_failed, email_monthly_summary, in_app_enabled)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		ON CONFLICT (user_id) DO UPDATE SET
			email_kyc = EXCLUDED.email_kyc,
			email_salary_received = EXCLUDED.email_salary_received,
			email_receipt = EXCLUDED.email_receipt,
			email_transfer_failed = EXCLUDED.email_transfer_failed,
			email_monthly_summary = EXCLUDED.email_monthly_summary,
			in_app_enabled = EXCLUDED.in_app_enabled`,
		user.ID, emailKYC, emailSalary, emailReceipt, emailTransfer, emailMonthly, inApp)
	if err != nil {
		s.logRequestError(r, err, "update notification preferences failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update preferences.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"preferences": s.loadNotificationPreferences(r.Context(), user.ID)})
}

func valueOr(value *bool, fallback bool) bool {
	if value == nil {
		return fallback
	}
	return *value
}

// loadNotificationPreferences returns the user's preferences, defaulting every
// channel to enabled when no row exists.
func (s *Server) loadNotificationPreferences(ctx context.Context, userID string) notificationPreferencesResponse {
	var prefs notificationPreferencesResponse
	err := s.db.QueryRow(ctx, `
		SELECT email_kyc, email_salary_received, email_receipt, email_transfer_failed, email_monthly_summary, in_app_enabled
		FROM notification_preferences WHERE user_id = $1`, userID).
		Scan(&prefs.EmailKYC, &prefs.EmailSalaryReceived, &prefs.EmailReceipt, &prefs.EmailTransferFailed, &prefs.EmailMonthlySummary, &prefs.InAppEnabled)
	if err != nil {
		return notificationPreferencesResponse{
			EmailKYC: true, EmailSalaryReceived: true, EmailReceipt: true,
			EmailTransferFailed: true, EmailMonthlySummary: true, InAppEnabled: true,
		}
	}
	return prefs
}

// notifyUser records an in-app notification and, when the matching email
// preference is enabled and the address is verified, sends an email.
func (s *Server) notifyUser(ctx context.Context, userID, eventKey, typ, title, body, emailSubject, emailText string) {
	var email, firstName string
	var verifiedAt *time.Time
	if err := s.db.QueryRow(ctx, `SELECT email, first_name, email_verified_at FROM users WHERE id = $1 AND status = 'active'`, userID).
		Scan(&email, &firstName, &verifiedAt); err != nil {
		return
	}
	prefs := s.loadNotificationPreferences(ctx, userID)

	if prefs.InAppEnabled {
		_, _ = s.db.Exec(ctx, `
			INSERT INTO notifications (user_id, event_key, type, title, body)
			VALUES ($1, $2, $3, $4, $5)
			ON CONFLICT (user_id, event_key) DO NOTHING`,
			userID, eventKey, typ, title, body)
	}

	if emailSubject == "" || verifiedAt == nil || s.mailer == nil {
		return
	}
	sendEmail := false
	switch typ {
	case "kyc_approved", "kyc_action_required":
		sendEmail = prefs.EmailKYC
	case "salary_received":
		sendEmail = prefs.EmailSalaryReceived
	case "transfer_succeeded", "split_receipt":
		sendEmail = prefs.EmailReceipt
	case "transfer_failed", "transfer_reversed":
		sendEmail = prefs.EmailTransferFailed
	}
	if !sendEmail {
		return
	}
	go func() {
		mailCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		if err := s.mailer.SendNotification(mailCtx, email, firstName, emailSubject, emailText); err != nil {
			s.log.Error("notification email failed", "type", typ, "error", err)
		}
	}()
}
