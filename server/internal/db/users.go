package db

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"
)

// User is a row of the users table.
type User struct {
	ID           int64
	Username     string
	PasswordHash string
	DisplayName  string
	CreatedAt    string
}

// Name is the display name, falling back to the username.
func (u User) Name() string {
	if u.DisplayName != "" {
		return u.DisplayName
	}
	return u.Username
}

const userColumns = "id, username, password_hash, display_name, created_at"

func scanUser(row interface{ Scan(...any) error }) (User, error) {
	var u User
	err := row.Scan(&u.ID, &u.Username, &u.PasswordHash, &u.DisplayName, &u.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, ErrNotFound
	}
	return u, err
}

// CreateUser inserts a user; ErrExists when the username is taken (case-insensitive).
func (d *DB) CreateUser(ctx context.Context, username, passwordHash, displayName string) (User, error) {
	now := FormatTime(time.Now())
	res, err := d.ExecContext(ctx,
		`INSERT INTO users (username, password_hash, display_name, created_at)
		 VALUES (?, ?, ?, ?) ON CONFLICT(username) DO NOTHING`,
		username, passwordHash, displayName, now)
	if err != nil {
		return User{}, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return User{}, ErrExists
	}
	return d.GetUserByUsername(ctx, username)
}

// GetUserByUsername finds a user by username (case-insensitive).
func (d *DB) GetUserByUsername(ctx context.Context, username string) (User, error) {
	return scanUser(d.QueryRowContext(ctx, "SELECT "+userColumns+" FROM users WHERE username = ?", username))
}

// ListUsers returns all users ordered by username.
func (d *DB) ListUsers(ctx context.Context) ([]User, error) {
	rows, err := d.QueryContext(ctx, "SELECT "+userColumns+" FROM users ORDER BY username")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var users []User
	for rows.Next() {
		u, err := scanUser(rows)
		if err != nil {
			return nil, err
		}
		users = append(users, u)
	}
	return users, rows.Err()
}

// SetPassword replaces a user's password hash and signs the user out everywhere.
func (d *DB) SetPassword(ctx context.Context, username, passwordHash string) error {
	user, err := d.GetUserByUsername(ctx, username)
	if err != nil {
		return err
	}
	tx, err := d.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback() //nolint:errcheck
	if _, err := tx.ExecContext(ctx, "UPDATE users SET password_hash = ? WHERE id = ?", passwordHash, user.ID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, "DELETE FROM sessions WHERE user_id = ?", user.ID); err != nil {
		return err
	}
	return tx.Commit()
}

// DeleteUser removes a user; sessions go with it (ON DELETE CASCADE), files stay (author set to NULL).
func (d *DB) DeleteUser(ctx context.Context, username string) error {
	res, err := d.ExecContext(ctx, "DELETE FROM users WHERE username = ?", strings.TrimSpace(username))
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}
