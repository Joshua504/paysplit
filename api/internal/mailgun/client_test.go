package mailgun

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestSendUsesBasicAuthAndFormFields(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v3/sandbox.example/messages" {
			t.Errorf("path = %s", r.URL.Path)
		}
		user, pass, ok := r.BasicAuth()
		if !ok || user != "api" || pass != "key-123" {
			t.Errorf("basic auth = %q/%q/%v", user, pass, ok)
		}
		if err := r.ParseForm(); err != nil {
			t.Fatal(err)
		}
		if r.Form.Get("from") != "PaySplit <no-reply@example.com>" {
			t.Errorf("from = %q", r.Form.Get("from"))
		}
		if r.Form.Get("to") != "Ada <ada@example.com>" {
			t.Errorf("to = %q", r.Form.Get("to"))
		}
		if r.Form.Get("subject") != "Hello" || r.Form.Get("text") != "body" || r.Form.Get("html") != "<p>body</p>" {
			t.Errorf("unexpected form: %v", r.Form)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"<msg@example.com>","message":"Queued. Thank you."}`))
	}))
	defer srv.Close()
	client := New(srv.URL, "sandbox.example", "key-123", "PaySplit <no-reply@example.com>")

	id, err := client.Send(context.Background(), Email{
		ToEmail: "ada@example.com",
		ToName:  "Ada",
		Subject: "Hello",
		Text:    "body",
		HTML:    "<p>body</p>",
	})
	if err != nil {
		t.Fatal(err)
	}
	if id != "<msg@example.com>" {
		t.Fatalf("id = %q", id)
	}
}

func TestDomainCheck(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v3/domains/sandbox.example" {
			t.Errorf("path = %s", r.URL.Path)
		}
		_, _ = w.Write([]byte(`{"domain":{"name":"sandbox.example","state":"active","type":"sandbox"}}`))
	}))
	defer srv.Close()
	client := New(srv.URL, "sandbox.example", "key-123", "PaySplit <no-reply@example.com>")
	domain, err := client.CheckDomain(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if domain.State != "active" || domain.Type != "sandbox" {
		t.Fatalf("domain = %+v", domain)
	}
}

func TestAPIError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
		_, _ = w.Write([]byte(`{"message":"Forbidden"}`))
	}))
	defer srv.Close()
	client := New(srv.URL, "sandbox.example", "bad", "PaySplit <no-reply@example.com>")
	_, err := client.Send(context.Background(), Email{ToEmail: "a@b.com", Subject: "x", Text: "y"})
	if err == nil || !strings.Contains(err.Error(), "Forbidden") {
		t.Fatalf("err = %v", err)
	}
}

func TestNotConfigured(t *testing.T) {
	client := New("https://api.mailgun.net", "", "", "")
	if client.Configured() {
		t.Fatal("empty client reported configured")
	}
	if _, err := client.Send(context.Background(), Email{ToEmail: "a@b.com", Subject: "x", Text: "y"}); err == nil {
		t.Fatal("expected ErrNotConfigured")
	}
}
