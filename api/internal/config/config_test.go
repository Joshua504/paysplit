package config

import "testing"

func TestAPIPortUsesPlatformPortFallback(t *testing.T) {
	t.Setenv("API_PORT", "")
	t.Setenv("PORT", "10000")
	t.Setenv("DATABASE_URL", "postgres://example")
	t.Setenv("APP_ENV", "development")

	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.APIPort != "10000" {
		t.Fatalf("API port = %q, want platform PORT 10000", cfg.APIPort)
	}
}

func TestAPIPortPrefersExplicitAPIPort(t *testing.T) {
	t.Setenv("API_PORT", "8081")
	t.Setenv("PORT", "10000")
	t.Setenv("DATABASE_URL", "postgres://example")
	t.Setenv("APP_ENV", "development")

	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.APIPort != "8081" {
		t.Fatalf("API port = %q, want API_PORT 8081", cfg.APIPort)
	}
}

func TestDefaultDojahBaseURL(t *testing.T) {
	if got := defaultDojahBaseURL("production"); got != "https://api.dojah.io" {
		t.Fatalf("production base URL = %q", got)
	}
	for _, envName := range []string{"development", "test", "staging"} {
		if got := defaultDojahBaseURL(envName); got != "https://sandbox.dojah.io" {
			t.Fatalf("%s base URL = %q", envName, got)
		}
	}
}
