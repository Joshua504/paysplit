package money

import "testing"

func TestParseNaira(t *testing.T) {
	ok := map[string]int64{
		"0":         0,
		"1":         100,
		"0.5":       50,
		"0.05":      5,
		"1.25":      125,
		"1,250.50":  125050,
		"₦10,000":   1000000,
		"250000.00": 25000000,
		" 12.3 ":    1230,
	}
	for in, want := range ok {
		got, err := ParseNaira(in)
		if err != nil || got != want {
			t.Fatalf("ParseNaira(%q) = %d, %v; want %d", in, got, err, want)
		}
	}
	bad := []string{"", "-1", "1.234", "abc", "1.2.3", "12,3.4.5", "1e5"}
	for _, in := range bad {
		if _, err := ParseNaira(in); err == nil {
			t.Fatalf("ParseNaira(%q) accepted invalid input", in)
		}
	}
}

func TestString(t *testing.T) {
	cases := map[int64]string{
		0:      "0.00",
		5:      "0.05",
		125050: "1250.50",
		-100:   "-1.00",
	}
	for in, want := range cases {
		if got := String(in); got != want {
			t.Fatalf("String(%d) = %q, want %q", in, got, want)
		}
	}
}

func TestPercentOfRoundsDown(t *testing.T) {
	cases := []struct{ amount, bps, want int64 }{
		{100000, 5000, 50000}, // 50%
		{101, 3333, 33},       // floor
		{0, 5000, 0},
		{100000, 10000, 100000},
	}
	for _, c := range cases {
		if got := PercentOf(c.amount, c.bps); got != c.want {
			t.Fatalf("PercentOf(%d,%d) = %d, want %d", c.amount, c.bps, got, c.want)
		}
	}
}
