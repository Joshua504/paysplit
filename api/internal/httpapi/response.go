package httpapi

import (
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5/middleware"
)

// ErrorBody is the single error shape used across the API.
type ErrorBody struct {
	Code      string            `json:"code"`
	Message   string            `json:"message"`
	Fields    map[string]string `json:"fields,omitempty"`
	RequestID string            `json:"request_id,omitempty"`
}

func JSON(w http.ResponseWriter, r *http.Request, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if v == nil {
		return
	}
	if err := json.NewEncoder(w).Encode(v); err != nil {
		// The status line is already written; log-only from the caller side.
		_ = err
	}
}

func Error(w http.ResponseWriter, r *http.Request, status int, code, message string, fields map[string]string) {
	JSON(w, r, status, ErrorBody{
		Code:      code,
		Message:   message,
		Fields:    fields,
		RequestID: middleware.GetReqID(r.Context()),
	})
}
