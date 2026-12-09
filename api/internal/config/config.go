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

	DiditBaseURL    string
	DiditAPIKey     string
	DiditWorkflowID string

	BrevoAPIKey      string
	BrevoSenderEmail string
	BrevoSenderName  string
}

// Load reads .env files from the working directory and its parents, then the
// process environment (which wins). Missing optional provider credentials do
// not stop the API from starting; health and provider checks report them.
func Load() (*Config, error) {
	loadDotEnv()

	c := &Config{
		Env:           env("APP_ENV", "development"),
		AppURL:        env("APP_URL", "http://localhost:5173"),
		WebOrigin:     env("WEB_ORIGIN", "http://localhost:5173"),
		APIPort:       env("API_PORT", "8080"),
		SessionSecret: env("SESSION_SECRET", ""),
		LogLevel:      env("LOG_LEVEL", "info"),
		SentryDSN:     env("SENTRY_DSN", ""),

		DatabaseURL: env("DATABASE_URL", ""),

		MonnifyBaseURL:       strings.TrimRight(env("MONNIFY_BASE_URL", "https://sandbox.monnify.com"), "/"),
		MonnifyAPIKey:        env("MONNIFY_API_KEY", ""),
		MonnifySecretKey:     env("MONNIFY_SECRET_KEY", ""),
		MonnifyContractCode:  env("MONNIFY_CONTRACT_CODE", ""),
		MonnifyWalletAccount: env("MONNIFY_WALLET_ACCOUNT", ""),

		DiditBaseURL:    strings.TrimRight(env("DIDIT_BASE_URL", "https://verification.didit.me"), "/"),
		DiditAPIKey:     env("DIDIT_API_KEY", ""),
		DiditWorkflowID: env("DIDIT_WORKFLOW_ID", ""),

		BrevoAPIKey:      env("BREVO_API_KEY", ""),
		BrevoSenderEmail: env("BREVO_SENDER_EMAIL", "no-reply@paysplit.app"),
		BrevoSenderName:  env("BREVO_SENDER_NAME", "PaySplit"),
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

// DiditConfigured reports whether the KYC adapter has an API key and workflow.
func (c *Config) DiditConfigured() bool {
	return c.DiditAPIKey != "" && c.DiditWorkflowID != ""
}

func (c *Config) BrevoConfigured() bool { return c.BrevoAPIKey != "" }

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
