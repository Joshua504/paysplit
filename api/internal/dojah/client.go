// Package dojah is the KYC adapter. Identity lookups run server-side with the
// secret key; liveness runs in Dojah's browser widget using the public key and
// is confirmed server-side through a verification reference. PaySplit stores
// only masked identifiers and decisions, never raw BVN/NIN or selfies.
package dojah

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

var ErrNotConfigured = errors.New("dojah is not configured (DOJAH_APP_ID and DOJAH_SECRET_KEY)")

type APIError struct {
	StatusCode int
	Message    string
	Body       []byte
}

func (e *APIError) Error() string {
	return fmt.Sprintf("dojah: %s (HTTP %d)", e.Message, e.StatusCode)
}

type Client struct {
	baseURL   string
	appID     string
	secretKey string
	publicKey string
	http      *http.Client
}

func New(baseURL, appID, secretKey, publicKey string) *Client {
	return &Client{
		baseURL:   strings.TrimRight(baseURL, "/"),
		appID:     appID,
		secretKey: secretKey,
		publicKey: publicKey,
		http:      &http.Client{Timeout: 35 * time.Second},
	}
}

func (c *Client) Configured() bool { return c.appID != "" && c.secretKey != "" }
func (c *Client) HasPublicKey() bool {
	return c.publicKey != ""
}
func (c *Client) BaseURL() string { return c.baseURL }

// ---------------------------------------------------------------------------
// BVN validation
// ---------------------------------------------------------------------------

type BVNRequest struct {
	BVN       string
	FirstName string
	LastName  string
	DOB       string // yyyy-mm-dd
}

type fieldCheck struct {
	Status          bool    `json:"status"`
	ConfidenceValue float64 `json:"confidence_value"`
}

// identifierField accepts both shapes Dojah has returned for the identifier:
// a plain string in sandbox and an object with value/status in the docs.
type identifierField struct {
	Status bool
	Value  string
}

func (f *identifierField) UnmarshalJSON(b []byte) error {
	if len(b) > 0 && b[0] == '"' {
		var value string
		if err := json.Unmarshal(b, &value); err != nil {
			return err
		}
		f.Value = value
		f.Status = value != ""
		return nil
	}
	var obj struct {
		Status bool   `json:"status"`
		Value  string `json:"value"`
	}
	if err := json.Unmarshal(b, &obj); err != nil {
		return err
	}
	f.Status = obj.Status
	f.Value = obj.Value
	return nil
}

// IdentityResult is the normalised result of a BVN validation or NIN lookup.
// Fields holds the per-field outcome; Matched is true only when every supplied
// field passed.
type IdentityResult struct {
	Method           string          `json:"method"`
	IdentifierMasked string          `json:"identifier_masked"`
	FirstName        string          `json:"first_name,omitempty"`
	LastName         string          `json:"last_name,omitempty"`
	DateOfBirth      string          `json:"date_of_birth,omitempty"`
	Matched          bool            `json:"matched"`
	Fields           map[string]bool `json:"fields"`
}

// ValidateBVN matches a name and date of birth against a BVN record. Dojah
// returns per-field status and confidence rather than the raw record.
func (c *Client) ValidateBVN(ctx context.Context, req BVNRequest) (*IdentityResult, error) {
	if !c.Configured() {
		return nil, ErrNotConfigured
	}
	if req.BVN == "" {
		return nil, errors.New("dojah: bvn is required")
	}

	q := url.Values{"bvn": {req.BVN}}
	if req.FirstName != "" {
		q.Set("first_name", req.FirstName)
	}
	if req.LastName != "" {
		q.Set("last_name", req.LastName)
	}
	if req.DOB != "" {
		q.Set("dob", req.DOB)
	}

	var out struct {
		Entity struct {
			BVN         identifierField `json:"bvn"`
			FirstName   fieldCheck      `json:"first_name"`
			LastName    fieldCheck      `json:"last_name"`
			DateOfBirth fieldCheck      `json:"date_of_birth"`
		} `json:"entity"`
	}
	if err := c.do(ctx, http.MethodGet, "/api/v1/kyc/bvn?"+q.Encode(), nil, &out); err != nil {
		return nil, err
	}
	if out.Entity.BVN.Value == "" && out.Entity.BVN.Status == false &&
		!out.Entity.FirstName.Status && !out.Entity.LastName.Status && !out.Entity.DateOfBirth.Status {
		return nil, errors.New("dojah: BVN validation returned no entity")
	}

	// Always mask locally; do not rely on the provider returning a masked value.
	result := &IdentityResult{
		Method:           "bvn",
		IdentifierMasked: MaskIdentifier(req.BVN),
		Fields:           map[string]bool{"bvn": out.Entity.BVN.Status || out.Entity.BVN.Value != ""},
		Matched:          true,
	}
	if !result.Fields["bvn"] {
		result.Matched = false
	}
	if req.FirstName != "" {
		result.Fields["first_name"] = out.Entity.FirstName.Status
		result.Matched = result.Matched && out.Entity.FirstName.Status
	}
	if req.LastName != "" {
		result.Fields["last_name"] = out.Entity.LastName.Status
		result.Matched = result.Matched && out.Entity.LastName.Status
	}
	if req.DOB != "" {
		result.Fields["date_of_birth"] = out.Entity.DateOfBirth.Status
		result.Matched = result.Matched && out.Entity.DateOfBirth.Status
	}
	return result, nil
}

// ---------------------------------------------------------------------------
// NIN lookup
// ---------------------------------------------------------------------------

type NINRequest struct {
	NIN       string
	FirstName string
	LastName  string
	DOB       string // yyyy-mm-dd
}

// LookupNIN fetches the identity record for a NIN and, when names or DOB are
// supplied, checks them locally because the lookup endpoint has no match mode.
func (c *Client) LookupNIN(ctx context.Context, req NINRequest) (*IdentityResult, error) {
	if !c.Configured() {
		return nil, ErrNotConfigured
	}
	if req.NIN == "" {
		return nil, errors.New("dojah: nin is required")
	}

	q := url.Values{"nin": {req.NIN}}
	var out struct {
		Entity struct {
			FirstName   string `json:"first_name"`
			LastName    string `json:"last_name"`
			MiddleName  string `json:"middle_name"`
			DateOfBirth string `json:"date_of_birth"`
		} `json:"entity"`
	}
	if err := c.do(ctx, http.MethodGet, "/api/v1/kyc/nin?"+q.Encode(), nil, &out); err != nil {
		return nil, err
	}

	entity := out.Entity
	result := &IdentityResult{
		Method:           "nin",
		IdentifierMasked: MaskIdentifier(req.NIN),
		FirstName:        entity.FirstName,
		LastName:         entity.LastName,
		DateOfBirth:      entity.DateOfBirth,
		Fields:           map[string]bool{"nin": true},
	}
	if entity.FirstName == "" && entity.LastName == "" {
		return nil, errors.New("dojah: NIN lookup returned no identity record")
	}

	result.Matched = true
	if req.FirstName != "" {
		ok := equalFoldTrim(entity.FirstName, req.FirstName)
		result.Fields["first_name"] = ok
		result.Matched = result.Matched && ok
	}
	if req.LastName != "" {
		ok := equalFoldTrim(entity.LastName, req.LastName)
		result.Fields["last_name"] = ok
		result.Matched = result.Matched && ok
	}
	if req.DOB != "" {
		ok := equalFoldTrim(entity.DateOfBirth, req.DOB)
		result.Fields["date_of_birth"] = ok
		result.Matched = result.Matched && ok
	}
	return result, nil
}

// ---------------------------------------------------------------------------
// Liveness (server-side image check)
// ---------------------------------------------------------------------------

type LivenessResult struct {
	Passed       bool    `json:"passed"`
	Probability  float64 `json:"probability"`
	FaceDetected bool    `json:"face_detected"`
}

// CheckLiveness checks a base64 selfie for a live person. The browser widget
// is the primary liveness experience; this is a server-side fallback and a
// way to prove the ML endpoint.
func (c *Client) CheckLiveness(ctx context.Context, imageBase64 string) (*LivenessResult, error) {
	if !c.Configured() {
		return nil, ErrNotConfigured
	}
	imageBase64 = strings.TrimSpace(imageBase64)
	if imageBase64 == "" {
		return nil, errors.New("dojah: a base64 image is required")
	}
	var out struct {
		Entity struct {
			Face struct {
				FaceDetected bool `json:"face_detected"`
			} `json:"face"`
			Liveness struct {
				Check       bool    `json:"liveness_check"`
				Probability float64 `json:"liveness_probability"`
			} `json:"liveness"`
		} `json:"entity"`
	}
	if err := c.do(ctx, http.MethodPost, "/api/v1/ml/liveness", map[string]string{"image": imageBase64}, &out); err != nil {
		return nil, err
	}
	return &LivenessResult{
		Passed:       out.Entity.Liveness.Check,
		Probability:  out.Entity.Liveness.Probability,
		FaceDetected: out.Entity.Face.FaceDetected,
	}, nil
}

// ---------------------------------------------------------------------------
// Hosted widget result
// ---------------------------------------------------------------------------

type VerificationStep struct {
	Status  bool   `json:"status"`
	Message string `json:"message"`
}

type Verification struct {
	Status             bool                        `json:"status"`
	ReferenceID        string                      `json:"reference_id"`
	VerificationStatus string                      `json:"verification_status"`
	VerificationType   string                      `json:"verification_type"`
	VerificationMode   string                      `json:"verification_mode"`
	IDType             string                      `json:"id_type"`
	Message            string                      `json:"message"`
	Data               map[string]VerificationStep `json:"data"`
}

// GetVerification reads the authoritative result of a hosted EasyOnboard or
// liveness widget session. Phase 2 confirms widget callbacks with this.
func (c *Client) GetVerification(ctx context.Context, referenceID string) (*Verification, error) {
	if !c.Configured() {
		return nil, ErrNotConfigured
	}
	if referenceID == "" {
		return nil, errors.New("dojah: reference_id is required")
	}
	q := url.Values{"reference_id": {referenceID}}
	var out Verification
	if err := c.do(ctx, http.MethodGet, "/api/v1/kyc/verification?"+q.Encode(), nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// MaskIdentifier keeps the last three characters, e.g. 2********12.
func MaskIdentifier(value string) string {
	value = strings.TrimSpace(value)
	if len(value) <= 3 {
		return strings.Repeat("*", len(value))
	}
	return value[:1] + strings.Repeat("*", len(value)-4) + value[len(value)-3:]
}

func equalFoldTrim(a, b string) bool {
	return strings.EqualFold(strings.TrimSpace(a), strings.TrimSpace(b))
}

func (c *Client) do(ctx context.Context, method, path string, in, out any) error {
	var body io.Reader
	if in != nil {
		b, err := json.Marshal(in)
		if err != nil {
			return fmt.Errorf("dojah encode: %w", err)
		}
		body = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, body)
	if err != nil {
		return err
	}
	// Dojah expects the secret key raw, not as a Bearer token.
	req.Header.Set("Authorization", c.secretKey)
	req.Header.Set("AppId", c.appID)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "PaySplit/1.0")
	if in != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	res, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("dojah %s %s: %w", method, path, err)
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return err
	}
	if res.StatusCode >= 400 {
		msg := strings.TrimSpace(string(raw))
		var parsed struct {
			Error   string `json:"error"`
			Message string `json:"message"`
		}
		if json.Unmarshal(raw, &parsed) == nil {
			if parsed.Error != "" {
				msg = parsed.Error
			} else if parsed.Message != "" {
				msg = parsed.Message
			}
		}
		return &APIError{StatusCode: res.StatusCode, Message: msg, Body: raw}
	}
	if out != nil && len(raw) > 0 {
		if err := json.Unmarshal(raw, out); err != nil {
			return fmt.Errorf("dojah decode: %w", err)
		}
	}
	return nil
}
