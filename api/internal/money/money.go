// Package money converts between naira input and integer kobo without
// floating-point arithmetic.
package money

import (
	"errors"
	"fmt"
	"strconv"
	"strings"
)

var ErrInvalidAmount = errors.New("invalid amount")

// ParseNaira turns "1,234.5" into 123450 kobo. It rejects negatives, more than
// two decimal places, and empty input.
func ParseNaira(input string) (int64, error) {
	s := strings.TrimSpace(strings.ReplaceAll(input, ",", ""))
	s = strings.TrimPrefix(s, "₦")
	if s == "" {
		return 0, ErrInvalidAmount
	}
	if strings.HasPrefix(s, "-") {
		return 0, ErrInvalidAmount
	}
	parts := strings.Split(s, ".")
	if len(parts) > 2 {
		return 0, ErrInvalidAmount
	}
	whole := parts[0]
	if whole == "" {
		whole = "0"
	}
	for _, r := range whole {
		if r < '0' || r > '9' {
			return 0, ErrInvalidAmount
		}
	}
	frac := ""
	if len(parts) == 2 {
		frac = parts[1]
	}
	if len(frac) > 2 {
		return 0, ErrInvalidAmount
	}
	for _, r := range frac {
		if r < '0' || r > '9' {
			return 0, ErrInvalidAmount
		}
	}
	frac += strings.Repeat("0", 2-len(frac))
	naira, err := strconv.ParseInt(whole, 10, 64)
	if err != nil || naira > 1_000_000_000_000 {
		return 0, ErrInvalidAmount
	}
	kobo, err := strconv.ParseInt(frac, 10, 64)
	if err != nil {
		return 0, ErrInvalidAmount
	}
	return naira*100 + kobo, nil
}

// String renders kobo as a plain decimal naira amount, e.g. 123450 -> "1234.50".
func String(kobo int64) string {
	sign := ""
	if kobo < 0 {
		sign = "-"
		kobo = -kobo
	}
	return fmt.Sprintf("%s%d.%02d", sign, kobo/100, kobo%100)
}

// PercentOf returns floor(amount * basisPoints / 10000).
func PercentOf(amount, basisPoints int64) int64 {
	if amount <= 0 || basisPoints <= 0 {
		return 0
	}
	return amount * basisPoints / 10000
}
