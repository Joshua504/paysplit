package httpapi

import (
	"context"
	"encoding/csv"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jung-kurt/gofpdf/v2"

	"paysplit/api/internal/money"
)

// ---------------------------------------------------------------------------
// Transaction classification
// ---------------------------------------------------------------------------

// classifyLedgerTx derives the user-facing direction and amount from the entry
// sums on the user's own accounts. Liabilities (salary, wallet, pending payout)
// are the user's money; a net decrease is money out and a net increase is money
// in. Internal moves net to zero and report the moved amount.
func classifyLedgerTx(txType string, salary, wallet, pending int64) (direction string, amount int64) {
	net := -(salary + wallet + pending)
	if net > 0 {
		return "in", net
	}
	if net < 0 {
		return "out", -net
	}
	moved := salary
	if moved < 0 {
		moved = -moved
	}
	if wallet < 0 {
		wallet = -wallet
	}
	if wallet > moved {
		moved = wallet
	}
	if pending < 0 {
		pending = -pending
	}
	if pending > moved {
		moved = pending
	}
	return "internal", moved
}

var directionTypes = map[string][]string{
	"in":       {"salary_received", "transfer_reversed"},
	"out":      {"transfer_succeeded"},
	"internal": {"wallet_allocation", "transfer_started", "transfer_failed", "wallet_to_salary"},
}

var transactionLabels = map[string]string{
	"salary_received":    "Salary received",
	"wallet_allocation":  "Allocated",
	"transfer_started":   "Payout reserved",
	"transfer_succeeded": "Payout sent",
	"transfer_failed":    "Payout returned",
	"transfer_reversed":  "Payout reversed",
	"wallet_to_salary":   "Moved to salary",
}

type transactionResponse struct {
	ID                string    `json:"id"`
	Reference         string    `json:"reference"`
	Type              string    `json:"type"`
	Direction         string    `json:"direction"`
	Amount            int64     `json:"amount"`
	Label             string    `json:"label"`
	Description       string    `json:"description"`
	CreatedAt         time.Time `json:"created_at"`
	DestinationName   string    `json:"destination_name"`
	DestinationType   string    `json:"destination_type"`
	Category          string    `json:"category"`
	TransferStatus    string    `json:"transfer_status"`
	TransferReference string    `json:"transfer_reference"`
	SenderName        string    `json:"sender_name"`
	AccountName       string    `json:"account_name"`
}

type transactionRow struct {
	ID                string
	Reference         string
	Type              string
	Description       string
	CreatedAt         time.Time
	Salary            int64
	Wallet            int64
	Pending           int64
	SenderName        *string
	DestinationName   string
	DestinationType   string
	Category          string
	TransferStatus    string
	TransferReference string
	AccountName       string
}

func (row transactionRow) response() transactionResponse {
	direction, amount := classifyLedgerTx(row.Type, row.Salary, row.Wallet, row.Pending)
	label := transactionLabels[row.Type]
	if row.Type == "wallet_allocation" || row.Type == "transfer_started" || row.Type == "transfer_succeeded" {
		if row.DestinationName != "" {
			label += " " + row.DestinationName
		}
	}
	sender := ""
	if row.SenderName != nil {
		sender = *row.SenderName
	}
	return transactionResponse{
		ID:                row.ID,
		Reference:         row.Reference,
		Type:              row.Type,
		Direction:         direction,
		Amount:            amount,
		Label:             label,
		Description:       row.Description,
		CreatedAt:         row.CreatedAt,
		DestinationName:   row.DestinationName,
		DestinationType:   row.DestinationType,
		Category:          row.Category,
		TransferStatus:    row.TransferStatus,
		TransferReference: row.TransferReference,
		SenderName:        sender,
		AccountName:       row.AccountName,
	}
}

type transactionFilter struct {
	Type            string
	Direction       string
	DestinationType string
	Query           string
	From            string
	To              string
	Limit           int
	Offset          int
}

func parseTransactionFilter(r *http.Request) (transactionFilter, error) {
	f := transactionFilter{
		Type:            r.URL.Query().Get("type"),
		Direction:       r.URL.Query().Get("direction"),
		DestinationType: r.URL.Query().Get("destination_type"),
		Query:           strings.TrimSpace(r.URL.Query().Get("q")),
		From:            r.URL.Query().Get("from"),
		To:              r.URL.Query().Get("to"),
		Limit:           50,
	}
	if f.DestinationType != "" && f.DestinationType != "wallet" && f.DestinationType != "beneficiary" {
		return f, errors.New("destination_type must be wallet or beneficiary")
	}
	if value := r.URL.Query().Get("limit"); value != "" {
		n, err := strconv.Atoi(value)
		if err != nil || n < 1 || n > 200 {
			return f, errors.New("limit must be between 1 and 200")
		}
		f.Limit = n
	}
	if value := r.URL.Query().Get("offset"); value != "" {
		n, err := strconv.Atoi(value)
		if err != nil || n < 0 {
			return f, errors.New("offset must be at least 0")
		}
		f.Offset = n
	}
	return f, nil
}

func (f transactionFilter) where() (string, []any) {
	conditions := []string{"a.user_id = $1"}
	args := []any{}
	arg := func(value any) string {
		args = append(args, value)
		return "$" + strconv.Itoa(len(args)+1)
	}
	if f.Type != "" {
		conditions = append(conditions, "lt.type = "+arg(f.Type))
	}
	if f.DestinationType != "" {
		conditions = append(conditions, "i.destination_type = "+arg(f.DestinationType))
	}
	if f.Direction != "" {
		if types, ok := directionTypes[f.Direction]; ok {
			placeholders := make([]string, len(types))
			for i, t := range types {
				placeholders[i] = arg(t)
			}
			conditions = append(conditions, "lt.type IN ("+strings.Join(placeholders, ", ")+")")
		}
	}
	if f.Query != "" {
		conditions = append(conditions, "(lt.reference ILIKE "+arg("%"+f.Query+"%")+
			" OR COALESCE(lt.description, '') ILIKE "+arg("%"+f.Query+"%")+
			" OR COALESCE(i.destination_name, '') ILIKE "+arg("%"+f.Query+"%")+
			" OR COALESCE(t.reference, '') ILIKE "+arg("%"+f.Query+"%")+")")
	}
	if f.From != "" {
		if parsed, err := time.Parse(time.RFC3339, f.From); err == nil {
			conditions = append(conditions, "lt.created_at >= "+arg(parsed))
		}
	}
	if f.To != "" {
		if parsed, err := time.Parse(time.RFC3339, f.To); err == nil {
			conditions = append(conditions, "lt.created_at <= "+arg(parsed))
		}
	}
	return strings.Join(conditions, " AND "), args
}

func (s *Server) loadTransactions(ctx context.Context, userID string, filter transactionFilter) ([]transactionRow, int, error) {
	where, filterArgs := filter.where()
	args := append([]any{userID}, filterArgs...)
	base := `
		FROM ledger_transactions lt
		JOIN ledger_entries e ON e.transaction_id = lt.id
		JOIN ledger_accounts a ON a.id = e.account_id
		LEFT JOIN salary_payments sp ON sp.id = lt.salary_payment_id
		LEFT JOIN split_run_items i ON i.id = lt.split_run_item_id
		LEFT JOIN wallets w ON w.id = i.wallet_id
		LEFT JOIN beneficiaries b ON b.id = i.beneficiary_id
		LEFT JOIN transfers t ON t.id = lt.transfer_id
		WHERE ` + where + `
		GROUP BY lt.id, sp.sender_name, i.destination_name, i.destination_type,
		         w.category, b.category, t.status, t.reference, t.account_name`

	var total int
	if err := s.db.QueryRow(ctx, `SELECT COUNT(*) FROM (SELECT 1 `+base+`) x`,
		append(args, []any{}...)...).Scan(&total); err != nil {
		return nil, 0, err
	}

	queryArgs := append(args, filter.Limit, filter.Offset)
	rows, err := s.db.Query(ctx, `
		SELECT lt.id::text, lt.reference, lt.type, COALESCE(lt.description, ''), lt.created_at,
		       COALESCE(SUM(e.amount) FILTER (WHERE a.type = 'user_salary'), 0),
		       COALESCE(SUM(e.amount) FILTER (WHERE a.type = 'wallet'), 0),
		       COALESCE(SUM(e.amount) FILTER (WHERE a.type = 'pending_payout'), 0),
		       sp.sender_name,
		       COALESCE(i.destination_name, ''),
		       COALESCE(i.destination_type, ''),
		       COALESCE(t.status, ''),
		       COALESCE(t.reference, ''),
		       COALESCE(t.account_name, ''),
		       COALESCE(w.category, b.category, '')
		`+base+`
		ORDER BY lt.created_at DESC, lt.id DESC
		LIMIT $`+strconv.Itoa(len(args)+1)+` OFFSET $`+strconv.Itoa(len(args)+2),
		queryArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	items := []transactionRow{}
	for rows.Next() {
		var row transactionRow
		if err := rows.Scan(&row.ID, &row.Reference, &row.Type, &row.Description, &row.CreatedAt,
			&row.Salary, &row.Wallet, &row.Pending, &row.SenderName, &row.DestinationName,
			&row.DestinationType, &row.TransferStatus, &row.TransferReference, &row.AccountName, &row.Category); err != nil {
			return nil, 0, err
		}
		items = append(items, row)
	}
	return items, total, rows.Err()
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

type cashFlowDay struct {
	Date string `json:"date"`
	In   int64  `json:"in"`
	Out  int64  `json:"out"`
}

func (s *Server) dashboardSummary(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	ctx := r.Context()

	var salaryBalance, walletTotal, pendingTotal, totalReceived, totalAllocated, totalPaidOut int64
	if err := s.db.QueryRow(ctx, `
		SELECT
			COALESCE((SELECT -SUM(e.amount) FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id WHERE a.user_id = $1 AND a.type = 'user_salary'), 0),
			COALESCE((SELECT -SUM(e.amount) FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id WHERE a.user_id = $1 AND a.type = 'wallet'), 0),
			COALESCE((SELECT -SUM(e.amount) FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id WHERE a.user_id = $1 AND a.type = 'pending_payout'), 0),
			COALESCE((SELECT SUM(amount) FROM salary_payments WHERE user_id = $1), 0),
			COALESCE((SELECT -SUM(e.amount) FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id WHERE a.user_id = $1 AND a.type = 'wallet' AND e.amount < 0), 0),
			COALESCE((SELECT SUM(amount) FROM transfers WHERE user_id = $1 AND status = 'successful'), 0)`,
		user.ID).Scan(&salaryBalance, &walletTotal, &pendingTotal, &totalReceived, &totalAllocated, &totalPaidOut); err != nil {
		s.logRequestError(r, err, "dashboard summary failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the dashboard.", nil)
		return
	}

	var nextSalaryDate *string
	var salaryDay *int
	if err := s.db.QueryRow(ctx, `SELECT salary_day FROM salary_accounts WHERE user_id = $1`, user.ID).Scan(&salaryDay); err == nil && salaryDay != nil {
		date := nextSalaryLabel(*salaryDay, time.Now())
		nextSalaryDate = &date
	}

	filter := transactionFilter{Limit: 8}
	recentTransactions, _, err := s.loadTransactions(ctx, user.ID, filter)
	if err != nil {
		s.logRequestError(r, err, "recent transactions failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the dashboard.", nil)
		return
	}
	transactions := make([]transactionResponse, 0, len(recentTransactions))
	for _, row := range recentTransactions {
		transactions = append(transactions, row.response())
	}

	runIDs := []string{}
	rows, err := s.db.Query(ctx, `SELECT id::text FROM split_runs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 5`, user.ID)
	if err == nil {
		for rows.Next() {
			var id string
			if rows.Scan(&id) == nil {
				runIDs = append(runIDs, id)
			}
		}
		rows.Close()
	}
	runs := make([]*runResponse, 0, len(runIDs))
	for _, id := range runIDs {
		run, err := s.loadRun(ctx, id)
		if err == nil {
			runs = append(runs, run)
		}
	}

	cashFlow, err := s.cashFlowSeries(ctx, user.ID)
	if err != nil {
		s.logRequestError(r, err, "cash flow series failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the dashboard.", nil)
		return
	}

	JSON(w, r, http.StatusOK, map[string]any{"dashboard": map[string]any{
		"salary_balance":      salaryBalance,
		"wallet_total":        walletTotal,
		"pending_total":       pendingTotal,
		"total_received":      totalReceived,
		"total_allocated":     totalAllocated,
		"total_paid_out":      totalPaidOut,
		"unallocated":         salaryBalance,
		"next_salary_date":    nextSalaryDate,
		"recent_runs":         runs,
		"recent_transactions": transactions,
		"cash_flow":           cashFlow,
	}})
}

// cashFlowSeries buckets the user's money in and out by day over the last 14
// days. Inflow is salary received plus reversed payouts; outflow is successful
// payouts.
func (s *Server) cashFlowSeries(ctx context.Context, userID string) ([]cashFlowDay, error) {
	daily := map[string][2]int64{}
	add := func(day time.Time, in, out int64) {
		key := day.Format("2006-01-02")
		value := daily[key]
		value[0] += in
		value[1] += out
		daily[key] = value
	}

	rows, err := s.db.Query(ctx, `
		SELECT paid_at, amount FROM salary_payments
		WHERE user_id = $1 AND paid_at >= now() - interval '30 days'`, userID)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var day time.Time
		var amount int64
		if rows.Scan(&day, &amount) == nil {
			add(day, amount, 0)
		}
	}
	rows.Close()

	rows, err = s.db.Query(ctx, `
		SELECT completed_at, amount, status FROM transfers
		WHERE user_id = $1 AND completed_at IS NOT NULL AND completed_at >= now() - interval '30 days'
		  AND status IN ('successful', 'reversed')`, userID)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var day time.Time
		var amount int64
		var status string
		if rows.Scan(&day, &amount, &status) == nil {
			if status == "successful" {
				add(day, 0, amount)
			} else {
				add(day, amount, 0)
			}
		}
	}
	rows.Close()

	today := time.Now()
	start := today.AddDate(0, 0, -13)
	series := make([]cashFlowDay, 0, 14)
	for i := 0; i < 14; i++ {
		day := start.AddDate(0, 0, i)
		value := daily[day.Format("2006-01-02")]
		series = append(series, cashFlowDay{Date: day.Format("2006-01-02"), In: value[0], Out: value[1]})
	}
	return series, nil
}

func (s *Server) listTransactions(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	filter, err := parseTransactionFilter(r)
	if err != nil {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", err.Error(), nil)
		return
	}
	rows, total, err := s.loadTransactions(r.Context(), user.ID, filter)
	if err != nil {
		s.logRequestError(r, err, "list transactions failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load transactions.", nil)
		return
	}
	items := make([]transactionResponse, 0, len(rows))
	for _, row := range rows {
		items = append(items, row.response())
	}
	JSON(w, r, http.StatusOK, map[string]any{
		"transactions": items,
		"total":        total,
		"limit":        filter.Limit,
		"offset":       filter.Offset,
	})
}

type transactionEntryResponse struct {
	Amount      int64  `json:"amount"`
	AccountName string `json:"account_name"`
	AccountType string `json:"account_type"`
}

func (s *Server) getTransaction(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	id := chi.URLParam(r, "id")
	if !isUUID(id) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid transaction id.", nil)
		return
	}

	var owned bool
	if err := s.db.QueryRow(r.Context(), `
		SELECT EXISTS(
			SELECT 1 FROM ledger_entries e
			JOIN ledger_accounts a ON a.id = e.account_id
			WHERE e.transaction_id = $1 AND a.user_id = $2
		)`, id, user.ID).Scan(&owned); err != nil {
		s.logRequestError(r, err, "transaction ownership failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the transaction.", nil)
		return
	}
	if !owned {
		Error(w, r, http.StatusNotFound, "not_found", "Transaction not found.", nil)
		return
	}

	rows, total, err := s.loadTransactions(r.Context(), user.ID, transactionFilter{Limit: 200})
	if err != nil {
		s.logRequestError(r, err, "transaction load failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the transaction.", nil)
		return
	}
	_ = total
	var found *transactionResponse
	for i := range rows {
		if rows[i].ID == id {
			resp := rows[i].response()
			found = &resp
			break
		}
	}
	if found == nil {
		Error(w, r, http.StatusNotFound, "not_found", "Transaction not found.", nil)
		return
	}

	entryRows, err := s.db.Query(r.Context(), `
		SELECT e.amount, a.name, a.type
		FROM ledger_entries e
		JOIN ledger_accounts a ON a.id = e.account_id
		WHERE e.transaction_id = $1
		ORDER BY e.id`, id)
	if err != nil {
		s.logRequestError(r, err, "transaction entries failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the transaction.", nil)
		return
	}
	defer entryRows.Close()

	entries := []transactionEntryResponse{}
	for entryRows.Next() {
		var entry transactionEntryResponse
		if err := entryRows.Scan(&entry.Amount, &entry.AccountName, &entry.AccountType); err != nil {
			s.logRequestError(r, err, "transaction entry scan failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the transaction.", nil)
			return
		}
		entries = append(entries, entry)
	}

	JSON(w, r, http.StatusOK, map[string]any{
		"transaction": found,
		"entries":     entries,
	})
}

func (s *Server) transactionReceipt(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	id := chi.URLParam(r, "id")
	if !isUUID(id) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid transaction id.", nil)
		return
	}
	ctx := r.Context()

	var row transactionRow
	err := s.db.QueryRow(ctx, `
		SELECT lt.id::text, lt.reference, lt.type, COALESCE(lt.description, ''), lt.created_at,
		       COALESCE(SUM(e.amount) FILTER (WHERE a.type = 'user_salary'), 0),
		       COALESCE(SUM(e.amount) FILTER (WHERE a.type = 'wallet'), 0),
		       COALESCE(SUM(e.amount) FILTER (WHERE a.type = 'pending_payout'), 0),
		       sp.sender_name,
		       COALESCE(i.destination_name, ''),
		       COALESCE(i.destination_type, ''),
		       COALESCE(t.status, ''),
		       COALESCE(t.reference, ''),
		       COALESCE(t.account_name, '')
		FROM ledger_transactions lt
		JOIN ledger_entries e ON e.transaction_id = lt.id
		JOIN ledger_accounts a ON a.id = e.account_id
		LEFT JOIN salary_payments sp ON sp.id = lt.salary_payment_id
		LEFT JOIN split_run_items i ON i.id = lt.split_run_item_id
		LEFT JOIN transfers t ON t.id = lt.transfer_id
		WHERE lt.id = $1 AND a.user_id = $2
		GROUP BY lt.id, sp.sender_name, i.destination_name, i.destination_type,
		         t.status, t.reference, t.account_name`,
		id, user.ID).Scan(&row.ID, &row.Reference, &row.Type, &row.Description, &row.CreatedAt,
		&row.Salary, &row.Wallet, &row.Pending, &row.SenderName, &row.DestinationName,
		&row.DestinationType, &row.TransferStatus, &row.TransferReference, &row.AccountName)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Transaction not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "receipt load failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not build the receipt.", nil)
		return
	}

	entryRows, err := s.db.Query(ctx, `
		SELECT e.amount, a.name, a.type
		FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id
		WHERE e.transaction_id = $1 ORDER BY e.id`, id)
	if err != nil {
		s.logRequestError(r, err, "receipt entries failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not build the receipt.", nil)
		return
	}
	defer entryRows.Close()
	entries := []transactionEntryResponse{}
	for entryRows.Next() {
		var entry transactionEntryResponse
		if entryRows.Scan(&entry.Amount, &entry.AccountName, &entry.AccountType) == nil {
			entries = append(entries, entry)
		}
	}

	resp := row.response()
	writeReceiptPDF(w, user.FirstName+" "+user.LastName, resp, entries)
}

func (s *Server) statements(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	format := strings.ToLower(r.URL.Query().Get("format"))
	if format == "" {
		format = "csv"
	}
	filter := transactionFilter{Limit: 500}
	if from := r.URL.Query().Get("from"); from != "" {
		filter.From = from
	}
	if to := r.URL.Query().Get("to"); to != "" {
		filter.To = to
	}
	rows, _, err := s.loadTransactions(r.Context(), user.ID, filter)
	if err != nil {
		s.logRequestError(r, err, "statement load failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not build the statement.", nil)
		return
	}
	items := make([]transactionResponse, 0, len(rows))
	for _, row := range rows {
		items = append(items, row.response())
	}

	switch format {
	case "csv":
		writeStatementCSV(w, user.FirstName+" "+user.LastName, items)
	case "pdf":
		writeStatementPDF(w, user.FirstName+" "+user.LastName, filter.From, filter.To, items)
	default:
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "format must be csv or pdf.", nil)
	}
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

func writeStatementCSV(w http.ResponseWriter, name string, items []transactionResponse) {
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="paysplit-statement.csv"`)
	cw := csv.NewWriter(w)
	_ = cw.Write([]string{"Reference", "Date", "Type", "Direction", "Amount (NGN)", "Description"})
	for _, item := range items {
		_ = cw.Write([]string{
			item.Reference,
			item.CreatedAt.Format(time.RFC3339),
			item.Type,
			item.Direction,
			money.String(item.Amount),
			item.Label,
		})
	}
	var inflow, outflow int64
	for _, item := range items {
		if item.Direction == "in" {
			inflow += item.Amount
		} else if item.Direction == "out" {
			outflow += item.Amount
		}
	}
	_ = cw.Write([]string{})
	_ = cw.Write([]string{"", "", "", "", "Total in", money.String(inflow)})
	_ = cw.Write([]string{"", "", "", "", "Total out", money.String(outflow)})
	cw.Flush()
}

func writeStatementPDF(w http.ResponseWriter, name, from, to string, items []transactionResponse) {
	pdf := gofpdf.New("P", "mm", "A4", "")
	pdf.AddPage()
	pdf.SetFont("Helvetica", "B", 16)
	pdf.Cell(0, 10, "PaySplit statement")
	pdf.Ln(7)
	pdf.SetFont("Helvetica", "", 10)
	pdf.Cell(0, 6, fmt.Sprintf("Account: %s", name))
	pdf.Ln(6)
	if from != "" || to != "" {
		period := "All time"
		if from != "" && to != "" {
			period = from + " to " + to
		} else if from != "" {
			period = "From " + from
		} else if to != "" {
			period = "Up to " + to
		}
		pdf.Cell(0, 6, "Period: "+period)
		pdf.Ln(6)
	}
	pdf.Ln(4)
	pdf.SetFont("Helvetica", "B", 9)
	pdf.Cell(60, 7, "Reference")
	pdf.Cell(40, 7, "Date")
	pdf.Cell(40, 7, "Direction")
	pdf.Cell(40, 7, "Amount (NGN)")
	pdf.Cell(30, 7, "Description")
	pdf.Ln(7)
	pdf.SetFont("Helvetica", "", 9)
	for _, item := range items {
		pdf.Cell(60, 6, truncate(item.Reference, 26))
		pdf.Cell(40, 6, item.CreatedAt.Format("2006-01-02"))
		pdf.Cell(40, 6, item.Direction)
		pdf.Cell(40, 6, money.String(item.Amount))
		pdf.Cell(30, 6, truncate(item.Label, 20))
		pdf.Ln(6)
	}

	var inflow, outflow int64
	for _, item := range items {
		if item.Direction == "in" {
			inflow += item.Amount
		} else if item.Direction == "out" {
			outflow += item.Amount
		}
	}
	pdf.Ln(6)
	pdf.SetFont("Helvetica", "B", 10)
	pdf.Cell(40, 7, "Total in:")
	pdf.Cell(40, 7, money.String(inflow))
	pdf.Ln(7)
	pdf.Cell(40, 7, "Total out:")
	pdf.Cell(40, 7, money.String(outflow))
	pdf.Ln(7)
	pdf.Cell(40, 7, "Net:")
	pdf.Cell(40, 7, money.String(inflow-outflow))

	w.Header().Set("Content-Type", "application/pdf")
	w.Header().Set("Content-Disposition", `attachment; filename="paysplit-statement.pdf"`)
	_ = pdf.Output(w)
}

func writeReceiptPDF(w http.ResponseWriter, name string, item transactionResponse, entries []transactionEntryResponse) {
	pdf := gofpdf.New("P", "mm", "A5", "")
	pdf.AddPage()
	pdf.SetFont("Helvetica", "B", 15)
	pdf.Cell(0, 10, "PaySplit receipt")
	pdf.Ln(8)
	pdf.SetFont("Helvetica", "", 10)
	rows := [][2]string{
		{"Reference", item.Reference},
		{"Date", item.CreatedAt.Format("2006-01-02 15:04 MST")},
		{"Description", item.Label},
		{"Direction", item.Direction},
		{"Amount (NGN)", money.String(item.Amount)},
	}
	if item.DestinationName != "" {
		rows = append(rows, [2]string{"Destination", item.DestinationName})
	}
	if item.SenderName != "" {
		rows = append(rows, [2]string{"Sender", item.SenderName})
	}
	if item.AccountName != "" {
		rows = append(rows, [2]string{"Account", item.AccountName})
	}
	for _, kv := range rows {
		pdf.SetFont("Helvetica", "B", 10)
		pdf.Cell(40, 6, kv[0])
		pdf.SetFont("Helvetica", "", 10)
		pdf.Cell(0, 6, kv[1])
		pdf.Ln(6)
	}
	pdf.Ln(4)
	pdf.SetFont("Helvetica", "B", 10)
	pdf.Cell(0, 6, "Ledger entries")
	pdf.Ln(6)
	pdf.SetFont("Helvetica", "", 9)
	for _, entry := range entries {
		pdf.Cell(70, 6, truncate(entry.AccountName, 34))
		pdf.Cell(40, 6, entry.AccountType)
		pdf.Cell(40, 6, money.String(entry.Amount))
		pdf.Ln(6)
	}
	pdf.Ln(4)
	pdf.SetFont("Helvetica", "I", 9)
	pdf.Cell(0, 6, "Amounts are in Nigerian naira (NGN). Debits are positive; credits are negative.")

	w.Header().Set("Content-Type", "application/pdf")
	w.Header().Set("Content-Disposition", `attachment; filename="paysplit-receipt.pdf"`)
	_ = pdf.Output(w)
}

func truncate(value string, max int) string {
	if len(value) <= max {
		return value
	}
	return value[:max-1] + "…"
}

// nextSalaryLabel returns a human date for the next salary day.
func nextSalaryLabel(day int, now time.Time) string {
	year, month, _ := now.Date()
	lastOfMonth := time.Date(year, month+1, 0, 0, 0, 0, 0, time.UTC).Day()
	date := time.Date(year, month, day, 0, 0, 0, 0, time.UTC)
	if day > lastOfMonth {
		date = time.Date(year, month, lastOfMonth, 0, 0, 0, 0, time.UTC)
	}
	if date.Before(now) {
		next := time.Date(year, month+1, 1, 0, 0, 0, 0, time.UTC)
		last := time.Date(next.Year(), next.Month()+1, 0, 0, 0, 0, 0, time.UTC).Day()
		d := day
		if d > last {
			d = last
		}
		date = time.Date(next.Year(), next.Month(), d, 0, 0, 0, 0, time.UTC)
	}
	return date.Format("Jan 2, 2006")
}
