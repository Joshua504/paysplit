package httpapi

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"paysplit/api/internal/auth"
	"paysplit/api/internal/dojah"
)

type kycStatusResponse struct {
	Status         string     `json:"status"`
	Method         string     `json:"method,omitempty"`
	LivenessStatus string     `json:"liveness_status,omitempty"`
	NextStep       string     `json:"next_step"`
	PhoneRequired  bool       `json:"phone_required"`
	FailureReason  *string    `json:"failure_reason,omitempty"`
	SubmittedAt    *time.Time `json:"submitted_at,omitempty"`
	DecidedAt      *time.Time `json:"decided_at,omitempty"`
}

func (s *Server) kycStatus(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	status := kycStatusResponse{
		Status:        user.KYCStatus,
		NextStep:      nextKYStep(user, user.KYCStatus, "", ""),
		PhoneRequired: user.Phone == nil || strings.TrimSpace(*user.Phone) == "",
	}
	var method, verificationStatus, livenessStatus string
	var failure *string
	var submittedAt, decidedAt *time.Time
	err := s.db.QueryRow(r.Context(), `
		SELECT method, status, liveness_status, failure_reason, submitted_at, decided_at
		FROM kyc_verifications
		WHERE user_id = $1
		ORDER BY created_at DESC LIMIT 1`, user.ID).
		Scan(&method, &verificationStatus, &livenessStatus, &failure, &submittedAt, &decidedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		JSON(w, r, http.StatusOK, status)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "kyc status lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your verification status.", nil)
		return
	}
	status.Status = verificationStatus
	status.Method = method
	status.LivenessStatus = livenessStatus
	status.FailureReason = failure
	status.SubmittedAt = submittedAt
	status.DecidedAt = decidedAt
	status.NextStep = nextKYStep(user, verificationStatus, method, livenessStatus)
	JSON(w, r, http.StatusOK, status)
}

func nextKYStep(user *User, status, method, liveness string) string {
	if user.Phone == nil || strings.TrimSpace(*user.Phone) == "" {
		return "profile"
	}
	switch status {
	case "approved":
		return "complete"
	case "in_progress":
		return "liveness"
	case "action_required":
		if liveness == "failed" {
			return "liveness"
		}
		return "identity"
	case "pending_review":
		return "review"
	case "rejected":
		return "identity"
	default:
		return "identity"
	}
}

type identityRequest struct {
	Method     string `json:"method"`
	Identifier string `json:"identifier"`
}

var digitsOnly = regexp.MustCompile(`^[0-9]{11}$`)

func (s *Server) submitIdentity(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	if user.Phone == nil || strings.TrimSpace(*user.Phone) == "" {
		Error(w, r, http.StatusConflict, "profile_incomplete", "Add your phone number before verifying your identity.", nil)
		return
	}
	if user.KYCStatus == "approved" {
		Error(w, r, http.StatusConflict, "already_approved", "Your identity is already approved.", nil)
		return
	}
	if s.dojah == nil || !s.dojah.Configured() {
		Error(w, r, http.StatusServiceUnavailable, "kyc_unavailable", "Identity verification is not configured yet.", nil)
		return
	}
	if !s.allow(w, r, "kyc:identity:"+user.ID, 5, time.Hour) {
		return
	}

	var req identityRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	method := strings.ToLower(strings.TrimSpace(req.Method))
	identifier := strings.ReplaceAll(strings.TrimSpace(req.Identifier), " ", "")
	if method != "bvn" && method != "nin" {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Choose BVN or NIN.", map[string]string{"method": "Choose BVN or NIN."})
		return
	}
	if !digitsOnly.MatchString(identifier) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter the 11-digit number.", map[string]string{"identifier": "Enter the 11-digit number."})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 40*time.Second)
	defer cancel()

	var result *dojah.IdentityResult
	var err error
	if method == "bvn" {
		req := dojah.BVNRequest{BVN: identifier}
		if s.cfg.IsProduction() {
			req.FirstName = user.FirstName
			req.LastName = user.LastName
		}
		result, err = s.dojah.ValidateBVN(ctx, req)
	} else {
		req := dojah.NINRequest{NIN: identifier}
		if s.cfg.IsProduction() {
			req.FirstName = user.FirstName
			req.LastName = user.LastName
		}
		result, err = s.dojah.LookupNIN(ctx, req)
	}
	if err != nil {
		var apiErr *dojah.APIError
		if errors.As(err, &apiErr) {
			switch apiErr.StatusCode {
			case http.StatusBadRequest, http.StatusNotFound:
				message := "That BVN or NIN could not be verified."
				if !s.cfg.IsProduction() {
					message += " In the sandbox use BVN 22222222222 or NIN 70123456789."
				}
				Error(w, r, http.StatusUnprocessableEntity, "invalid_identifier", message, nil)
				return
			case http.StatusPaymentRequired:
				s.log.Error("dojah wallet balance is insufficient", "error", err)
				Error(w, r, http.StatusServiceUnavailable, "kyc_unavailable", "Identity verification is temporarily unavailable.", nil)
				return
			}
		}
		s.log.Error("dojah identity check failed", "user_id", user.ID, "method", method, "error", err)
		Error(w, r, http.StatusBadGateway, "kyc_provider_error", "The identity provider did not respond. Try again.", nil)
		return
	}

	decision, _ := json.Marshal(map[string]any{
		"matched": result.Matched,
		"fields":  result.Fields,
		"method":  method,
	})
	masked := result.IdentifierMasked
	if masked == "" {
		masked = dojah.MaskIdentifier(identifier)
	}
	identifierHash := auth.HashIdentifier(s.cfg.SessionSecret, method, identifier)

	status := "in_progress"
	livenessStatus := "pending"
	failureReason := ""
	if !result.Matched {
		status = "action_required"
		livenessStatus = "not_started"
		failureReason = "The name on this record does not match your profile."
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.logRequestError(r, err, "begin kyc identity failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not save your verification.", nil)
		return
	}
	defer tx.Rollback(ctx)

	var failure any
	if failureReason != "" {
		failure = failureReason
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO kyc_verifications
			(user_id, provider, method, status, identifier_masked, identifier_hash,
			 liveness_required, liveness_status, provider_decision, failure_reason, submitted_at, decided_at)
		VALUES ($1, 'dojah', $2, $3, $4, $5, true, $6, $7, $8, now(), $9)`,
		user.ID, method, status, masked, identifierHash, livenessStatus, string(decision), failure,
		decidedAtOrNil(status)); err != nil {
		s.logRequestError(r, err, "insert kyc verification failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not save your verification.", nil)
		return
	}
	if _, err := tx.Exec(ctx, `UPDATE users SET kyc_status = $1 WHERE id = $2`, status, user.ID); err != nil {
		s.logRequestError(r, err, "update kyc status failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not save your verification.", nil)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		s.logRequestError(r, err, "commit kyc identity failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not save your verification.", nil)
		return
	}

	if !result.Matched {
		s.writeAudit(ctx, r, "user", user.ID, "kyc_identity_mismatch", "user", user.ID, map[string]any{"method": method, "masked": masked})
		s.notifyUser(ctx, user.ID, "kyc-mismatch:"+time.Now().UTC().Format("20060102150405"),
			"kyc_action_required", "Identity verification needs attention", failureReason,
			"Action required on your PaySplit verification", failureReason)
		Error(w, r, http.StatusUnprocessableEntity, "kyc_mismatch", failureReason, map[string]string{"identifier": "Check the number and your profile name."})
		return
	}
	s.writeAudit(ctx, r, "user", user.ID, "kyc_identity_matched", "user", user.ID, map[string]any{"method": method, "masked": masked})
	JSON(w, r, http.StatusOK, map[string]any{
		"status":    status,
		"next_step": "liveness",
		"method":    method,
		"liveness":  livenessStatus,
		"masked":    masked,
		"message":   "Identity matched. Complete the liveness check.",
	})
}

func decidedAtOrNil(status string) any {
	if status == "approved" || status == "rejected" {
		return time.Now()
	}
	return nil
}

type livenessRequest struct {
	ImageBase64 string `json:"image_base64"`
}

func (s *Server) submitLiveness(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	if s.dojah == nil || !s.dojah.Configured() {
		Error(w, r, http.StatusServiceUnavailable, "kyc_unavailable", "Identity verification is not configured yet.", nil)
		return
	}
	if !s.allow(w, r, "kyc:liveness:"+user.ID, 10, time.Hour) {
		return
	}
	var req livenessRequest
	if !decodeJSON(w, r, &req) {
		return
	}
	image := strings.TrimSpace(req.ImageBase64)
	if i := strings.Index(image, ","); i >= 0 && strings.HasPrefix(image, "data:") {
		image = image[i+1:]
	}
	raw, err := base64.StdEncoding.DecodeString(image)
	if err != nil || len(raw) < 1024 || len(raw) > 2<<20 {
		Error(w, r, http.StatusUnprocessableEntity, "invalid_image", "Take a clear selfie and try again.", nil)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 40*time.Second)
	defer cancel()

	var verificationID, status, method string
	err = s.db.QueryRow(ctx, `
		SELECT id::text, status, method FROM kyc_verifications
		WHERE user_id = $1
		  AND status IN ('in_progress', 'action_required')
		  AND liveness_status <> 'passed'
		  AND COALESCE(provider_decision->>'matched', 'false') = 'true'
		ORDER BY created_at DESC LIMIT 1`, user.ID).
		Scan(&verificationID, &status, &method)
	if errors.Is(err, pgx.ErrNoRows) {
		if user.KYCStatus == "approved" {
			Error(w, r, http.StatusConflict, "already_approved", "Your identity is already approved.", nil)
		} else {
			Error(w, r, http.StatusConflict, "identity_required", "Verify your BVN or NIN before the liveness check.", nil)
		}
		return
	}
	if err != nil {
		s.logRequestError(r, err, "liveness lookup failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your verification.", nil)
		return
	}

	result, err := s.dojah.CheckLiveness(ctx, image)
	if err != nil {
		s.log.Error("dojah liveness check failed", "user_id", user.ID, "error", err)
		Error(w, r, http.StatusBadGateway, "kyc_provider_error", "The liveness provider did not respond. Try again.", nil)
		return
	}

	decision, _ := json.Marshal(map[string]any{
		"liveness_checked": true,
		"passed":           result.Passed,
		"probability":      result.Probability,
		"face_detected":    result.FaceDetected,
		"method":           method,
	})
	newStatus := "approved"
	livenessStatus := "passed"
	failureReason := ""
	message := "Identity approved."
	if !result.Passed {
		newStatus = "action_required"
		livenessStatus = "failed"
		failureReason = "Liveness check failed. Try again in better light and keep your face inside the frame."
		message = failureReason
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		s.logRequestError(r, err, "begin liveness failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not save the liveness result.", nil)
		return
	}
	defer tx.Rollback(ctx)
	var failure any
	if failureReason != "" {
		failure = failureReason
	}
	var decided any
	if newStatus == "approved" {
		decided = time.Now()
	}
	if _, err := tx.Exec(ctx, `
		UPDATE kyc_verifications
		SET status = $1, liveness_status = $2, failure_reason = $3,
		    provider_decision = COALESCE(provider_decision, '{}'::jsonb) || $4::jsonb,
		    decided_at = $5
		WHERE id = $6`,
		newStatus, livenessStatus, failure, string(decision), decided, verificationID); err != nil {
		s.logRequestError(r, err, "update liveness failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not save the liveness result.", nil)
		return
	}
	if _, err := tx.Exec(ctx, `UPDATE users SET kyc_status = $1 WHERE id = $2`, newStatus, user.ID); err != nil {
		s.logRequestError(r, err, "update user kyc failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not save the liveness result.", nil)
		return
	}
	if err := tx.Commit(ctx); err != nil {
		s.logRequestError(r, err, "commit liveness failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not save the liveness result.", nil)
		return
	}

	s.writeAudit(ctx, r, "user", user.ID, "kyc_liveness_"+livenessStatus, "user", user.ID, map[string]any{
		"status": newStatus, "method": method, "probability": result.Probability,
	})
	if newStatus == "approved" {
		s.notifyUser(ctx, user.ID, "kyc-approved:"+verificationID,
			"kyc_approved", "Identity approved",
			"Your identity is verified. You can now provision your salary account and run splits.",
			"Your PaySplit identity is approved",
			"Your identity verification is complete. Sign in to set up your salary account and split rules.")
	} else {
		s.notifyUser(ctx, user.ID, "kyc-liveness-failed:"+verificationID+":"+time.Now().UTC().Format("150405"),
			"kyc_action_required", "Liveness check needs another try", failureReason,
			"Action required on your PaySplit verification", failureReason)
	}

	JSON(w, r, http.StatusOK, map[string]any{
		"status":          newStatus,
		"liveness_status": livenessStatus,
		"message":         message,
		"next_step":       nextKYStep(user, newStatus, method, livenessStatus),
	})
}
