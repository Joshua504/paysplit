package sendpulse

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestSendUsesTokenAndBase64HTML(t *testing.T) {
	tokenCalls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/oauth/access_token":
			tokenCalls++
			if r.Method != http.MethodPost {
				t.Errorf("token method = %s", r.Method)
			}
			var body map[string]string
			_ = json.NewDecoder(r.Body).Decode(&body)
			if body["grant_type"] != "client_credentials" || body["client_id"] != "id" || body["client_secret"] != "secret" {
				t.Errorf("token body = %v", body)
			}
			_, _ = w.Write([]byte(`{"access_token":"token-1","token_type":"Bearer","expires_in":3600}`))
		case "/smtp/emails":
			if r.Header.Get("Authorization") != "Bearer token-1" {
				t.Errorf("authorization = %q", r.Header.Get("Authorization"))
			}
			var body struct {
				Email struct {
					HTML    string    `json:"html"`
					Text    string    `json:"text"`
					Subject string    `json:"subject"`
					From    address   `json:"from"`
					To      []address `json:"to"`
				} `json:"email"`
			}
			if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
				t.Fatal(err)
			}
			decoded, _ := base64.StdEncoding.DecodeString(body.Email.HTML)
			if string(decoded) != "<p>Hello</p>" {
				t.Errorf("decoded html = %q", decoded)
			}
			if body.Email.Text != "Hello" || body.Email.Subject != "Hi" {
				t.Errorf("payload = %+v", body.Email)
			}
			if body.Email.From.Email != "no-reply@example.com" || body.Email.To[0].Email != "ada@example.com" {
				t.Errorf("addresses = %+v", body.Email)
			}
			_, _ = w.Write([]byte(`{"result":true,"id":"msg-123"}`))
		default:
			t.Errorf("unexpected path %s", r.URL.Path)
		}
	}))
	defer srv.Close()

	client := New(srv.URL, "id", "secret", "no-reply@example.com", "PaySplit")
	id, err := client.Send(context.Background(), Email{
		ToEmail: "ada@example.com",
		ToName:  "Ada",
		Subject: "Hi",
		HTML:    "<p>Hello</p>",
		Text:    "Hello",
	})
	if err != nil {
		t.Fatal(err)
	}
	if id != "msg-123" {
		t.Fatalf("id = %q", id)
	}
	if tokenCalls != 1 {
		t.Fatalf("token calls = %d, want 1 cached token", tokenCalls)
	}
}

func TestSenders(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/oauth/access_token":
			_, _ = w.Write([]byte(`{"access_token":"token","expires_in":3600}`))
		case "/smtp/senders":
			if r.Header.Get("Authorization") != "Bearer token" {
				t.Errorf("authorization = %q", r.Header.Get("Authorization"))
			}
			_, _ = w.Write([]byte(`["no-reply@example.com","hello@example.com"]`))
		default:
			t.Errorf("unexpected path %s", r.URL.Path)
		}
	}))
	defer srv.Close()

	client := New(srv.URL, "id", "secret", "no-reply@example.com", "PaySplit")
	senders, err := client.Senders(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if len(senders) != 2 || senders[0] != "no-reply@example.com" {
		t.Fatalf("senders = %v", senders)
	}
}

func TestAPIError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"message":"Bad credentials","error_code":401}`))
	}))
	defer srv.Close()
	client := New(srv.URL, "id", "secret", "no-reply@example.com", "PaySplit")
	_, err := client.Send(context.Background(), Email{ToEmail: "a@b.com", Subject: "x", Text: "y"})
	if err == nil || !strings.Contains(err.Error(), "Bad credentials") {
		t.Fatalf("err = %v", err)
	}
}

func TestNotConfigured(t *testing.T) {
	client := New("https://api.sendpulse.com", "", "", "", "")
	if client.Configured() {
		t.Fatal("empty client reported configured")
	}
	if _, err := client.Send(context.Background(), Email{ToEmail: "a@b.com", Subject: "x", Text: "y"}); err == nil {
		t.Fatal("expected ErrNotConfigured")
	}
}
