package httpapi

import "testing"

func TestClassifyLedgerTx(t *testing.T) {
	cases := []struct {
		name                    string
		txType                  string
		salary, wallet, pending int64
		direction               string
		amount                  int64
	}{
		{"salary received", "salary_received", -100000, 0, 0, "in", 100000},
		{"wallet allocation", "wallet_allocation", 30000, -30000, 0, "internal", 30000},
		{"transfer started", "transfer_started", 10000, 0, -10000, "internal", 10000},
		{"transfer succeeded", "transfer_succeeded", 0, 0, 10000, "out", 10000},
		{"transfer failed refund", "transfer_failed", -10000, 0, 10000, "internal", 10000},
		{"transfer reversed", "transfer_reversed", -10000, 0, 0, "in", 10000},
		{"wallet to salary", "wallet_to_salary", -5000, 5000, 0, "internal", 5000},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			direction, amount := classifyLedgerTx(tc.txType, tc.salary, tc.wallet, tc.pending)
			if direction != tc.direction || amount != tc.amount {
				t.Fatalf("got %q %d, want %q %d", direction, amount, tc.direction, tc.amount)
			}
		})
	}
}
