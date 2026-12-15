SHELL := /bin/bash
.DEFAULT_GOAL := help
ARGS ?=

API_DIR := api
WEB_DIR := web

.PHONY: help
help: ## Show available commands
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

.PHONY: setup
setup: ## Install web dependencies and download Go modules
	cd $(WEB_DIR) && npm install
	cd $(API_DIR) && go mod download

.PHONY: api
api: ## Run the API on :8080
	cd $(API_DIR) && go run ./cmd/server

.PHONY: web
web: ## Run the web app on :5173
	cd $(WEB_DIR) && npm run dev

.PHONY: migrate
migrate: ## Apply pending database migrations
	cd $(API_DIR) && go run ./cmd/migrate up

.PHONY: migrate-status
migrate-status: ## Show applied and pending migrations
	cd $(API_DIR) && go run ./cmd/migrate status

.PHONY: providercheck
providercheck: ## Verify provider credentials and sandbox reachability (ARGS="...")
	cd $(API_DIR) && go run ./cmd/providercheck $(ARGS)

.PHONY: seed-admin
seed-admin: ## Create or update an admin user (ARGS="-email ... -name ... -password ...")
	cd $(API_DIR) && go run ./cmd/admin $(ARGS)

.PHONY: test
test: ## Run all tests
	cd $(API_DIR) && go test ./...
	cd $(WEB_DIR) && npm test -- --run

.PHONY: build
build: ## Build API binary and web bundle
	cd $(API_DIR) && go build -o bin/server ./cmd/server
	cd $(WEB_DIR) && npm run build

.PHONY: lint
lint: ## Vet Go code and lint the web app
	cd $(API_DIR) && go vet ./...
	cd $(WEB_DIR) && npm run lint
