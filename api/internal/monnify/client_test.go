package monnify

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestVerifyWebhookSignatureVector(t *testing.T) {
	// Published vector for HMAC-SHA512 of the raw body keyed with the secret.
	const (
		secret   = "31e093ec99d48c99502b2a72f4ffaefd"
		body     = `{"eventType":"SUCCESSFUL_TRANSACTION","eventData":{"transactionReference":"MNFY|20261118120000|000001","paymentReference":"order-1001","paidOn":"2026-11-18 12:00:00.0","amountPaid":5000.00,"settlementAmount":4925.00,"paymentStatus":"PAID","customer":{"email":"customer@example.com","name":"Ada Customer"}}}`
		expected = "5269d75e9a91bbc1b290d81409e2f454877c04f32074eb935f250fd128aa392800200f96f30e475de50e948abcec0d0df0d851195c9ac23e60e1d2877bebb8af"
	)
	client := New("https://sandbox.monnify.com", "key", secret, "contract")
	if got := ComputeSignature(secret, []byte(body)); got != expected {
		t.Fatalf("signature vector mismatch:\n got %s\nwant %s", got, expected)
	}
	if !client.VerifyWebhookSignature([]byte(body), strings.ToUpper(expected)) {
		t.Fatal("valid signature rejected (header should be case-insensitive)")
	}
	if client.VerifyWebhookSignature([]byte(body), "") {
		t.Fatal("missing signature accepted")
	}
	if client.VerifyWebhookSignature([]byte(body), expected[:127]+"0") {
		t.Fatal("tampered signature accepted")
	}
	if client.VerifyWebhookSignature([]byte(body+" "), expected) {
		t.Fatal("signature accepted for a different body")
	}
}

func TestMoneyMarshalsAsNaira(t *testing.T) {
	cases := map[Money]string{
		0:         "0.00",
		5:         "0.05",
		100:       "1.00",
		12345:     "123.45",
		100000000: "1000000.00",
	}
	for kobo, want := range cases {
		got, err := json.Marshal(kobo)
		if err != nil {
			t.Fatal(err)
		}
		if string(got) != want {
			t.Fatalf("Money(%d) = %s, want %s", kobo, got, want)
		}
	}
}

func TestIncompleteConfigIsNotConfigured(t *testing.T) {
	c := New("https://sandbox.monnify.com", "key", "", "contract")
	if c.Configured() {
		t.Fatal("client with an empty secret reported configured")
	}
}
