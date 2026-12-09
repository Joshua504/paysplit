package config

import "testing"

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
