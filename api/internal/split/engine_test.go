package split

import (
	"testing"
	"time"
)

func rule(id string, priority int, createdAt time.Time, method string, value int64) Rule {
	return Rule{ID: id, Priority: priority, CreatedAt: createdAt, Method: method, Value: value}
}

func TestPriorityOrder(t *testing.T) {
	base := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	plan := Allocate(100_000, []Rule{
		rule("low", 3, base, MethodFixed, 10_000),
		rule("high", 1, base, MethodFixed, 40_000),
		rule("mid", 2, base, MethodFixed, 20_000),
	})
	ids := []string{}
	for _, item := range plan.Items {
		ids = append(ids, item.RuleID)
	}
	want := []string{"high", "mid", "low"}
	if len(ids) != len(want) {
		t.Fatalf("ids = %v", ids)
	}
	for i := range want {
		if ids[i] != want[i] {
			t.Fatalf("ids = %v, want %v", ids, want)
		}
	}
}

func TestTieGoesToOlderRule(t *testing.T) {
	older := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	newer := older.Add(time.Hour)
	plan := Allocate(50_000, []Rule{
		rule("newer", 1, newer, MethodFixed, 50_000),
		rule("older", 1, older, MethodFixed, 50_000),
	})
	if plan.Items[0].RuleID != "older" || plan.Items[0].Allocated != 50_000 {
		t.Fatalf("first item = %+v", plan.Items[0])
	}
	if plan.Items[1].Status != StatusSkipped {
		t.Fatalf("second item status = %s", plan.Items[1].Status)
	}
}

func TestPercentageRoundsDownFromOriginal(t *testing.T) {
	base := time.Now().UTC()
	plan := Allocate(100_000, []Rule{
		rule("half", 1, base, MethodPercentage, 5000),  // 50%
		rule("third", 2, base, MethodPercentage, 3333), // 33.33% -> 33330
	})
	if plan.Items[0].Requested != 50_000 || plan.Items[0].Allocated != 50_000 {
		t.Fatalf("half = %+v", plan.Items[0])
	}
	if plan.Items[1].Requested != 33_330 {
		t.Fatalf("third requested = %d", plan.Items[1].Requested)
	}
	if plan.Allocated+plan.Remaining != 100_000 {
		t.Fatalf("allocated %d + remaining %d != amount", plan.Allocated, plan.Remaining)
	}
}

func TestInsufficientFundsSkipsAndLaterRuns(t *testing.T) {
	base := time.Now().UTC()
	plan := Allocate(1_000_000, []Rule{
		rule("big", 1, base, MethodFixed, 800_000),
		rule("toobig", 2, base, MethodFixed, 300_000), // skip: only 200000 left
		rule("small", 3, base, MethodFixed, 150_000),  // still runs
	})
	if plan.Items[1].Status != StatusSkipped || plan.Items[1].Reason != "insufficient funds" {
		t.Fatalf("second item = %+v", plan.Items[1])
	}
	if plan.Items[2].Status != StatusSucceeded || plan.Items[2].Allocated != 150_000 {
		t.Fatalf("third item = %+v", plan.Items[2])
	}
	if plan.Allocated != 950_000 || plan.Remaining != 50_000 {
		t.Fatalf("allocated=%d remaining=%d", plan.Allocated, plan.Remaining)
	}
}

func TestNeverAllocatesMoreThanAvailable(t *testing.T) {
	base := time.Now().UTC()
	rules := []Rule{
		rule("a", 1, base, MethodFixed, 999),
		rule("b", 2, base, MethodPercentage, 9900),
		rule("c", 3, base, MethodFixed, 1),
		rule("d", 4, base, MethodPercentage, 10000),
	}
	plan := Allocate(1_000, rules)
	if plan.Allocated > 1_000 {
		t.Fatalf("allocated %d exceeds amount", plan.Allocated)
	}
	for _, item := range plan.Items {
		if item.Status == StatusSucceeded && item.Allocated != item.Requested {
			t.Fatalf("succeeded item mismatch: %+v", item)
		}
		if item.Status == StatusSkipped && item.Allocated != 0 {
			t.Fatalf("skipped item allocated: %+v", item)
		}
	}
}

func TestFullPercentageAndZeroAmount(t *testing.T) {
	base := time.Now().UTC()
	plan := Allocate(200_000, []Rule{
		rule("all", 1, base, MethodPercentage, 10000),
	})
	if plan.Items[0].Allocated != 200_000 {
		t.Fatalf("allocated = %d", plan.Items[0].Allocated)
	}
	if got := Allocate(0, nil); len(got.Items) != 0 {
		t.Fatalf("zero amount plan = %+v", got)
	}
}

func TestFixedExactAmount(t *testing.T) {
	base := time.Now().UTC()
	plan := Allocate(123_456, []Rule{
		rule("exact", 1, base, MethodFixed, 123_456),
	})
	if plan.Items[0].Status != StatusSucceeded || plan.Remaining != 0 {
		t.Fatalf("plan = %+v", plan)
	}
}

func TestAllocateWithAvailableUsesOriginalForPercentage(t *testing.T) {
	rules := []Rule{
		{ID: "a", Priority: 1, Method: MethodPercentage, Value: 5000},
		{ID: "b", Priority: 2, Method: MethodFixed, Value: 20_000},
	}
	plan := AllocateWithAvailable(100_000, 60_000, rules)
	if len(plan.Items) != 2 {
		t.Fatalf("items = %d, want 2", len(plan.Items))
	}
	if plan.Items[0].Requested != 50_000 || plan.Items[0].Allocated != 50_000 {
		t.Fatalf("percentage item = %+v", plan.Items[0])
	}
	if plan.Items[1].Status != StatusSkipped {
		t.Fatalf("fixed item status = %q, want skipped", plan.Items[1].Status)
	}
	if plan.Allocated != 50_000 {
		t.Fatalf("allocated = %d, want 50000", plan.Allocated)
	}
}
