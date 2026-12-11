package httpapi

import (
	"testing"
)

func TestParseKobo(t *testing.T) {
	cases := []struct {
		name  string
		input any
		want  int64
		ok    bool
	}{
		{"float naira", float64(850000), 85_000_000, true},
		{"float with kobo", 1250.5, 125_050, true},
		{"string naira", "850000.00", 85_000_000, true},
		{"string with commas", "1,250.50", 125_050, true},
		{"zero", float64(0), 0, false},
		{"negative", float64(-10), 0, false},
		{"junk", "abc", 0, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := parseKobo(tc.input)
			if tc.ok && err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if !tc.ok && err == nil {
				t.Fatalf("expected an error, got %d", got)
			}
			if tc.ok && got != tc.want {
				t.Fatalf("got %d, want %d", got, tc.want)
			}
		})
	}
}

func TestNormalizeProviderTransferStatus(t *testing.T) {
	cases := map[string]string{
		"SUCCESS":               "successful",
		"successful":            "successful",
		"COMPLETED":             "successful",
		"FAILED":                "failed",
		"DECLINED":              "failed",
		"REVERSED":              "reversed",
		"PENDING":               "processing",
		"PENDING_AUTHORIZATION": "processing",
		"":                      "",
	}
	for input, want := range cases {
		if got := normalizeProviderTransferStatus(input); got != want {
			t.Errorf("%q -> %q, want %q", input, got, want)
		}
	}
}
