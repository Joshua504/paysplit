package main

import (
	"context"
	"fmt"
	"os"
	"time"

	"paysplit/api/internal/config"
	"paysplit/api/internal/db"
	"paysplit/api/migrations"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		fail(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		fail(err)
	}
	defer pool.Close()

	cmd := "up"
	if len(os.Args) > 1 {
		cmd = os.Args[1]
	}

	switch cmd {
	case "up":
		applied, err := db.Migrate(ctx, pool, migrations.FS)
		if err != nil {
			fail(err)
		}
		if len(applied) == 0 {
			fmt.Println("database is up to date")
			return
		}
		for _, v := range applied {
			fmt.Println("applied", v)
		}
	case "status":
		applied, pending, err := db.MigrationStatus(ctx, pool, migrations.FS)
		if err != nil {
			fail(err)
		}
		fmt.Printf("applied: %d\n", len(applied))
		for _, v := range applied {
			fmt.Println("  ✓", v)
		}
		fmt.Printf("pending: %d\n", len(pending))
		for _, v := range pending {
			fmt.Println("  ·", v)
		}
	default:
		fmt.Fprintln(os.Stderr, "usage: migrate [up|status]")
		os.Exit(2)
	}
}

func fail(err error) {
	fmt.Fprintln(os.Stderr, "migrate:", err)
	os.Exit(1)
}
