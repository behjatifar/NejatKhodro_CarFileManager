package db

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"
)

// UserRef is the short author reference embedded in a file.
type UserRef struct {
	ID          int64  `json:"id"`
	DisplayName string `json:"displayName"`
}

// File is a row of the files table. Data is the JSON object with all editable fields.
type File struct {
	ID        string
	Kind      string
	Data      map[string]json.RawMessage
	Version   int64
	CreatedBy *UserRef
	UpdatedBy *UserRef
	CreatedAt string
	UpdatedAt string
}

const fileSelect = `
SELECT f.id, f.kind, f.data, f.version, f.created_at, f.updated_at,
       cu.id, cu.display_name, cu.username,
       uu.id, uu.display_name, uu.username
FROM files f
LEFT JOIN users cu ON cu.id = f.created_by
LEFT JOIN users uu ON uu.id = f.updated_by`

func ref(id sql.NullInt64, display, username sql.NullString) *UserRef {
	if !id.Valid {
		return nil
	}
	name := display.String
	if name == "" {
		name = username.String
	}
	return &UserRef{ID: id.Int64, DisplayName: name}
}

func scanFile(row interface{ Scan(...any) error }) (File, error) {
	var (
		f                              File
		raw                            string
		cID, uID                       sql.NullInt64
		cName, cUser, uName, uUsername sql.NullString
	)
	err := row.Scan(&f.ID, &f.Kind, &raw, &f.Version, &f.CreatedAt, &f.UpdatedAt,
		&cID, &cName, &cUser, &uID, &uName, &uUsername)
	if errors.Is(err, sql.ErrNoRows) {
		return File{}, ErrNotFound
	}
	if err != nil {
		return File{}, err
	}
	if err := json.Unmarshal([]byte(raw), &f.Data); err != nil || f.Data == nil {
		f.Data = map[string]json.RawMessage{}
	}
	f.CreatedBy = ref(cID, cName, cUser)
	f.UpdatedBy = ref(uID, uName, uUsername)
	return f, nil
}

// ListFiles returns all files (optionally one kind), newest first.
func (d *DB) ListFiles(ctx context.Context, kind string) ([]File, error) {
	query, args := fileSelect+" ORDER BY f.created_at DESC, f.id", []any{}
	if kind != "" {
		query, args = fileSelect+" WHERE f.kind = ? ORDER BY f.created_at DESC, f.id", []any{kind}
	}
	rows, err := d.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	files := []File{}
	for rows.Next() {
		f, err := scanFile(rows)
		if err != nil {
			return nil, err
		}
		files = append(files, f)
	}
	return files, rows.Err()
}

// GetFile returns one file; ErrNotFound when missing.
func (d *DB) GetFile(ctx context.Context, id string) (File, error) {
	return scanFile(d.QueryRowContext(ctx, fileSelect+" WHERE f.id = ?", id))
}

// CreateFile inserts a new file at version 1; ErrExists when the id is already taken.
func (d *DB) CreateFile(ctx context.Context, id, kind string, data map[string]json.RawMessage, userID int64, createdAt, now time.Time) (File, error) {
	payload, err := json.Marshal(data)
	if err != nil {
		return File{}, err
	}
	res, err := d.ExecContext(ctx,
		`INSERT INTO files (id, kind, data, version, created_by, updated_by, created_at, updated_at)
		 VALUES (?, ?, ?, 1, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
		id, kind, string(payload), userID, userID, FormatTime(createdAt), FormatTime(now))
	if err != nil {
		return File{}, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return File{}, ErrExists
	}
	return d.GetFile(ctx, id)
}

// UpdateFile replaces the data of a file if its version still equals expected (optimistic lock).
// On a stale version it returns the current file together with ErrVersionConflict.
func (d *DB) UpdateFile(ctx context.Context, id string, data map[string]json.RawMessage, expected int64, userID int64, now time.Time) (File, error) {
	payload, err := json.Marshal(data)
	if err != nil {
		return File{}, err
	}
	res, err := d.ExecContext(ctx,
		`UPDATE files SET data = ?, version = version + 1, updated_by = ?, updated_at = ?
		 WHERE id = ? AND version = ?`,
		string(payload), userID, FormatTime(now), id, expected)
	if err != nil {
		return File{}, err
	}
	current, getErr := d.GetFile(ctx, id)
	if getErr != nil {
		return File{}, getErr // ErrNotFound when the file does not exist
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return current, ErrVersionConflict
	}
	return current, nil
}

// DeleteFile removes a file permanently; ErrNotFound when missing.
func (d *DB) DeleteFile(ctx context.Context, id string) error {
	res, err := d.ExecContext(ctx, "DELETE FROM files WHERE id = ?", id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}
