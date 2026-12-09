// Package sendpulse sends transactional email through SendPulse's SMTP API.
package sendpulse

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"
)

var ErrNotConfigured = errors.New("sendpulse is not configured (SENDPULSE_CLIENT_ID, SECRET and FROM_EMAIL)")

type APIError struct {
	StatusCode int
	Message    string
	Body       []byte
}

func (e *APIError) Error() string {
	return fmt.Sprintf("sendpulse: %s (HTTP %d)", e.Message, e.StatusCode)
}

type Client struct {
	baseURL      string
	clientID     string
	clientSecret string
	fromEmail    string
	fromName     string
	http         *http.Client

	mu        sync.Mutex
	token     string
	expiresAt time.Time
}

func New(baseURL, clientID, clientSecret, fromEmail, fromName string) *Client {
	if strings.TrimSpace(fromName) == "" {
		fromName = "PaySplit"
	}
	return &Client{
		baseURL:      strings.TrimRight(baseURL, "/"),
		clientID:     strings.TrimSpace(clientID),
		clientSecret: strings.TrimSpace(clientSecret),
		fromEmail:    strings.TrimSpace(fromEmail),
		fromName:     strings.TrimSpace(fromName),
		http:         &http.Client{Timeout: 25 * time.Second},
	}
}

func (c *Client) Configured() bool {
	return c.baseURL != "" && c.clientID != "" && c.clientSecret != "" && c.fromEmail != ""
}

type Email struct {
	ToEmail string
	ToName  string
	Subject string
	HTML    string
	Text    string
}

type address struct {
	Name  string `json:"name,omitempty"`
	Email string `json:"email"`
}

type sendPayload struct {
	Email struct {
		HTML    string    `json:"html"`
		Text    string    `json:"text,omitempty"`
		Subject string    `json:"subject"`
		From    address   `json:"from"`
		To      []address `json:"to"`
	} `json:"email"`
}

// Send submits a transactional email. SendPulse expects the HTML body to be
// base64 encoded.
func (c *Client) Send(ctx context.Context, e Email) (string, error) {
	if !c.Configured() {
		return "", ErrNotConfigured
	}
	if e.ToEmail == "" || e.Subject == "" || (e.HTML == "" && e.Text == "") {
		return "", errors.New("sendpulse: recipient, subject and a body are required")
	}

	var payload sendPayload
	payload.Email.HTML = base64.StdEncoding.EncodeToString([]byte(e.HTML))
	payload.Email.Text = e.Text
	payload.Email.Subject = e.Subject
	payload.Email.From = address{Name: c.fromName, Email: c.fromEmail}
	payload.Email.To = []address{{Name: e.ToName, Email: e.ToEmail}}

	var out struct {
		Result bool   `json:"result"`
		ID     string `json:"id"`
	}
	if err := c.do(ctx, http.MethodPost, "/smtp/emails", payload, &out); err != nil {
		return "", err
	}
	if !out.Result && out.ID == "" {
		return "", errors.New("sendpulse: send was not accepted")
	}
	return out.ID, nil
}

// Senders lists verified from addresses so the app can check configuration.
func (c *Client) Senders(ctx context.Context) ([]string, error) {
	var out []string
	if err := c.do(ctx, http.MethodGet, "/smtp/senders", nil, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (c *Client) accessToken(ctx context.Context) (string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()

	if c.token != "" && time.Now().Before(c.expiresAt.Add(-60*time.Second)) {
		return c.token, nil
	}
	if c.clientID == "" || c.clientSecret == "" {
		return "", ErrNotConfigured
	}
	body, err := json.Marshal(map[string]string{
		"grant_type":    "client_credentials",
		"client_id":     c.clientID,
		"client_secret": c.clientSecret,
	})
	if err != nil {
		return "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/oauth/access_token", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")

	res, err := c.http.Do(req)
	if err != nil {
		return "", fmt.Errorf("sendpulse token: %w", err)
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return "", err
	}
	if res.StatusCode >= 400 {
		return "", apiError(res.StatusCode, raw)
	}
	var out struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", fmt.Errorf("sendpulse token decode: %w", err)
	}
	if out.AccessToken == "" {
		return "", errors.New("sendpulse: token response was empty")
	}
	expires := out.ExpiresIn
	if expires <= 0 {
		expires = 3600
	}
	c.token = out.AccessToken
	c.expiresAt = time.Now().Add(time.Duration(expires) * time.Second)
	return c.token, nil
}

func (c *Client) invalidateToken() {
	c.mu.Lock()
	c.token = ""
	c.expiresAt = time.Time{}
	c.mu.Unlock()
}

func (c *Client) do(ctx context.Context, method, path string, in, out any) error {
	for attempt := 0; attempt < 2; attempt++ {
		token, err := c.accessToken(ctx)
		if err != nil {
			return err
		}
		err = c.doWithToken(ctx, method, path, token, in, out)
		var apiErr *APIError
		if attempt == 0 && errors.As(err, &apiErr) && apiErr.StatusCode == http.StatusUnauthorized {
			c.invalidateToken()
			continue
		}
		return err
	}
	return errors.New("sendpulse: request retry exhausted")
}

func (c *Client) doWithToken(ctx context.Context, method, path, token string, in, out any) error {
	var body io.Reader
	if in != nil {
		b, err := json.Marshal(in)
		if err != nil {
			return fmt.Errorf("sendpulse encode: %w", err)
		}
		body = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, body)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Accept", "application/json")
	if in != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("sendpulse %s %s: %w", method, path, err)
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return err
	}
	if res.StatusCode >= 400 {
		return apiError(res.StatusCode, raw)
	}
	if out != nil && len(raw) > 0 {
		if err := json.Unmarshal(raw, out); err != nil {
			return fmt.Errorf("sendpulse decode: %w", err)
		}
	}
	return nil
}

func apiError(status int, raw []byte) *APIError {
	msg := strings.TrimSpace(string(raw))
	var parsed struct {
		Message string `json:"message"`
	}
	if json.Unmarshal(raw, &parsed) == nil && parsed.Message != "" {
		msg = parsed.Message
	}
	return &APIError{StatusCode: status, Message: msg, Body: raw}
}
