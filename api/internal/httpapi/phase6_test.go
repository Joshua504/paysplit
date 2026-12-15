package httpapi

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"paysplit/api/internal/split"
)

func TestAdminRoutesRejectUnauthenticatedAndCustomerSessions(t *testing.T) {
	handler := testServer(t, nil)

	adminEndpoints := []struct {
		method string
		path   string
	}{
		{http.MethodGet, "/api/v1/admin/me"},
		{http.MethodPatch, "/api/v1/admin/me"},
		{http.MethodGet, "/api/v1/admin/stats"},
		{http.MethodGet, "/api/v1/admin/users"},
		{http.MethodGet, "/api/v1/admin/users/00000000-0000-0000-0000-000000000001"},
		{http.MethodGet, "/api/v1/admin/salaries"},
		{http.MethodGet, "/api/v1/admin/runs"},
		{http.MethodGet, "/api/v1/admin/runs/00000000-0000-0000-0000-000000000001"},
		{http.MethodGet, "/api/v1/admin/payins"},
		{http.MethodPost, "/api/v1/admin/payins"},
		{http.MethodGet, "/api/v1/admin/payins/00000000-0000-0000-0000-000000000001"},
		{http.MethodGet, "/api/v1/admin/audit"},
	}

	for _, tc := range adminEndpoints {
		t.Run(tc.method+" "+tc.path, func(t *testing.T) {
			req := httptest.NewRequest(tc.method, tc.path, strings.NewReader("{}"))
			req.Header.Set("Origin", "http://localhost:5173")
			// Customer cookie must never grant admin access.
			req.AddCookie(&http.Cookie{Name: sessionCookieName, Value: "customer-session-token"})
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)

			if rec.Code != http.StatusUnauthorized {
				t.Fatalf("status = %d, want 401; body=%s", rec.Code, rec.Body.String())
			}
			var body ErrorBody
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if body.Code != "unauthorized" {
				t.Fatalf("code = %q, want unauthorized", body.Code)
			}
		})
	}
}

func TestCustomerProtectedRoutesRequireSession(t *testing.T) {
	handler := testServer(t, nil)

	endpoints := []struct {
		method string
		path   string
	}{
		{http.MethodGet, "/api/v1/me"},
		{http.MethodPost, "/api/v1/me/password"},
		{http.MethodDelete, "/api/v1/me"},
		{http.MethodGet, "/api/v1/export"},
		{http.MethodGet, "/api/v1/notifications"},
		{http.MethodPost, "/api/v1/notifications/read-all"},
		{http.MethodGet, "/api/v1/preferences"},
		{http.MethodPatch, "/api/v1/preferences"},
		{http.MethodGet, "/api/v1/dashboard"},
		{http.MethodGet, "/api/v1/transactions"},
		{http.MethodPost, "/api/v1/split-runs"},
	}

	for _, tc := range endpoints {
		t.Run(tc.method+" "+tc.path, func(t *testing.T) {
			req := httptest.NewRequest(tc.method, tc.path, strings.NewReader("{}"))
			req.Header.Set("Origin", "http://localhost:5173")
			// Admin cookie must never act as a customer session.
			req.AddCookie(&http.Cookie{Name: adminCookieName, Value: "admin-session-token"})
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)

			if rec.Code != http.StatusUnauthorized {
				t.Fatalf("status = %d, want 401; body=%s", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestRequireAdminRejectsContextWithOnlyCustomerUser(t *testing.T) {
	s := &Server{log: slog.New(slog.NewTextHandler(io.Discard, nil))}
	handler := s.requireAdmin(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	req := httptest.NewRequest(http.MethodGet, "/api/v1/admin/stats", nil)
	req = req.WithContext(withUser(req.Context(), &User{ID: "user-1", KYCStatus: "approved"}))
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", rec.Code)
	}
}

func TestRequireApprovedKYCBlocksAllNonApprovedStatuses(t *testing.T) {
	s := &Server{log: slog.New(slog.NewTextHandler(io.Discard, nil))}
	handler := s.requireApprovedKYC(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	for _, status := range []string{
		"not_started",
		"in_progress",
		"pending_review",
		"action_required",
		"rejected",
		"reverification_required",
	} {
		t.Run(status, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/api/v1/split-runs", nil)
			req = req.WithContext(withUser(req.Context(), &User{ID: "u1", KYCStatus: status}))
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			if rec.Code != http.StatusForbidden {
				t.Fatalf("status = %d, want 403 for kyc_status=%s", rec.Code, status)
			}
		})
	}
}

func TestAdminPayinValidationBeforeDB(t *testing.T) {
	s := &Server{log: slog.New(slog.NewTextHandler(io.Discard, nil))}
	handler := http.HandlerFunc(s.adminPayinCreate)

	cases := []struct {
		name string
		body string
	}{
		{"invalid user id", `{"user_id":"not-a-uuid","amount":10000}`},
		{"zero amount", `{"user_id":"00000000-0000-0000-0000-000000000001","amount":0}`},
		{"negative amount", `{"user_id":"00000000-0000-0000-0000-000000000001","amount":-500}`},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/api/v1/admin/payins", strings.NewReader(tc.body))
			req = req.WithContext(withAdmin(req.Context(), &Admin{ID: "admin-1"}))
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			if rec.Code != http.StatusUnprocessableEntity {
				t.Fatalf("status = %d, want 422; body=%s", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestParsePaginationAndMasking(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/api/v1/admin/users?limit=150&offset=25", nil)
	limit, offset := parsePagination(req)
	if limit != 150 || offset != 25 {
		t.Fatalf("got (%d, %d), want (150, 25)", limit, offset)
	}

	reqClamp := httptest.NewRequest(http.MethodGet, "/api/v1/admin/users?limit=500&offset=-5", nil)
	limit, offset = parsePagination(reqClamp)
	if limit != 50 || offset != 0 {
		t.Fatalf("got (%d, %d), want default (50, 0)", limit, offset)
	}

	if got := maskAccountNumber("0123456789"); got != "****6789" {
		t.Fatalf("maskAccountNumber = %q, want ****6789", got)
	}
}

func TestSplitAllocationConcurrencyDeterminism(t *testing.T) {
	now := time.Now().UTC()
	rules := []split.Rule{
		{ID: "r1", Priority: 1, CreatedAt: now, Method: "percentage", Value: 3000},
		{ID: "r2", Priority: 2, CreatedAt: now.Add(time.Second), Method: "fixed", Value: 15_000_00},
		{ID: "r3", Priority: 3, CreatedAt: now.Add(2 * time.Second), Method: "percentage", Value: 6000},
	}

	const workers = 24
	var wg sync.WaitGroup
	results := make([]split.Plan, workers)
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			results[idx] = split.AllocateWithAvailable(100_000_00, 100_000_00, rules)
		}(i)
	}
	wg.Wait()

	first := results[0]
	if first.Allocated != 45_000_00 || first.Remaining != 55_000_00 {
		t.Fatalf("unexpected allocation: %+v", first)
	}
	for i, res := range results {
		if res.Allocated != first.Allocated || res.Remaining != first.Remaining || len(res.Items) != len(first.Items) {
			t.Fatalf("worker %d diverged: %+v vs %+v", i, res, first)
		}
	}
}
