// Package monnify is the server-side adapter for Monnify collections and
// disbursements. Provider responses are verified on the server; the browser
// never sees the API keys.
package monnify

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha512"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

// ErrNotConfigured is returned when credentials are absent. Callers decide
// whether that is fatal (payment endpoints) or a reported skip (health check).
var ErrNotConfigured = errors.New("monnify is not configured")

// APIError is a non-2xx or requestSuccessful=false response from Monnify.
type APIError struct {
	StatusCode int
	Code       string
	Message    string
	Body       []byte
}

func (e *APIError) Error() string {
	if e.Code != "" {
		return fmt.Sprintf("monnify: %s (%s, HTTP %d)", e.Message, e.Code, e.StatusCode)
	}
	return fmt.Sprintf("monnify: %s (HTTP %d)", e.Message, e.StatusCode)
}

type Client struct {
	baseURL      string
	apiKey       string
	secretKey    string
	contractCode string
	http         *http.Client

	mu        sync.Mutex
	token     string
	expiresAt time.Time
}

func New(baseURL, apiKey, secretKey, contractCode string) *Client {
	return &Client{
		baseURL:      strings.TrimRight(baseURL, "/"),
		apiKey:       apiKey,
		secretKey:    secretKey,
		contractCode: contractCode,
		http: &http.Client{
			Timeout: 40 * time.Second,
		},
	}
}

func (c *Client) Configured() bool {
	return c.baseURL != "" && c.apiKey != "" && c.secretKey != "" && c.contractCode != ""
}

// flexString accepts either "0" or 0 for responseCode.
type flexString string

func (f *flexString) UnmarshalJSON(b []byte) error {
	s := strings.Trim(string(b), `"`)
	if s == "null" {
		s = ""
	}
	*f = flexString(s)
	return nil
}

type envelope[T any] struct {
	RequestSuccessful bool       `json:"requestSuccessful"`
	ResponseMessage   string     `json:"responseMessage"`
	ResponseCode      flexString `json:"responseCode"`
	ResponseBody      T          `json:"responseBody"`
}

func (c *Client) accessToken(ctx context.Context) (string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()

	if c.token != "" && time.Now().Before(c.expiresAt.Add(-60*time.Second)) {
		return c.token, nil
	}
	if c.apiKey == "" || c.secretKey == "" {
		return "", ErrNotConfigured
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/api/v1/auth/login", strings.NewReader("{}"))
	if err != nil {
		return "", err
	}
	req.Header.Set("Authorization", "Basic "+base64.StdEncoding.EncodeToString([]byte(c.apiKey+":"+c.secretKey)))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")

	res, err := c.http.Do(req)
	if err != nil {
		return "", fmt.Errorf("monnify login: %w", err)
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return "", err
	}
	if res.StatusCode >= 400 {
		return "", &APIError{StatusCode: res.StatusCode, Message: "login failed", Body: body}
	}
	var out envelope[struct {
		AccessToken string `json:"accessToken"`
		ExpiresIn   int    `json:"expiresIn"`
	}]
	if err := json.Unmarshal(body, &out); err != nil {
		return "", fmt.Errorf("monnify login decode: %w", err)
	}
	if !out.RequestSuccessful || out.ResponseBody.AccessToken == "" {
		return "", &APIError{StatusCode: res.StatusCode, Code: string(out.ResponseCode), Message: out.ResponseMessage, Body: body}
	}

	c.token = out.ResponseBody.AccessToken
	expires := out.ResponseBody.ExpiresIn
	if expires <= 0 {
		expires = 3600
	}
	c.expiresAt = time.Now().Add(time.Duration(expires) * time.Second)
	return c.token, nil
}

func (c *Client) invalidateToken() {
	c.mu.Lock()
	c.token = ""
	c.expiresAt = time.Time{}
	c.mu.Unlock()
}

// do performs an authenticated request, refreshing the token once on a 401.
func (c *Client) do(ctx context.Context, method, path string, in, out any) error {
	if c.apiKey == "" || c.secretKey == "" {
		return ErrNotConfigured
	}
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
	return errors.New("monnify: request retry exhausted")
}

func (c *Client) doWithToken(ctx context.Context, method, path, token string, in, out any) error {
	var body io.Reader
	if in != nil {
		b, err := json.Marshal(in)
		if err != nil {
			return fmt.Errorf("monnify encode: %w", err)
		}
		body = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, body)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "PaySplit/1.0")
	if in != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	res, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("monnify %s %s: %w", method, path, err)
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return err
	}
	if res.StatusCode >= 400 {
		apiErr := &APIError{StatusCode: res.StatusCode, Body: raw}
		var parsed envelope[json.RawMessage]
		if json.Unmarshal(raw, &parsed) == nil {
			apiErr.Code = string(parsed.ResponseCode)
			apiErr.Message = parsed.ResponseMessage
		}
		if apiErr.Message == "" {
			apiErr.Message = strings.TrimSpace(string(raw))
		}
		return apiErr
	}

	// Some endpoints (banks) return a bare array instead of the envelope.
	if out != nil {
		if len(raw) > 0 && raw[0] == '[' {
			if err := json.Unmarshal(raw, out); err != nil {
				return fmt.Errorf("monnify decode: %w", err)
			}
			return nil
		}
		var parsed envelope[json.RawMessage]
		if err := json.Unmarshal(raw, &parsed); err != nil {
			return fmt.Errorf("monnify decode: %w", err)
		}
		if !parsed.RequestSuccessful {
			return &APIError{
				StatusCode: res.StatusCode,
				Code:       string(parsed.ResponseCode),
				Message:    parsed.ResponseMessage,
				Body:       raw,
			}
		}
		if err := json.Unmarshal(parsed.ResponseBody, out); err != nil {
			return fmt.Errorf("monnify response body decode: %w", err)
		}
	}
	return nil
}

// ---------------------------------------------------------------------------
// Collections: reserved accounts
// ---------------------------------------------------------------------------

type ReservedAccountRequest struct {
	AccountReference     string `json:"accountReference"`
	AccountName          string `json:"accountName"`
	CurrencyCode         string `json:"currencyCode"`
	ContractCode         string `json:"contractCode"`
	CustomerEmail        string `json:"customerEmail"`
	CustomerName         string `json:"customerName"`
	BVN                  string `json:"bvn,omitempty"`
	NIN                  string `json:"nin,omitempty"`
	GetAllAvailableBanks bool   `json:"getAllAvailableBanks"`
}

type Account struct {
	BankCode      string `json:"bankCode"`
	BankName      string `json:"bankName"`
	AccountNumber string `json:"accountNumber"`
	AccountName   string `json:"accountName"`
}

type ReservedAccount struct {
	ContractCode         string    `json:"contractCode"`
	AccountReference     string    `json:"accountReference"`
	AccountName          string    `json:"accountName"`
	CurrencyCode         string    `json:"currencyCode"`
	CustomerEmail        string    `json:"customerEmail"`
	CustomerName         string    `json:"customerName"`
	Accounts             []Account `json:"accounts"`
	CollectionChannel    string    `json:"collectionChannel"`
	ReservationReference string    `json:"reservationReference"`
	ReservedAccountType  string    `json:"reservedAccountType"`
	Status               string    `json:"status"`
	CreatedOn            string    `json:"createdOn"`
}

// CreateReservedAccount reserves a dedicated salary account. Monnify requires
// a BVN or NIN, and sandbox requires getAllAvailableBanks=true.
func (c *Client) CreateReservedAccount(ctx context.Context, req ReservedAccountRequest) (*ReservedAccount, error) {
	if !c.Configured() {
		return nil, ErrNotConfigured
	}
	if req.BVN == "" && req.NIN == "" {
		return nil, errors.New("monnify: a BVN or NIN is required to reserve an account")
	}
	req.CurrencyCode = "NGN"
	req.ContractCode = c.contractCode
	// PaySplit stores every partner account but displays the first. Monnify's
	// sandbox rejected a preferredBanks request with a 503, so ask for all.
	req.GetAllAvailableBanks = true

	var out ReservedAccount
	if err := c.do(ctx, http.MethodPost, "/api/v2/bank-transfer/reserved-accounts", req, &out); err != nil {
		return nil, err
	}
	if len(out.Accounts) == 0 {
		return nil, errors.New("monnify: reserved account response contained no accounts")
	}
	return &out, nil
}

type Bank struct {
	Code string `json:"code"`
	Name string `json:"name"`
}

// Banks lists supported banks and their codes for beneficiary lookup.
func (c *Client) Banks(ctx context.Context) ([]Bank, error) {
	var out []Bank
	if err := c.do(ctx, http.MethodGet, "/api/v1/banks", nil, &out); err != nil {
		return nil, err
	}
	return out, nil
}

type AccountLookup struct {
	AccountNumber string `json:"accountNumber"`
	AccountName   string `json:"accountName"`
	BankCode      string `json:"bankCode"`
	BankName      string `json:"bankName"`
}

// ValidateAccount confirms a beneficiary account name before it is saved.
func (c *Client) ValidateAccount(ctx context.Context, accountNumber, bankCode string) (*AccountLookup, error) {
	if accountNumber == "" || bankCode == "" {
		return nil, errors.New("monnify: account number and bank code are required")
	}
	q := url.Values{"accountNumber": {accountNumber}, "bankCode": {bankCode}}
	var out AccountLookup
	if err := c.do(ctx, http.MethodGet, "/api/v2/disbursements/account/validate?"+q.Encode(), nil, &out); err != nil {
		return nil, err
	}
	if out.AccountName == "" {
		return nil, errors.New("monnify: account name could not be resolved")
	}
	return &out, nil
}

// ---------------------------------------------------------------------------
// Disbursements
// ---------------------------------------------------------------------------

// Money is an integer kobo amount that marshals as a decimal naira number,
// avoiding float arithmetic in PaySplit's own code.
type Money int64

func (m Money) MarshalJSON() ([]byte, error) {
	sign := ""
	v := int64(m)
	if v < 0 {
		sign = "-"
		v = -v
	}
	return []byte(fmt.Sprintf("%s%d.%02d", sign, v/100, v%100)), nil
}

type TransferRequest struct {
	Amount                   Money  `json:"amount"`
	Reference                string `json:"reference"`
	Narration                string `json:"narration"`
	DestinationBankCode      string `json:"destinationBankCode"`
	DestinationAccountNumber string `json:"destinationAccountNumber"`
	DestinationAccountName   string `json:"destinationAccountName"`
	Currency                 string `json:"currency"`
	SourceAccountNumber      string `json:"sourceAccountNumber"`
	Async                    bool   `json:"async,omitempty"`
}

type Transfer struct {
	Amount                   json.Number `json:"amount"`
	Reference                string      `json:"reference"`
	Narration                string      `json:"narration"`
	Currency                 string      `json:"currency"`
	Fee                      json.Number `json:"fee"`
	TwoFAEnabled             bool        `json:"twoFaEnabled"`
	Status                   string      `json:"status"`
	TransactionDescription   string      `json:"transactionDescription"`
	TransactionReference     string      `json:"transactionReference"`
	CreatedOn                string      `json:"createdOn"`
	DestinationAccountNumber string      `json:"destinationAccountNumber"`
	DestinationAccountName   string      `json:"destinationAccountName"`
	DestinationBankCode      string      `json:"destinationBankCode"`
	DestinationBankName      string      `json:"destinationBankName"`
	Message                  string      `json:"message"`
}

// InitiateTransfer starts a payout. With MFA enabled the provider returns
// PENDING_AUTHORIZATION and an OTP must be submitted; PaySplit treats that as
// processing, never as failure.
func (c *Client) InitiateTransfer(ctx context.Context, req TransferRequest) (*Transfer, error) {
	if !c.Configured() {
		return nil, ErrNotConfigured
	}
	if req.SourceAccountNumber == "" {
		return nil, errors.New("monnify: MONNIFY_WALLET_ACCOUNT is required as the transfer source")
	}
	req.Currency = "NGN"
	var out Transfer
	if err := c.do(ctx, http.MethodPost, "/api/v2/disbursements/single", req, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) AuthorizeTransfer(ctx context.Context, reference, otp string) (*Transfer, error) {
	if reference == "" || otp == "" {
		return nil, errors.New("monnify: reference and OTP are required")
	}
	var out Transfer
	err := c.do(ctx, http.MethodPost, "/api/v2/disbursements/single/validate-otp", map[string]string{
		"reference":         reference,
		"authorizationCode": otp,
	}, &out)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) ResendOTP(ctx context.Context, reference string) error {
	return c.do(ctx, http.MethodPost, "/api/v2/disbursements/single/resend-otp", map[string]string{
		"reference": reference,
	}, nil)
}

func (c *Client) TransferStatus(ctx context.Context, reference string) (*Transfer, error) {
	q := url.Values{"reference": {reference}}
	var out Transfer
	if err := c.do(ctx, http.MethodGet, "/api/v2/disbursements/single/summary?"+q.Encode(), nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// Transaction is a collection transaction used to confirm a webhook before
// crediting a salary account.
type Transaction struct {
	TransactionReference string      `json:"transactionReference"`
	PaymentReference     string      `json:"paymentReference"`
	AmountPaid           json.Number `json:"amountPaid"`
	PaymentStatus        string      `json:"paymentStatus"`
	PaidOn               string      `json:"paidOn"`
	PaymentMethod        string      `json:"paymentMethod"`
	Currency             string      `json:"currency"`
	Customer             struct {
		Name  string `json:"name"`
		Email string `json:"email"`
	} `json:"customer"`
}

func (c *Client) VerifyTransaction(ctx context.Context, reference string) (*Transaction, error) {
	var out Transaction
	if err := c.do(ctx, http.MethodGet, "/api/v2/transactions/"+url.PathEscape(reference), nil, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

// ---------------------------------------------------------------------------
// Webhooks
// ---------------------------------------------------------------------------

// ComputeSignature returns the lowercase hex HMAC-SHA512 of the raw body,
// keyed with the client secret. Monnify's sandbox does not send the header;
// production does.
func ComputeSignature(secret string, rawBody []byte) string {
	mac := hmac.New(sha512.New, []byte(secret))
	mac.Write(rawBody)
	return hex.EncodeToString(mac.Sum(nil))
}

func (c *Client) VerifyWebhookSignature(rawBody []byte, signature string) bool {
	signature = strings.ToLower(strings.TrimSpace(signature))
	if signature == "" || c.secretKey == "" {
		return false
	}
	expected := ComputeSignature(c.secretKey, rawBody)
	return hmac.Equal([]byte(signature), []byte(expected))
}
