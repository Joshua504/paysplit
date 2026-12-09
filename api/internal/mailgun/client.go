// Package mailgun sends transactional email through Mailgun's HTTP API.
package mailgun

import (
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

var ErrNotConfigured = errors.New("mailgun is not configured (MAILGUN_API_KEY, MAILGUN_DOMAIN and MAILGUN_FROM)")

type APIError struct {
	StatusCode int
	Message    string
	Body       []byte
}

func (e *APIError) Error() string {
	return fmt.Sprintf("mailgun: %s (HTTP %d)", e.Message, e.StatusCode)
}

type Client struct {
	baseURL string
	domain  string
	apiKey  string
	from    string
	http    *http.Client
}

func New(baseURL, domain, apiKey, from string) *Client {
	return &Client{
		baseURL: strings.TrimRight(baseURL, "/"),
		domain:  strings.TrimSpace(domain),
		apiKey:  strings.TrimSpace(apiKey),
		from:    strings.TrimSpace(from),
		http:    &http.Client{Timeout: 25 * time.Second},
	}
}

func (c *Client) Configured() bool {
	return c.baseURL != "" && c.domain != "" && c.apiKey != "" && c.from != ""
}

type Email struct {
	ToEmail string
	ToName  string
	Subject string
	HTML    string
	Text    string
}

// Send posts a transactional message and returns Mailgun's message id.
func (c *Client) Send(ctx context.Context, e Email) (string, error) {
	if !c.Configured() {
		return "", ErrNotConfigured
	}
	if e.ToEmail == "" || e.Subject == "" || (e.HTML == "" && e.Text == "") {
		return "", errors.New("mailgun: recipient, subject and a body are required")
	}

	form := url.Values{}
	form.Set("from", c.from)
	form.Set("to", formatAddress(e.ToEmail, e.ToName))
	form.Set("subject", e.Subject)
	if e.HTML != "" {
		form.Set("html", e.HTML)
	}
	if e.Text != "" {
		form.Set("text", e.Text)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost,
		c.baseURL+"/v3/"+url.PathEscape(c.domain)+"/messages",
		strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.SetBasicAuth("api", c.apiKey)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")

	res, err := c.http.Do(req)
	if err != nil {
		return "", fmt.Errorf("mailgun send: %w", err)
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
		ID      string `json:"id"`
		Message string `json:"message"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", fmt.Errorf("mailgun decode: %w", err)
	}
	return out.ID, nil
}

type Domain struct {
	Name  string `json:"name"`
	State string `json:"state"`
	Type  string `json:"type"`
}

// CheckDomain validates the API key and shows whether the sending domain is
// active. Mailgun requires DNS verification for custom domains; sandbox
// domains are active but only send to authorised recipients.
func (c *Client) CheckDomain(ctx context.Context) (*Domain, error) {
	if c.domain == "" || c.apiKey == "" {
		return nil, ErrNotConfigured
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet,
		c.baseURL+"/v3/domains/"+url.PathEscape(c.domain), nil)
	if err != nil {
		return nil, err
	}
	req.SetBasicAuth("api", c.apiKey)
	req.Header.Set("Accept", "application/json")

	res, err := c.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("mailgun domain: %w", err)
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return nil, err
	}
	if res.StatusCode >= 400 {
		return nil, apiError(res.StatusCode, raw)
	}
	var out struct {
		Domain Domain `json:"domain"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("mailgun domain decode: %w", err)
	}
	return &out.Domain, nil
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

func formatAddress(email, name string) string {
	if strings.TrimSpace(name) == "" {
		return email
	}
	return fmt.Sprintf("%s <%s>", name, email)
}
