package dojah

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func testClient(t *testing.T, handler http.HandlerFunc) *Client {
	t.Helper()
	srv := httptest.NewServer(handler)
	t.Cleanup(srv.Close)
	return New(srv.URL, "app-id-123", "secret-key-456", "public-key-789")
}

func TestValidateBVNUsesRawAuthorizationAndAppID(t *testing.T) {
	client := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/v1/kyc/bvn" {
			t.Errorf("path = %s", r.URL.Path)
		}
		if got := r.Header.Get("Authorization"); got != "secret-key-456" {
			t.Errorf("Authorization = %q, want raw secret", got)
		}
		if got := r.Header.Get("AppId"); got != "app-id-123" {
			t.Errorf("AppId = %q", got)
		}
		q := r.URL.Query()
		if q.Get("bvn") != "22222222222" || q.Get("first_name") != "John" || q.Get("last_name") != "Musa" || q.Get("dob") != "1997-05-16" {
			t.Errorf("unexpected query: %s", r.URL.RawQuery)
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"entity": map[string]any{
				"bvn":           "22222222222",
				"first_name":    map[string]any{"confidence_value": 100, "status": true},
				"last_name":     map[string]any{"confidence_value": 100, "status": true},
				"date_of_birth": map[string]any{"status": true},
			},
		})
	})

	res, err := client.ValidateBVN(context.Background(), BVNRequest{
		BVN: "22222222222", FirstName: "John", LastName: "Musa", DOB: "1997-05-16",
	})
	if err != nil {
		t.Fatal(err)
	}
	if !res.Matched {
		t.Fatalf("expected match, fields: %+v", res.Fields)
	}
	if res.IdentifierMasked != "2*******222" {
		t.Fatalf("masked = %q", res.IdentifierMasked)
	}
	if res.Method != "bvn" {
		t.Fatalf("method = %q", res.Method)
	}
}

func TestValidateBVNReportsFieldMismatch(t *testing.T) {
	client := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"entity": map[string]any{
				"bvn":        map[string]any{"value": "2*****89012", "status": true},
				"first_name": map[string]any{"confidence_value": 12, "status": false},
				"last_name":  map[string]any{"confidence_value": 100, "status": true},
			},
		})
	})

	res, err := client.ValidateBVN(context.Background(), BVNRequest{BVN: "22222222222", FirstName: "Jane"})
	if err != nil {
		t.Fatal(err)
	}
	if res.Matched {
		t.Fatal("mismatched name reported as matched")
	}
	if res.Fields["first_name"] {
		t.Fatal("first_name field should be false")
	}
}

func TestLookupNINChecksSuppliedNamesLocally(t *testing.T) {
	client := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/v1/kyc/nin" || r.URL.Query().Get("nin") != "70123456789" {
			t.Errorf("unexpected request: %s", r.URL.String())
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"entity": map[string]any{
				"first_name":    "JOHN",
				"last_name":     "DOE",
				"middle_name":   "MUSA",
				"date_of_birth": "1982-01-01",
				"photo":         "ignored",
			},
		})
	})

	ok, err := client.LookupNIN(context.Background(), NINRequest{
		NIN: "70123456789", FirstName: "john", LastName: "Doe", DOB: "1982-01-01",
	})
	if err != nil {
		t.Fatal(err)
	}
	if !ok.Matched || !ok.Fields["first_name"] || !ok.Fields["last_name"] || !ok.Fields["date_of_birth"] {
		t.Fatalf("expected all fields to match: %+v", ok)
	}
	if ok.IdentifierMasked != "7*******789" {
		t.Fatalf("masked = %q", ok.IdentifierMasked)
	}

	bad, err := client.LookupNIN(context.Background(), NINRequest{NIN: "70123456789", LastName: "Smith"})
	if err != nil {
		t.Fatal(err)
	}
	if bad.Matched || bad.Fields["last_name"] {
		t.Fatal("mismatched surname reported as matched")
	}
}

func TestCheckLivenessParsesEntity(t *testing.T) {
	client := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/api/v1/ml/liveness" {
			t.Errorf("unexpected request: %s %s", r.Method, r.URL.Path)
		}
		var body map[string]string
		_ = json.NewDecoder(r.Body).Decode(&body)
		if body["image"] != "base64-image" {
			t.Errorf("image = %q", body["image"])
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"entity": map[string]any{
				"face":     map[string]any{"face_detected": true},
				"liveness": map[string]any{"liveness_check": true, "liveness_probability": 98.5},
			},
		})
	})

	res, err := client.CheckLiveness(context.Background(), "base64-image")
	if err != nil {
		t.Fatal(err)
	}
	if !res.Passed || !res.FaceDetected || res.Probability != 98.5 {
		t.Fatalf("unexpected liveness result: %+v", res)
	}
}

func TestGetVerification(t *testing.T) {
	client := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/v1/kyc/verification" || r.URL.Query().Get("reference_id") != "DJ-123" {
			t.Errorf("unexpected request: %s", r.URL.String())
		}
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":              true,
			"reference_id":        "DJ-123",
			"verification_status": "Completed",
			"verification_mode":   "LIVENESS",
			"id_type":             "BVN",
			"data": map[string]any{
				"selfie": map[string]any{"status": true, "message": "ok"},
				"id":     map[string]any{"status": true, "message": "ok"},
			},
		})
	})

	v, err := client.GetVerification(context.Background(), "DJ-123")
	if err != nil {
		t.Fatal(err)
	}
	if !v.Status || v.VerificationStatus != "Completed" || !v.Data["selfie"].Status {
		t.Fatalf("unexpected verification: %+v", v)
	}
}

func TestAPIErrorUsesDojahErrorMessage(t *testing.T) {
	client := testClient(t, func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"error":"Unauthorized"}`))
	})

	_, err := client.ValidateBVN(context.Background(), BVNRequest{BVN: "22222222222"})
	if err == nil {
		t.Fatal("expected an error")
	}
	var apiErr *APIError
	if !errors.As(err, &apiErr) || apiErr.StatusCode != http.StatusUnauthorized {
		t.Fatalf("error = %v", err)
	}
	if !strings.Contains(apiErr.Message, "Unauthorized") {
		t.Fatalf("message = %q", apiErr.Message)
	}
}

func TestNotConfigured(t *testing.T) {
	client := New("https://sandbox.dojah.io", "", "", "")
	if client.Configured() {
		t.Fatal("empty client reported configured")
	}
	if _, err := client.ValidateBVN(context.Background(), BVNRequest{BVN: "22222222222"}); err == nil {
		t.Fatal("expected ErrNotConfigured")
	}
}

func TestMaskIdentifier(t *testing.T) {
	cases := map[string]string{
		"22222222222": "2*******222", // 11 chars: first + 7 stars + last 3
		"70123456789": "7*******789",
		"1234":        "1234",
		"123":         "***",
		"":            "",
	}
	for in, want := range cases {
		got := MaskIdentifier(in)
		if got != want {
			t.Fatalf("MaskIdentifier(%q) = %q, want %q", in, got, want)
		}
	}
}
