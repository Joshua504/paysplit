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
	"paysplit/api/internal/dojah"
	"paysplit/api/internal/mail"
	"paysplit/api/internal/monnify"
	"paysplit/api/internal/ratelimit"
	"paysplit/api/internal/version"
)

type Server struct {
	cfg            *config.Config
	log            *slog.Logger
	db             *pgxpool.Pool
	monnify        *monnify.Client
	dojah          *dojah.Client
	mailer         *mail.Mailer
	limiter        *ratelimit.Limiter
	allowedOrigins []string
	router         http.Handler
}

func New(cfg *config.Config, log *slog.Logger, db *pgxpool.Pool) http.Handler {
	return NewServer(cfg, log, db)
}

// NewServer returns the HTTP server so main can start the webhook and transfer
// worker alongside it.
func NewServer(cfg *config.Config, log *slog.Logger, db *pgxpool.Pool) *Server {
	allowedOrigins := []string{cfg.WebOrigin, cfg.AppURL, "http://localhost:5173"}
	if !cfg.IsProduction() {
		allowedOrigins = append(allowedOrigins, "http://127.0.0.1:5173")
	}
	s := &Server{
		cfg:            cfg,
		log:            log,
		db:             db,
		mailer:         mail.New(cfg, log),
		limiter:        ratelimit.New(),
		allowedOrigins: allowedOrigins,
	}
	if cfg.MonnifyConfigured() {
		s.monnify = monnify.New(cfg.MonnifyBaseURL, cfg.MonnifyAPIKey, cfg.MonnifySecretKey, cfg.MonnifyContractCode)
	}
	if cfg.DojahConfigured() {
		s.dojah = dojah.New(cfg.DojahBaseURL, cfg.DojahAppID, cfg.DojahSecretKey, cfg.DojahPublicKey)
	}

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(securityHeaders)
	r.Use(s.requestLogger)
	r.Use(s.recoverer)
	r.Use(middleware.Timeout(60 * time.Second))
	r.Use(bodyLimit)

	r.Get("/healthz", s.health)
	r.Get("/", s.root)

	r.Route("/api", func(r chi.Router) {
		r.Use(s.cors)
		r.Use(s.originCheck)

		r.Route("/v1", func(r chi.Router) {
			r.Get("/meta", s.meta)
			r.Post("/webhooks/monnify", s.receiveMonnifyWebhook)

			r.Route("/admin", func(r chi.Router) {
				r.Post("/login", s.adminLogin)
				r.Post("/logout", s.adminLogout)
				r.Post("/forgot-password", s.adminForgotPassword)
				r.Post("/reset-password", s.adminResetPassword)
				r.Group(func(ra chi.Router) {
					ra.Use(s.requireAdmin)
					ra.Get("/me", s.adminMe)
					ra.Patch("/me", s.adminUpdateProfile)
					ra.Get("/stats", s.adminStats)
					ra.Get("/users", s.adminUsers)
					ra.Get("/users/{id}", s.adminUserDetail)
					ra.Get("/salaries", s.adminSalaries)
					ra.Get("/runs", s.adminRunsList)
					ra.Get("/runs/{id}", s.adminRunDetail)
					ra.Get("/payins", s.adminPayinsList)
					ra.Post("/payins", s.adminPayinCreate)
					ra.Get("/payins/{id}", s.adminPayinDetail)
					ra.Get("/audit", s.adminAudit)
				})
			})

			r.Route("/auth", func(r chi.Router) {
				r.Post("/register", s.register)
				r.Post("/verify-email", s.verifyEmail)
				r.Post("/resend", s.resendVerification)
				r.Post("/login", s.login)
				r.Post("/logout", s.logout)
				r.Post("/forgot-password", s.forgotPassword)
				r.Post("/reset-password", s.resetPassword)
			})

			r.Group(func(r chi.Router) {
				r.Use(s.requireAuth)
				r.Get("/me", s.me)
				r.Patch("/me", s.updateProfile)
				r.Post("/me/password", s.changePassword)
				r.Delete("/me", s.closeAccount)
				r.Get("/export", s.exportData)
				r.Get("/notifications", s.listNotifications)
				r.Post("/notifications/read-all", s.markAllNotificationsRead)
				r.Post("/notifications/{id}/read", s.markNotificationRead)
				r.Get("/preferences", s.getNotificationPreferences)
				r.Patch("/preferences", s.updateNotificationPreferences)
				r.Get("/income-profile", s.getIncomeProfile)
				r.Put("/income-profile", s.putIncomeProfile)
				r.Get("/kyc/status", s.kycStatus)
				r.Post("/kyc/identity", s.submitIdentity)
				r.Post("/kyc/liveness", s.submitLiveness)

				r.Get("/banks", s.listBanks)
				r.Get("/salary-account", s.getSalaryAccount)
				r.With(s.requireApprovedKYC).Post("/salary-account", s.provisionSalaryAccount)
				r.With(s.requireApprovedKYC).Patch("/salary-account/salary-day", s.updateSalaryDay)

				r.Route("/wallets", func(r chi.Router) {
					r.Get("/", s.listWallets)
					r.Post("/", s.createWallet)
					r.Route("/{id}", func(r chi.Router) {
						r.Get("/", s.getWallet)
						r.Patch("/", s.updateWallet)
						r.Delete("/", s.deleteWallet)
						r.Get("/activity", s.walletActivity)
						r.With(s.requireApprovedKYC).Post("/move", s.moveWalletToSalary)
					})
				})

				r.Route("/beneficiaries", func(r chi.Router) {
					r.Get("/", s.listBeneficiaries)
					r.Post("/", s.createBeneficiary)
					r.Post("/lookup", s.lookupBeneficiary)
					r.Route("/{id}", func(r chi.Router) {
						r.Get("/", s.getBeneficiary)
						r.Patch("/", s.updateBeneficiary)
						r.Delete("/", s.deleteBeneficiary)
					})
				})

				r.Route("/rules", func(r chi.Router) {
					r.Get("/", s.listRules)
					r.Post("/", s.createRule)
					r.Route("/{id}", func(r chi.Router) {
						r.Get("/", s.getRule)
						r.Patch("/", s.updateRule)
						r.Delete("/", s.deleteRule)
						r.Post("/activate", s.activateRule)
						r.Post("/pause", s.pauseRule)
					})
				})

				r.Get("/salary-payments", s.listSalaryPayments)
				r.Get("/dashboard", s.dashboardSummary)

				r.Route("/transactions", func(r chi.Router) {
					r.Get("/", s.listTransactions)
					r.Route("/{id}", func(r chi.Router) {
						r.Get("/", s.getTransaction)
						r.Get("/receipt", s.transactionReceipt)
					})
				})
				r.Get("/statements", s.statements)

				r.Route("/split-runs", func(r chi.Router) {
					r.Get("/", s.listSplitRuns)
					r.Get("/preview", s.previewSplitRun)
					r.With(s.requireApprovedKYC).Post("/", s.createSplitRun)
					r.Get("/{id}", s.getSplitRun)
				})

				r.Route("/transfers/{id}", func(r chi.Router) {
					r.With(s.requireApprovedKYC).Post("/authorize", s.authorizeTransfer)
					r.With(s.requireApprovedKYC).Post("/resend-otp", s.resendTransferOTP)
					r.With(s.requireApprovedKYC).Post("/retry", s.retryTransfer)
				})
			})
		})
	})

	r.NotFound(func(w http.ResponseWriter, r *http.Request) {
		Error(w, r, http.StatusNotFound, "not_found", "Route not found.", nil)
	})
	r.MethodNotAllowed(func(w http.ResponseWriter, r *http.Request) {
		Error(w, r, http.StatusMethodNotAllowed, "method_not_allowed", "Method not allowed.", nil)
	})
	s.router = r
	return s
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	s.router.ServeHTTP(w, r)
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
	ctx, cancel := context.WithTimeout(r.Context(), 6*time.Second)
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
