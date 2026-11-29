package db

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// CreateSession stores a session by the SHA-256 hash of its token.
func (d *DB) CreateSession(ctx context.Context, tokenHash string, userID int64, now, expires time.Time) error {
	_, err := d.ExecContext(ctx,
		"INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
		tokenHash, userID, FormatTime(now), FormatTime(expires))
	return err
}

// UserBySession returns the user of a non-expired session; ErrNotFound otherwise.
func (d *DB) UserBySession(ctx context.Context, tokenHash string, now time.Time) (User, error) {
	row := d.QueryRowContext(ctx,
		`SELECT u.id, u.username, u.password_hash, u.display_name, u.created_at
		 FROM sessions s JOIN users u ON u.id = s.user_id
		 WHERE s.token_hash = ? AND s.expires_at > ?`, tokenHash, FormatTime(now))
	user, err := scanUser(row)
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, ErrNotFound
	}
	return user, err
}

// DeleteSession removes one session (logout).
func (d *DB) DeleteSession(ctx context.Context, tokenHash string) error {
	_, err := d.ExecContext(ctx, "DELETE FROM sessions WHERE token_hash = ?", tokenHash)
	return err
}

// DeleteExpiredSessions removes sessions that expired before now and returns how many.
func (d *DB) DeleteExpiredSessions(ctx context.Context, now time.Time) (int64, error) {
	res, err := d.ExecContext(ctx, "DELETE FROM sessions WHERE expires_at <= ?", FormatTime(now))
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}
