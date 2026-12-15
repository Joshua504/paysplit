package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
)

type rulePayload struct {
	Name            string  `json:"name"`
	DestinationType string  `json:"destination_type"`
	WalletID        *string `json:"wallet_id"`
	BeneficiaryID   *string `json:"beneficiary_id"`
	Method          string  `json:"method"`
	Value           int64   `json:"value"`
	Priority        int     `json:"priority"`
}

type ruleUpdatePayload struct {
	Name     *string `json:"name"`
	Method   *string `json:"method"`
	Value    *int64  `json:"value"`
	Priority *int    `json:"priority"`
}

type ruleResponse struct {
	ID              string     `json:"id"`
	Name            string     `json:"name"`
	DestinationType string     `json:"destination_type"`
	WalletID        *string    `json:"wallet_id"`
	BeneficiaryID   *string    `json:"beneficiary_id"`
	DestinationName string     `json:"destination_name"`
	Method          string     `json:"method"`
	Value           int64      `json:"value"`
	Priority        int        `json:"priority"`
	Status          string     `json:"status"`
	ActivatedAt     *time.Time `json:"activated_at"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

func (s *Server) listRules(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	rows, err := s.db.Query(r.Context(), `
		SELECT r.id::text, r.name, r.destination_type, r.wallet_id::text, r.beneficiary_id::text,
		       COALESCE(w.name, b.name, '') AS destination_name,
		       r.method, r.value, r.priority, r.status, r.activated_at, r.created_at, r.updated_at
		FROM split_rules r
		LEFT JOIN wallets w ON w.id = r.wallet_id
		LEFT JOIN beneficiaries b ON b.id = r.beneficiary_id
		WHERE r.user_id = $1 AND r.deleted_at IS NULL
		ORDER BY r.priority, r.created_at, r.id`, user.ID)
	if err != nil {
		s.logRequestError(r, err, "list rules failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your rules.", nil)
		return
	}
	defer rows.Close()

	rules := []ruleResponse{}
	for rows.Next() {
		var rule ruleResponse
		if err := rows.Scan(&rule.ID, &rule.Name, &rule.DestinationType, &rule.WalletID, &rule.BeneficiaryID,
			&rule.DestinationName, &rule.Method, &rule.Value, &rule.Priority, &rule.Status,
			&rule.ActivatedAt, &rule.CreatedAt, &rule.UpdatedAt); err != nil {
			s.logRequestError(r, err, "scan rule failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your rules.", nil)
			return
		}
		rules = append(rules, rule)
	}
	if err := rows.Err(); err != nil {
		s.logRequestError(r, err, "rule rows failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load your rules.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"rules": rules})
}

func (s *Server) createRule(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	var req rulePayload
	if !decodeJSON(w, r, &req) {
		return
	}

	rule, destinationName, errMsg, fields := s.validateRuleInput(r.Context(), user.ID, &req)
	if errMsg != "" {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", errMsg, fields)
		return
	}

	var id string
	err := s.db.QueryRow(r.Context(), `
		INSERT INTO split_rules (user_id, name, destination_type, wallet_id, beneficiary_id, method, value, priority, status)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'draft')
		RETURNING id::text`,
		user.ID, rule.Name, rule.DestinationType, rule.WalletID, rule.BeneficiaryID,
		rule.Method, rule.Value, rule.Priority).Scan(&id)
	if err != nil {
		if isUniqueViolation(err) {
			Error(w, r, http.StatusConflict, "rule_exists", "You already have a rule for this destination.", nil)
			return
		}
		s.logRequestError(r, err, "insert rule failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not create the rule.", nil)
		return
	}
	JSON(w, r, http.StatusCreated, map[string]any{"rule": ruleResponse{
		ID: id, Name: rule.Name, DestinationType: rule.DestinationType, WalletID: rule.WalletID,
		BeneficiaryID: rule.BeneficiaryID, DestinationName: destinationName, Method: rule.Method,
		Value: rule.Value, Priority: rule.Priority, Status: "draft",
		CreatedAt: time.Now().UTC(), UpdatedAt: time.Now().UTC(),
	}})
}

func (s *Server) getRule(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	id := chi.URLParam(r, "id")
	if !isUUID(id) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid rule id.", nil)
		return
	}
	rule, err := s.ruleByID(r.Context(), id, user.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Rule not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "get rule failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not load the rule.", nil)
		return
	}
	JSON(w, r, http.StatusOK, map[string]any{"rule": rule})
}

func (s *Server) updateRule(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	id := chi.URLParam(r, "id")
	if !isUUID(id) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid rule id.", nil)
		return
	}
	var req ruleUpdatePayload
	if !decodeJSON(w, r, &req) {
		return
	}
	if req.Name != nil && (strings.TrimSpace(*req.Name) == "" || len([]rune(*req.Name)) > 80) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Enter a valid rule name.", map[string]string{"name": "Enter a valid rule name."})
		return
	}
	if req.Method != nil && *req.Method != "fixed" && *req.Method != "percentage" {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Choose a valid method.", map[string]string{"method": "Choose a valid method."})
		return
	}
	if req.Priority != nil && (*req.Priority < 1 || *req.Priority > 10) {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Priority must be 1 to 10.", map[string]string{"priority": "Priority must be 1 to 10."})
		return
	}
	if req.Value != nil && *req.Value <= 0 {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", "Value must be greater than zero.", map[string]string{"value": "Value must be greater than zero."})
		return
	}

	rule, err := s.ruleByID(r.Context(), id, user.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Rule not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "get rule for update failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update the rule.", nil)
		return
	}
	method := rule.Method
	value := rule.Value
	priority := rule.Priority
	if req.Method != nil {
		method = *req.Method
	}
	if req.Value != nil {
		value = *req.Value
	}
	if req.Priority != nil {
		priority = *req.Priority
	}
	if err := validateRuleValue(method, value); err != nil {
		Error(w, r, http.StatusUnprocessableEntity, "validation_error", err.Error(), map[string]string{"value": err.Error()})
		return
	}

	var updated string
	err = s.db.QueryRow(r.Context(), `
		UPDATE split_rules
		SET name = COALESCE($3, name), method = $4, value = $5, priority = $6
		WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
		RETURNING id::text`, id, user.ID, req.Name, method, value, priority).Scan(&updated)
	if err != nil {
		s.logRequestError(r, err, "update rule failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update the rule.", nil)
		return
	}
	rule, _ = s.ruleByID(r.Context(), id, user.ID)
	s.writeAudit(r.Context(), r, "user", user.ID, "rule_update", "split_rule", id, nil)
	JSON(w, r, http.StatusOK, map[string]any{"rule": rule})
}

func (s *Server) activateRule(w http.ResponseWriter, r *http.Request) {
	s.setRuleStatus(w, r, "active")
}

func (s *Server) pauseRule(w http.ResponseWriter, r *http.Request) {
	s.setRuleStatus(w, r, "paused")
}

func (s *Server) setRuleStatus(w http.ResponseWriter, r *http.Request, status string) {
	user := userFrom(r.Context())
	id := chi.URLParam(r, "id")
	if !isUUID(id) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid rule id.", nil)
		return
	}

	rule, err := s.ruleByID(r.Context(), id, user.ID)
	if errors.Is(err, pgx.ErrNoRows) {
		Error(w, r, http.StatusNotFound, "not_found", "Rule not found.", nil)
		return
	}
	if err != nil {
		s.logRequestError(r, err, "get rule for status failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update the rule.", nil)
		return
	}
	if status == "active" {
		exists, existsErr := s.destinationExists(r.Context(), rule.DestinationType, rule.WalletID, rule.BeneficiaryID, user.ID)
		if existsErr != nil {
			s.logRequestError(r, existsErr, "destination check failed")
			Error(w, r, http.StatusInternalServerError, "internal_error", "Could not activate the rule.", nil)
			return
		}
		if !exists {
			Error(w, r, http.StatusConflict, "destination_missing", "Re-create the destination before activating this rule.", nil)
			return
		}
	}

	var updated string
	if status == "active" {
		err = s.db.QueryRow(r.Context(), `
			UPDATE split_rules
			SET status = 'active', activated_at = COALESCE(activated_at, now())
			WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
			RETURNING id::text`, id, user.ID).Scan(&updated)
	} else {
		err = s.db.QueryRow(r.Context(), `
			UPDATE split_rules
			SET status = 'paused'
			WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
			RETURNING id::text`, id, user.ID).Scan(&updated)
	}
	if err != nil {
		s.logRequestError(r, err, "set rule status failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not update the rule.", nil)
		return
	}
	rule, _ = s.ruleByID(r.Context(), id, user.ID)
	s.writeAudit(r.Context(), r, "user", user.ID, "rule_"+status, "split_rule", id, nil)
	JSON(w, r, http.StatusOK, map[string]any{"rule": rule})
}

func (s *Server) deleteRule(w http.ResponseWriter, r *http.Request) {
	user := userFrom(r.Context())
	id := chi.URLParam(r, "id")
	if !isUUID(id) {
		Error(w, r, http.StatusBadRequest, "invalid_id", "Invalid rule id.", nil)
		return
	}
	tag, err := s.db.Exec(r.Context(),
		`UPDATE split_rules SET deleted_at = now() WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`, id, user.ID)
	if err != nil {
		s.logRequestError(r, err, "delete rule failed")
		Error(w, r, http.StatusInternalServerError, "internal_error", "Could not delete the rule.", nil)
		return
	}
	if tag.RowsAffected() == 0 {
		Error(w, r, http.StatusNotFound, "not_found", "Rule not found.", nil)
		return
	}
	s.writeAudit(r.Context(), r, "user", user.ID, "rule_delete", "split_rule", id, nil)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) validateRuleInput(ctx context.Context, userID string, req *rulePayload) (*rulePayload, string, string, map[string]string) {
	rule := *req
	rule.Name = strings.TrimSpace(rule.Name)
	rule.DestinationType = strings.ToLower(strings.TrimSpace(rule.DestinationType))
	rule.Method = strings.ToLower(strings.TrimSpace(rule.Method))

	if rule.Name == "" || len([]rune(rule.Name)) > 80 {
		return nil, "", "Enter a rule name.", map[string]string{"name": "Enter a rule name."}
	}
	if rule.DestinationType != "wallet" && rule.DestinationType != "beneficiary" {
		return nil, "", "Choose a destination type.", map[string]string{"destination_type": "Choose a destination type."}
	}
	hasWallet := rule.WalletID != nil
	hasBeneficiary := rule.BeneficiaryID != nil
	if (rule.DestinationType == "wallet" && !hasWallet) || (rule.DestinationType == "beneficiary" && !hasBeneficiary) || (hasWallet && hasBeneficiary) {
		return nil, "", "Choose exactly one destination.", nil
	}
	if rule.Priority < 1 || rule.Priority > 10 {
		return nil, "", "Priority must be 1 to 10.", map[string]string{"priority": "Priority must be 1 to 10."}
	}
	if err := validateRuleValue(rule.Method, rule.Value); err != nil {
		return nil, "", err.Error(), map[string]string{"value": err.Error()}
	}

	var destinationName string
	var destErr error
	if rule.DestinationType == "wallet" {
		destErr = s.db.QueryRow(ctx, `
			SELECT name FROM wallets WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`, *rule.WalletID, userID).Scan(&destinationName)
	} else {
		destErr = s.db.QueryRow(ctx, `
			SELECT name FROM beneficiaries WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`, *rule.BeneficiaryID, userID).Scan(&destinationName)
	}
	if errors.Is(destErr, pgx.ErrNoRows) {
		return nil, "", "The destination does not exist.", nil
	}
	if destErr != nil {
		return nil, "", "Could not verify the destination.", nil
	}
	return &rule, destinationName, "", nil
}

func validateRuleValue(method string, value int64) error {
	switch method {
	case "fixed":
		if value <= 0 {
			return errors.New("Enter an amount greater than zero.")
		}
	case "percentage":
		if value < 1 || value > 10000 {
			return errors.New("Percentage must be 1 to 10000 basis points.")
		}
	default:
		return errors.New("Choose a valid method.")
	}
	return nil
}

func (s *Server) ruleByID(ctx context.Context, id, userID string) (*ruleResponse, error) {
	var rule ruleResponse
	err := s.db.QueryRow(ctx, `
		SELECT r.id::text, r.name, r.destination_type, r.wallet_id::text, r.beneficiary_id::text,
		       COALESCE(w.name, b.name, '') AS destination_name,
		       r.method, r.value, r.priority, r.status, r.activated_at, r.created_at, r.updated_at
		FROM split_rules r
		LEFT JOIN wallets w ON w.id = r.wallet_id
		LEFT JOIN beneficiaries b ON b.id = r.beneficiary_id
		WHERE r.id = $1 AND r.user_id = $2 AND r.deleted_at IS NULL`, id, userID).
		Scan(&rule.ID, &rule.Name, &rule.DestinationType, &rule.WalletID, &rule.BeneficiaryID,
			&rule.DestinationName, &rule.Method, &rule.Value, &rule.Priority, &rule.Status,
			&rule.ActivatedAt, &rule.CreatedAt, &rule.UpdatedAt)
	return &rule, err
}

func (s *Server) destinationExists(ctx context.Context, destinationType string, walletID, beneficiaryID *string, userID string) (bool, error) {
	var count int
	if destinationType == "wallet" && walletID != nil {
		err := s.db.QueryRow(ctx, `SELECT COUNT(*) FROM wallets WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`, *walletID, userID).Scan(&count)
		return count > 0, err
	}
	if destinationType == "beneficiary" && beneficiaryID != nil {
		err := s.db.QueryRow(ctx, `SELECT COUNT(*) FROM beneficiaries WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`, *beneficiaryID, userID).Scan(&count)
		return count > 0, err
	}
	return false, nil
}
