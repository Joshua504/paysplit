package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"strings"
	"time"

	"paysplit/api/internal/auth"
	"paysplit/api/internal/config"
	"paysplit/api/internal/db"
)

func main() {
	email := flag.String("email", os.Getenv("ADMIN_EMAIL"), "Admin email address")
	name := flag.String("name", envOr("ADMIN_NAME", "PaySplit Admin"), "Admin display name")
	password := flag.String("password", os.Getenv("ADMIN_PASSWORD"), "Admin password")
	flag.Parse()

	normalizedEmail := auth.NormalizeEmail(*email)
	trimmedName := strings.TrimSpace(*name)
	if normalizedEmail == "" || !strings.Contains(normalizedEmail, "@") {
		fail("provide a valid -email or ADMIN_EMAIL")
	}
	if trimmedName == "" {
		fail("provide a non-empty -name or ADMIN_NAME")
	}
	if err := auth.ValidatePassword(*password); err != nil {
		fail("password does not meet policy: " + err.Error())
	}

	hash, err := auth.HashPassword(*password)
	if err != nil {
		fail(err.Error())
	}

	cfg, err := config.Load()
	if err != nil {
		fail(err.Error())
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		fail(err.Error())
	}
	defer pool.Close()

	var id string
	err = pool.QueryRow(ctx, `
		INSERT INTO admin_users (name, email, password_hash, status)
		VALUES ($1, $2, $3, 'active')
		ON CONFLICT (lower(email)) DO UPDATE SET
			name = EXCLUDED.name,
			password_hash = EXCLUDED.password_hash,
			status = 'active'
		RETURNING id::text`,
		trimmedName, normalizedEmail, hash).Scan(&id)
	if err != nil {
		fail(err.Error())
	}
	fmt.Printf("admin ready: %s (%s)\n", normalizedEmail, id)
}

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func fail(msg string) {
	fmt.Fprintln(os.Stderr, "admin:", msg)
	os.Exit(1)
}
