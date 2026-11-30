// Command server runs the shared file-tracker API and serves the built frontend.
//
//	server                         start the HTTP server (env: see internal/config)
//	server user add|passwd|list|delete ...
//	server backup <dest.db>
package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"fileapp/internal/config"
	"fileapp/internal/db"
)

const bcryptCost = 12

func main() {
	if len(os.Args) > 1 {
		switch os.Args[1] {
		case "user":
			os.Exit(runUser(os.Args[2:]))
		case "backup":
			os.Exit(runBackup(os.Args[2:]))
		case "serve":
			// explicit alias of the default
		default:
			log.Printf("unknown command %q (use: user, backup, or no argument to serve)", os.Args[1])
			os.Exit(2)
		}
	}
	if err := serve(); err != nil {
		log.Fatal(err)
	}
}

func serve() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	database, err := db.Open(cfg.DBPath)
	if err != nil {
		return err
	}
	defer database.Close()

	if cfg.BootstrapUsers != "" {
		if err := bootstrapUsers(context.Background(), database, cfg.BootstrapUsers, cfg.BootstrapReset, bcryptCost, log.Printf); err != nil {
			return err
		}
	}

	if _, err := os.Stat(cfg.StaticDir + "/index.html"); err != nil {
		log.Printf("warning: %s/index.html not found; run pnpm build (API still works)", cfg.StaticDir)
	}

	handler, svc := buildHandler(cfg, database, bcryptCost)
	server := &http.Server{
		Addr:              cfg.Addr,
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go svc.CleanupLoop(ctx, time.Hour, log.Printf)

	errs := make(chan error, 1)
	go func() { errs <- server.ListenAndServe() }()
	log.Printf("listening on %s (db %s, static %s, secure cookie %v)", cfg.Addr, cfg.DBPath, cfg.StaticDir, cfg.CookieSecure)

	select {
	case err := <-errs:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		log.Print("shutting down")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return server.Shutdown(shutdownCtx)
	}
	return nil
}
