// Package brevo sends transactional email through Brevo's HTTP API, which
// works without SMTP.
package brevo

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

var ErrNotConfigured = errors.New("brevo is not configured (BREVO_API_KEY)")

type APIError struct {
	StatusCode int
	Code       string
	Message    string
}

func (e *APIError) Error() string {
	return fmt.Sprintf("brevo: %s (HTTP %d)", e.Message, e.StatusCode)
}

type Client struct {
	baseURL     string
	apiKey      string
	senderEmail string
	senderName  string
	http        *http.Client
}

func New(apiKey, senderEmail, senderName string) *Client {
	return &Client{
		baseURL:     "https://api.brevo.com",
		apiKey:      apiKey,
		senderEmail: senderEmail,
		senderName:  senderName,
		http:        &http.Client{Timeout: 20 * time.Second},
	}
}

func (c *Client) Configured() bool { return c.apiKey != "" }

type Email struct {
	ToEmail string
	ToName  string
	Subject string
	HTML    string
	Text    string
}

type sendRequest struct {
	Sender      address   `json:"sender"`
	To          []address `json:"to"`
	Subject     string    `json:"subject"`
	HTMLContent string    `json:"htmlContent,omitempty"`
	TextContent string    `json:"textContent,omitempty"`
}

type address struct {
	Email string `json:"email"`
	Name  string `json:"name,omitempty"`
}

func (c *Client) Send(ctx context.Context, e Email) (string, error) {
	if !c.Configured() {
		return "", ErrNotConfigured
	}
	if e.ToEmail == "" || e.Subject == "" || (e.HTML == "" && e.Text == "") {
		return "", errors.New("brevo: recipient, subject and a body are required")
	}
	payload := sendRequest{
		Sender:      address{Email: c.senderEmail, Name: c.senderName},
		To:          []address{{Email: e.ToEmail, Name: e.ToName}},
		Subject:     e.Subject,
		HTMLContent: e.HTML,
		TextContent: e.Text,
	}
	var out struct {
		MessageID string `json:"messageId"`
	}
	if err := c.do(ctx, http.MethodPost, "/v3/smtp/email", payload, &out); err != nil {
		return "", err
	}
	return out.MessageID, nil
}

// Account verifies the API key without sending mail.
func (c *Client) Account(ctx context.Context) (string, error) {
	if !c.Configured() {
		return "", ErrNotConfigured
	}
	var out struct {
		Email string `json:"email"`
	}
	if err := c.do(ctx, http.MethodGet, "/v3/account", nil, &out); err != nil {
		return "", err
	}
	return out.Email, nil
}

func (c *Client) do(ctx context.Context, method, path string, in, out any) error {
	var body io.Reader
	if in != nil {
		b, err := json.Marshal(in)
		if err != nil {
			return err
		}
		body = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, body)
	if err != nil {
		return err
	}
	req.Header.Set("api-key", c.apiKey)
	req.Header.Set("Accept", "application/json")
	if in != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("brevo %s %s: %w", method, path, err)
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return err
	}
	if res.StatusCode >= 400 {
		apiErr := &APIError{StatusCode: res.StatusCode, Message: strings.TrimSpace(string(raw))}
		var parsed struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		}
		if json.Unmarshal(raw, &parsed) == nil && parsed.Message != "" {
			apiErr.Code = parsed.Code
			apiErr.Message = parsed.Message
		}
		return apiErr
	}
	if out != nil && len(raw) > 0 {
		if err := json.Unmarshal(raw, out); err != nil {
			return fmt.Errorf("brevo decode: %w", err)
		}
	}
	return nil
}
