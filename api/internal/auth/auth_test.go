package auth

import (
	"strings"
	"testing"
)

func TestHashAndVerifyPassword(t *testing.T) {
	hash, err := HashPassword("correct-horse-1")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(hash, "$argon2id$") {
		t.Fatalf("unexpected hash format: %s", hash)
	}
	ok, err := VerifyPassword(hash, "correct-horse-1")
	if err != nil || !ok {
		t.Fatalf("valid password rejected: %v", err)
	}
	ok, err = VerifyPassword(hash, "wrong-password-1")
	if err != nil || ok {
		t.Fatalf("wrong password accepted: %v", err)
	}
}

func TestVerifyPasswordRejectsMalformedHash(t *testing.T) {
	for _, encoded := range []string{"", "plaintext", "$argon2id$v=19$bad"} {
		if _, err := VerifyPassword(encoded, "anything"); err == nil {
			t.Fatalf("accepted malformed hash %q", encoded)
		}
	}
}

func TestPasswordPolicy(t *testing.T) {
	valid := []string{"password1", "Abcdefg1", "a1bcdefgh"}
	for _, pw := range valid {
		if err := ValidatePassword(pw); err != nil {
			t.Fatalf("valid password %q rejected: %v", pw, err)
		}
	}
	invalid := []string{"", "short1", "allletters", "12345678", "       1"}
	for _, pw := range invalid {
		if err := ValidatePassword(pw); err == nil {
			t.Fatalf("weak password %q accepted", pw)
		}
	}
}

func TestTokensAndCodes(t *testing.T) {
	token, err := RandomToken(32)
	if err != nil || len(token) < 40 {
		t.Fatalf("token = %q, %v", token, err)
	}
	if HashToken(token) == token {
		t.Fatal("token hash equals raw token")
	}
	if HashToken(token) != HashToken(token) {
		t.Fatal("token hash is not deterministic")
	}
	if HashToken(token) == HashToken(token+"x") {
		t.Fatal("different tokens hash equally")
	}

	code, err := NewOTP()
	if err != nil || len(code) != 6 {
		t.Fatalf("otp = %q, %v", code, err)
	}
	if HashCode("secret", "A@Example.com", code) != HashCode("secret", "a@example.com ", code) {
		t.Fatal("code hash should be email-case-insensitive")
	}
	if HashCode("secret", "a@example.com", code) == HashCode("other", "a@example.com", code) {
		t.Fatal("code hash ignores the secret")
	}
}

func TestHashIdentifier(t *testing.T) {
	a := HashIdentifier("secret", "bvn", "22222222222")
	b := HashIdentifier("secret", "BVN", " 22222222222 ")
	if a != b {
		t.Fatal("identifier hash should normalize method and whitespace")
	}
	if HashIdentifier("other", "bvn", "22222222222") == a {
		t.Fatal("identifier hash ignores the secret")
	}
}
