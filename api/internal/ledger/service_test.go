package ledger

import "testing"

func TestValidateEntries(t *testing.T) {
	balanced := []Entry{{AccountID: "a", Amount: 500}, {AccountID: "b", Amount: -500}}
	if err := ValidateEntries(balanced); err != nil {
		t.Fatalf("balanced rejected: %v", err)
	}

	cases := []struct {
		name    string
		entries []Entry
	}{
		{"unbalanced", []Entry{{AccountID: "a", Amount: 500}, {AccountID: "b", Amount: -400}}},
		{"single", []Entry{{AccountID: "a", Amount: 0}}},
		{"zero amount", []Entry{{AccountID: "a", Amount: 100}, {AccountID: "b", Amount: -100}, {AccountID: "c", Amount: 0}}},
		{"missing account", []Entry{{Amount: 100}, {AccountID: "b", Amount: -100}}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if err := ValidateEntries(tc.entries); err == nil {
				t.Fatalf("invalid entries accepted: %+v", tc.entries)
			}
		})
	}
}

func TestSignedBalance(t *testing.T) {
	if got := SignedBalance(-500, true); got != 500 {
		t.Fatalf("liability balance = %d, want 500", got)
	}
	if got := SignedBalance(500, false); got != 500 {
		t.Fatalf("asset balance = %d, want 500", got)
	}
	if got := SignedBalance(-1000, false); got != -1000 {
		t.Fatalf("asset balance = %d, want -1000", got)
	}
}

func TestIsLiability(t *testing.T) {
	for _, accountType := range []string{AccountUserSalary, AccountWallet, AccountPendingPayout} {
		if !IsLiability(accountType) {
			t.Fatalf("%s should be a liability", accountType)
		}
	}
	if IsLiability(AccountProviderClearing) {
		t.Fatal("provider clearing should be an asset")
	}
}

func TestNewReferenceUnique(t *testing.T) {
	if NewReference("ledger") == NewReference("ledger") {
		t.Fatal("references should be unique")
	}
}
