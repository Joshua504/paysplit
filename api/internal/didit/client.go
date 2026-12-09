// Package didit is the KYC adapter. Identity (BVN/NIN) and liveness happen in
// a hosted Didit workflow; PaySplit stores only the session reference, masked
// identifiers and the decision, never raw identity numbers or selfies.
package didit

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

var ErrNotConfigured = errors.New("didit is not configured (DIDIT_API_KEY and DIDIT_WORKFLOW_ID)")

type APIError struct {
	StatusCode int
	Message    string
	Body       []byte
}

func (e *APIError) Error() string {
	return fmt.Sprintf("didit: %s (HTTP %d)", e.Message, e.StatusCode)
}

type Client struct {
	baseURL    string
	apiKey     string
	workflowID string
	http       *http.Client
}

func New(baseURL, apiKey, workflowID string) *Client {
	return &Client{
		baseURL:    strings.TrimRight(baseURL, "/"),
		apiKey:     apiKey,
		workflowID: workflowID,
		http:       &http.Client{Timeout: 30 * time.Second},
	}
}

func (c *Client) Configured() bool   { return c.apiKey != "" && c.workflowID != "" }
func (c *Client) HasAPIKey() bool    { return c.apiKey != "" }
func (c *Client) WorkflowID() string { return c.workflowID }

type SessionRequest struct {
	WorkflowID string         `json:"workflow_id"`
	VendorData string         `json:"vendor_data"`
	Callback   string         `json:"callback,omitempty"`
	Metadata   map[string]any `json:"metadata,omitempty"`
}

type Session struct {
	SessionID     string `json:"session_id"`
	SessionKind   string `json:"session_kind"`
	SessionNumber int    `json:"session_number"`
	SessionToken  string `json:"session_token"`
	URL           string `json:"url"`
	Status        string `json:"status"`
	WorkflowID    string `json:"workflow_id"`
	VendorData    string `json:"vendor_data"`
	ExpiresAt     string `json:"expires_at"`
}

// CreateSession starts the hosted identity + liveness flow and returns the URL
// the browser redirects to.
func (c *Client) CreateSession(ctx context.Context, vendorData, callback string, metadata map[string]any) (*Session, error) {
	if !c.Configured() {
		return nil, ErrNotConfigured
	}
	if vendorData == "" {
		return nil, errors.New("didit: vendor_data is required")
	}
	var out Session
	err := c.do(ctx, http.MethodPost, "/v3/session/", SessionRequest{
		WorkflowID: c.workflowID,
		VendorData: vendorData,
		Callback:   callback,
		Metadata:   metadata,
	}, &out)
	if err != nil {
		return nil, err
	}
	if out.URL == "" {
		return nil, errors.New("didit: session response contained no verification URL")
	}
	return &out, nil
}

type Decision struct {
	SessionID string `json:"session_id"`
	Status    string `json:"status"`
	Decision  string `json:"decision"`
}

// GetDecision reads the final result for a session. Statuses are mapped to
// PaySplit's KYC states by the caller.
func (c *Client) GetDecision(ctx context.Context, sessionID string) (*Decision, error) {
	if !c.Configured() {
		return nil, ErrNotConfigured
	}
	if sessionID == "" {
		return nil, errors.New("didit: session id is required")
	}
	var out Decision
	if err := c.do(ctx, http.MethodGet, "/v3/session/"+sessionID+"/decision/", nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

type Workflow struct {
	WorkflowID string `json:"workflow_id"`
	Version    int    `json:"version"`
	Status     string `json:"status"`
	Name       string `json:"name"`
	IsDefault  bool   `json:"is_default"`
}

type workflowList struct {
	Count   int        `json:"count"`
	Results []Workflow `json:"results"`
}

// Workflows helps an operator find the published workflow UUID to configure.
func (c *Client) Workflows(ctx context.Context) ([]Workflow, error) {
	if !c.HasAPIKey() {
		return nil, ErrNotConfigured
	}
	var out workflowList
	if err := c.do(ctx, http.MethodGet, "/v3/workflows/?limit=25", nil, &out); err != nil {
		return nil, err
	}
	return out.Results, nil
}

func (c *Client) do(ctx context.Context, method, path string, in, out any) error {
	var body io.Reader
	if in != nil {
		b, err := json.Marshal(in)
		if err != nil {
			return fmt.Errorf("didit encode: %w", err)
		}
		body = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, body)
	if err != nil {
		return err
	}
	req.Header.Set("x-api-key", c.apiKey)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "PaySplit/1.0")
	if in != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	res, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("didit %s %s: %w", method, path, err)
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return err
	}
	if res.StatusCode >= 400 {
		msg := strings.TrimSpace(string(raw))
		var parsed struct {
			Detail any `json:"detail"`
		}
		if json.Unmarshal(raw, &parsed) == nil && parsed.Detail != nil {
			switch d := parsed.Detail.(type) {
			case string:
				msg = d
			default:
				if b, err := json.Marshal(d); err == nil {
					msg = string(b)
				}
			}
		}
		return &APIError{StatusCode: res.StatusCode, Message: msg, Body: raw}
	}
	if out != nil {
		if err := json.Unmarshal(raw, out); err != nil {
			return fmt.Errorf("didit decode: %w", err)
		}
	}
	return nil
}
