package config

import (
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"github.com/joho/godotenv"
)

// Config is the complete runtime configuration. Secrets live here and are
// never serialised to the web build or logs.
type Config struct {
	Env           string
	AppURL        string
	WebOrigin     string
	APIPort       string
	SessionSecret string
	LogLevel      string
	SentryDSN     string

	DatabaseURL string

	MonnifyBaseURL       string
	MonnifyAPIKey        string
	MonnifySecretKey     string
	MonnifyContractCode  string
	MonnifyWalletAccount string

	DojahBaseURL   string
	DojahAppID     string
	DojahSecretKey string
	DojahPublicKey string

	SendPulseBaseURL      string
	SendPulseClientID     string
	SendPulseClientSecret string
	SendPulseFromEmail    string
	SendPulseFromName     string

	MailgunBaseURL string
	MailgunDomain  string
	MailgunAPIKey  string
	MailgunFrom    string

	BrevoAPIKey      string
	BrevoSenderEmail string
	BrevoSenderName  string
}

// Load reads .env files from the working directory and its parents, then the
// process environment (which wins). Missing optional provider credentials do
// not stop the API from starting; health and provider checks report them.
func Load() (*Config, error) {
	loadDotEnv()

	envName := env("APP_ENV", "development")
	dojahBaseURL := env("DOJAH_BASE_URL", "")
	if dojahBaseURL == "" {
		dojahBaseURL = defaultDojahBaseURL(envName)
	}
	apiPort := env("API_PORT", "")
	if apiPort == "" {
		apiPort = env("PORT", "8080")
	}
	c := &Config{
		Env:           envName,
		AppURL:        env("APP_URL", "http://localhost:5173"),
		WebOrigin:     env("WEB_ORIGIN", "http://localhost:5173"),
		APIPort:       apiPort,
		SessionSecret: env("SESSION_SECRET", ""),
		LogLevel:      env("LOG_LEVEL", "info"),
		SentryDSN:     env("SENTRY_DSN", ""),

		DatabaseURL: env("DATABASE_URL", ""),

		MonnifyBaseURL:       strings.TrimRight(env("MONNIFY_BASE_URL", "https://sandbox.monnify.com"), "/"),
		MonnifyAPIKey:        env("MONNIFY_API_KEY", ""),
		MonnifySecretKey:     env("MONNIFY_SECRET_KEY", ""),
		MonnifyContractCode:  env("MONNIFY_CONTRACT_CODE", ""),
		MonnifyWalletAccount: env("MONNIFY_WALLET_ACCOUNT", ""),

		DojahBaseURL:   strings.TrimRight(dojahBaseURL, "/"),
		DojahAppID:     env("DOJAH_APP_ID", ""),
		DojahSecretKey: env("DOJAH_SECRET_KEY", ""),
		DojahPublicKey: env("DOJAH_PUBLIC_KEY", ""),

		SendPulseBaseURL:      env("SENDPULSE_BASE_URL", "https://api.sendpulse.com"),
		SendPulseClientID:     env("SENDPULSE_CLIENT_ID", ""),
		SendPulseClientSecret: env("SENDPULSE_CLIENT_SECRET", ""),
		SendPulseFromEmail:    env("SENDPULSE_FROM_EMAIL", ""),
		SendPulseFromName:     env("SENDPULSE_FROM_NAME", "PaySplit"),

		MailgunBaseURL: env("MAILGUN_BASE_URL", "https://api.mailgun.net"),
		MailgunDomain:  env("MAILGUN_DOMAIN", ""),
		MailgunAPIKey:  env("MAILGUN_API_KEY", ""),
		MailgunFrom:    env("MAILGUN_FROM", ""),

		BrevoAPIKey:      env("BREVO_API_KEY", ""),
		BrevoSenderEmail: env("BREVO_SENDER_EMAIL", "no-reply@paysplit.app"),
		BrevoSenderName:  env("BREVO_SENDER_NAME", "PaySplit"),
	}
	if c.MailgunFrom == "" && c.MailgunDomain != "" {
		c.MailgunFrom = "PaySplit <no-reply@" + c.MailgunDomain + ">"
	}

	if c.DatabaseURL == "" {
		return nil, fmt.Errorf("DATABASE_URL is required")
	}
	if c.IsProduction() && len(c.SessionSecret) < 32 {
		return nil, fmt.Errorf("SESSION_SECRET must be at least 32 characters in production")
	}
	return c, nil
}

func (c *Config) IsProduction() bool { return c.Env == "production" }

func (c *Config) SlogLevel() slog.Level {
	switch strings.ToLower(c.LogLevel) {
	case "debug":
		return slog.LevelDebug
	case "warn":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}

// MonnifyConfigured reports whether the collection/disbursement credentials
// needed by the adapter are present.
func (c *Config) MonnifyConfigured() bool {
	return c.MonnifyAPIKey != "" && c.MonnifySecretKey != "" && c.MonnifyContractCode != ""
}

// DojahConfigured reports whether server-side KYC calls can be authenticated.
func (c *Config) DojahConfigured() bool {
	return c.DojahAppID != "" && c.DojahSecretKey != ""
}

// DojahWidgetConfigured reports whether the browser liveness widget has the
// app id and public key it needs. The public key is safe to ship.
func (c *Config) DojahWidgetConfigured() bool {
	return c.DojahAppID != "" && c.DojahPublicKey != ""
}

func (c *Config) BrevoConfigured() bool { return c.BrevoAPIKey != "" }

// MailgunConfigured reports whether Mailgun can send transactional email.
func (c *Config) MailgunConfigured() bool {
	return c.MailgunBaseURL != "" && c.MailgunDomain != "" && c.MailgunAPIKey != "" && c.MailgunFrom != ""
}

// SendPulseConfigured reports whether SendPulse can send transactional email.
func (c *Config) SendPulseConfigured() bool {
	return c.SendPulseBaseURL != "" && c.SendPulseClientID != "" && c.SendPulseClientSecret != "" && c.SendPulseFromEmail != ""
}

// EmailConfigured reports whether any transactional email provider is ready.
func (c *Config) EmailConfigured() bool {
	return c.SendPulseConfigured() || c.MailgunConfigured() || c.BrevoConfigured()
}

func defaultDojahBaseURL(envName string) string {
	if envName == "production" {
		return "https://api.dojah.io"
	}
	return "https://sandbox.dojah.io"
}

// loadDotEnv walks up from the working directory so `go run ./cmd/server` and
// editor test runners both find the repository-root .env.
func loadDotEnv() {
	dir, err := os.Getwd()
	if err != nil {
		return
	}
	for i := 0; i < 4; i++ {
		candidate := filepath.Join(dir, ".env")
		if _, err := os.Stat(candidate); err == nil {
			_ = godotenv.Load(candidate)
			return
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return
		}
		dir = parent
	}
}

func env(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok {
		return strings.TrimSpace(v)
	}
	return fallback
}
