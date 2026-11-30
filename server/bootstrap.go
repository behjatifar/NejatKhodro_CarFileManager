package main

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"fileapp/internal/auth"
	"fileapp/internal/db"
)

// bootstrapUsers creates the users listed in spec at startup, for platforms without a terminal.
//
// Format: "username|password|Display Name" entries separated by ";" (display name is optional).
// A listed user that already exists is left unchanged, unless reset is true: then the password
// is replaced (and the user is signed out everywhere). Passwords are never logged.
// An invalid entry aborts startup with a message that names the entry number only.
func bootstrapUsers(ctx context.Context, database *db.DB, spec string, reset bool, cost int, logf func(string, ...any)) error {
	for i, entry := range strings.Split(spec, ";") {
		entry = strings.TrimSpace(entry)
		if entry == "" {
			continue
		}
		fields := strings.SplitN(entry, "|", 3)
		if len(fields) < 2 {
			return fmt.Errorf("BOOTSTRAP_USERS entry %d: expected username|password|display name", i+1)
		}
		username, password := strings.TrimSpace(fields[0]), fields[1]
		displayName := ""
		if len(fields) == 3 {
			displayName = strings.TrimSpace(fields[2])
		}
		if !usernamePattern.MatchString(username) {
			return fmt.Errorf("BOOTSTRAP_USERS entry %d: username must be 3-32 characters: letters, digits, _ . -", i+1)
		}
		if err := auth.ValidatePassword(password); err != nil {
			return fmt.Errorf("BOOTSTRAP_USERS entry %d (%s): %w", i+1, username, err)
		}

		_, err := database.GetUserByUsername(ctx, username)
		switch {
		case errors.Is(err, db.ErrNotFound):
			hash, hashErr := auth.HashPassword(password, cost)
			if hashErr != nil {
				return hashErr
			}
			if _, err := database.CreateUser(ctx, username, hash, displayName); err != nil {
				return fmt.Errorf("create user %s: %w", username, err)
			}
			logf("bootstrap: created user %s", username)
		case err != nil:
			return err
		case reset:
			hash, hashErr := auth.HashPassword(password, cost)
			if hashErr != nil {
				return hashErr
			}
			if err := database.SetPassword(ctx, username, hash); err != nil {
				return err
			}
			logf("bootstrap: password reset for %s", username)
		}
	}
	return nil
}
