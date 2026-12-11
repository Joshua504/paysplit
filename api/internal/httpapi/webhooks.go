package httpapi

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5"
)

type monnifyWebhook struct {
	EventType string `json:"eventType"`
	EventData struct {
		TransactionReference          string `json:"transactionReference"`
		PaymentReference              string `json:"paymentReference"`
		AccountReference              string `json:"accountReference"`
		PaymentStatus                 string `json:"paymentStatus"`
		AmountPaid                    any    `json:"amountPaid"`
		DestinationAccountInformation struct {
			AccountNumber string `json:"accountNumber"`
			BankCode      string `json:"bankCode"`
		} `json:"destinationAccountInformation"`
	} `json:"eventData"`
}

// receiveMonnifyWebhook verifies, stores and acknowledges a webhook exactly
// once. Money movement is intentionally not performed here: Phase 4 queues a
// job from the stored event so a slow provider call never delays the 200.
func (s *Server) receiveMonnifyWebhook(w http.ResponseWriter, r *http.Request) {
	raw, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		Error(w, r, http.StatusBadRequest, "invalid_body", "Could not read the request body.", nil)
		return
	}

	signature := r.Header.Get("monnify-signature")
	signatureValid := false
	if signature != "" {
		if s.monnify == nil || !s.monnify.VerifyWebhookSignature(raw, signature) {
			Error(w, r, http.StatusUnauthorized, "invalid_signature", "Webhook signature did not match.", nil)
			return
		}
		signatureValid = true
	} else if s.cfg.IsProduction() {
		// Monnify only signs live notifications; sandbox omits the header.
		Error(w, r, http.StatusUnauthorized, "missing_signature", "Webhook signature is required.", nil)
		return
	}

	var event monnifyWebhook
	if err := json.Unmarshal(raw, &event); err != nil {
		Error(w, r, http.StatusBadRequest, "invalid_json", "Webhook payload is not valid JSON.", nil)
		return
	}
	if event.EventType == "" {
		Error(w, r, http.StatusBadRequest, "invalid_event", "Webhook payload has no eventType.", nil)
		return
	}

	eventKey := strings.Join([]string{
		event.EventType,
		event.EventData.TransactionReference,
		event.EventData.PaymentReference,
		event.EventData.AccountReference,
	}, "|")
	if event.EventData.TransactionReference == "" &&
		event.EventData.PaymentReference == "" &&
		event.EventData.AccountReference == "" {
		sum := sha256.Sum256(raw)
		eventKey = event.EventType + "|" + hex.EncodeToString(sum[:])
	}

	var id string
	err = s.db.QueryRow(r.Context(), `
		INSERT INTO webhook_events (provider, event_key, event_type, payload, signature_valid)
		VALUES ('monnify', $1, $2, $3, $4)
		ON CONFLICT (provider, event_key) DO NOTHING
		RETURNING id`,
		eventKey, event.EventType, string(raw), signatureValid,
	).Scan(&id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			JSON(w, r, http.StatusOK, map[string]any{"received": true, "duplicate": true})
			return
		}
		s.log.Error("store monnify webhook failed",
			"error", err,
			"request_id", middleware.GetReqID(r.Context()),
			"event_type", event.EventType,
		)
		Error(w, r, http.StatusInternalServerError, "webhook_store_failed", "Could not store the webhook.", nil)
		return
	}

	// Process in the background so a slow provider call never delays the 200.
	// The worker loop is the retry path if this goroutine or the process dies.
	go func(eventID string) {
		ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
		defer cancel()
		if err := s.processAndMarkWebhook(ctx, eventID); err != nil {
			s.log.Error("process webhook failed", "event_id", eventID, "error", err)
		}
	}(id)

	JSON(w, r, http.StatusOK, map[string]any{"received": true, "duplicate": false})
}
