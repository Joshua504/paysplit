package httpapi

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5/pgxpool"

	"paysplit/api/internal/config"
	"paysplit/api/internal/monnify"
	"paysplit/api/internal/version"
)

type Server struct {
	cfg            *config.Config
	log            *slog.Logger
	db             *pgxpool.Pool
	monnify        *monnify.Client
	allowedOrigins []string
}

func New(cfg *config.Config, log *slog.Logger, db *pgxpool.Pool) http.Handler {
	s := &Server{
		cfg:            cfg,
		log:            log,
		db:             db,
		allowedOrigins: []string{cfg.WebOrigin, cfg.AppURL, "http://localhost:5173"},
	}
	if cfg.MonnifyConfigured() {
		s.monnify = monnify.New(cfg.MonnifyBaseURL, cfg.MonnifyAPIKey, cfg.MonnifySecretKey, cfg.MonnifyContractCode)
	}

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(securityHeaders)
	r.Use(s.requestLogger)
	r.Use(s.recoverer)
	r.Use(middleware.Timeout(30 * time.Second))
	r.Use(bodyLimit)

	r.Get("/healthz", s.health)
	r.Get("/", s.root)

	r.Route("/api", func(r chi.Router) {
		r.Use(s.cors)
		r.Use(s.originCheck)

		r.Route("/v1", func(r chi.Router) {
			r.Get("/meta", s.meta)
			r.Post("/webhooks/monnify", s.receiveMonnifyWebhook)
		})
	})

	r.NotFound(func(w http.ResponseWriter, r *http.Request) {
		Error(w, r, http.StatusNotFound, "not_found", "Route not found.", nil)
	})
	r.MethodNotAllowed(func(w http.ResponseWriter, r *http.Request) {
		Error(w, r, http.StatusMethodNotAllowed, "method_not_allowed", "Method not allowed.", nil)
	})
	return r
}

func (s *Server) root(w http.ResponseWriter, r *http.Request) {
	JSON(w, r, http.StatusOK, map[string]any{
		"name":    "PaySplit API",
		"version": version.Version,
		"docs":    "/api/v1/meta",
	})
}

func (s *Server) meta(w http.ResponseWriter, r *http.Request) {
	JSON(w, r, http.StatusOK, map[string]any{
		"name":        "PaySplit API",
		"version":     version.Version,
		"commit":      version.Commit,
		"environment": s.cfg.Env,
		"time":        time.Now().UTC(),
	})
}

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()

	checks := map[string]string{"database": "ok"}
	status := "ok"
	code := http.StatusOK
	if s.db == nil {
		checks["database"] = "not configured"
		status = "degraded"
		code = http.StatusServiceUnavailable
	} else if err := s.db.Ping(ctx); err != nil {
		s.logRequestError(r, err, "health check database ping failed")
		checks["database"] = "unavailable"
		status = "degraded"
		code = http.StatusServiceUnavailable
	}

	JSON(w, r, code, map[string]any{
		"status":  status,
		"version": version.Version,
		"commit":  version.Commit,
		"time":    time.Now().UTC(),
		"checks":  checks,
	})
}
