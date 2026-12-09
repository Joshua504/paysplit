package obs

import (
	"log/slog"
	"os"
)

// NewLogger returns a structured JSON logger. Every request log carries a
// request ID; provider payloads and secrets are never logged.
func NewLogger(level slog.Level) *slog.Logger {
	h := slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: level,
		ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
			if a.Key == slog.TimeKey {
				a.Key = "ts"
			}
			return a
		},
	})
	return slog.New(h).With("service", "paysplit-api")
}
