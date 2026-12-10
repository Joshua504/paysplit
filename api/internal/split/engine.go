// Package split computes how a salary is allocated across active rules. It is
// a pure function so Phase 4 can reuse it for both automatic runs and the Run
// Now preview without duplicating the rules.
package split

import (
	"sort"
	"time"
)

const (
	MethodFixed      = "fixed"
	MethodPercentage = "percentage"

	StatusSucceeded = "succeeded"
	StatusSkipped   = "skipped"

	basisPointsPerHundred = 10000
)

// Rule is the subset of a split rule the engine needs.
type Rule struct {
	ID        string
	Priority  int
	CreatedAt time.Time
	Method    string
	Value     int64 // kobo for fixed, basis points for percentage
}

// Item is the computed allocation for one rule.
type Item struct {
	RuleID    string `json:"rule_id"`
	Priority  int    `json:"priority"`
	Method    string `json:"method"`
	Value     int64  `json:"value"`
	Requested int64  `json:"requested"`
	Allocated int64  `json:"allocated"`
	Status    string `json:"status"`
	Reason    string `json:"reason,omitempty"`
}

// Plan is the result of allocating amount across rules.
type Plan struct {
	Items     []Item `json:"items"`
	Allocated int64  `json:"allocated"`
	Remaining int64  `json:"remaining"`
}

// Plan allocates salary amount (integer kobo) across rules in priority order,
// then creation time for ties. A rule that cannot be fully funded is skipped
// and later rules still run. Percentages use the original amount and round
// down, so the total never exceeds amount.
func Allocate(amount int64, rules []Rule) Plan {
	if amount <= 0 {
		return Plan{Items: []Item{}}
	}

	sorted := append([]Rule(nil), rules...)
	sort.SliceStable(sorted, func(i, j int) bool {
		if sorted[i].Priority != sorted[j].Priority {
			return sorted[i].Priority < sorted[j].Priority
		}
		if !sorted[i].CreatedAt.Equal(sorted[j].CreatedAt) {
			return sorted[i].CreatedAt.Before(sorted[j].CreatedAt)
		}
		return sorted[i].ID < sorted[j].ID
	})

	available := amount
	items := make([]Item, 0, len(sorted))
	for _, rule := range sorted {
		requested := requestedAmount(amount, rule)
		if requested <= 0 {
			continue
		}

		item := Item{
			RuleID:    rule.ID,
			Priority:  rule.Priority,
			Method:    rule.Method,
			Value:     rule.Value,
			Requested: requested,
		}

		if requested <= available {
			item.Allocated = requested
			item.Status = StatusSucceeded
			available -= requested
		} else {
			item.Status = StatusSkipped
			item.Reason = "insufficient funds"
		}
		items = append(items, item)
	}

	return Plan{Items: items, Allocated: amount - available, Remaining: available}
}

// requestedAmount returns how much a rule wants from the original amount.
func requestedAmount(amount int64, rule Rule) int64 {
	switch rule.Method {
	case MethodFixed:
		return rule.Value
	case MethodPercentage:
		bps := rule.Value
		if bps < 0 {
			bps = 0
		}
		if bps > basisPointsPerHundred {
			bps = basisPointsPerHundred
		}
		return amount * bps / basisPointsPerHundred
	default:
		return 0
	}
}
