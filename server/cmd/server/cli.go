package main

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"os"
	"regexp"
	"strings"
	"syscall"

	"golang.org/x/term"

	"fileapp/internal/auth"
	"fileapp/internal/config"
	"fileapp/internal/db"
)

var usernamePattern = regexp.MustCompile(`^[A-Za-z0-9_.-]{3,32}$`)

const userUsage = `usage:
  server user add <username> [--name "display name"]
  server user passwd <username>
  server user list
  server user delete <username>
The password is read from a hidden prompt (or one line of stdin when piped), never from arguments.`

func openFromEnv() (*db.DB, error) {
	cfg, err := config.Load()
	if err != nil {
		return nil, err
	}
	return db.Open(cfg.DBPath)
}

// readPassword prompts twice without echo on a terminal, or reads one line from a pipe.
func readPassword() (string, error) {
	fd := int(syscall.Stdin)
	if !term.IsTerminal(fd) {
		line, err := bufio.NewReader(os.Stdin).ReadString('\n')
		if err != nil && line == "" {
			return "", errors.New("no password on stdin")
		}
		return strings.TrimRight(line, "\r\n"), nil
	}
	fmt.Fprint(os.Stderr, "Password: ")
	first, err := term.ReadPassword(fd)
	fmt.Fprintln(os.Stderr)
	if err != nil {
		return "", err
	}
	fmt.Fprint(os.Stderr, "Repeat password: ")
	second, err := term.ReadPassword(fd)
	fmt.Fprintln(os.Stderr)
	if err != nil {
		return "", err
	}
	if string(first) != string(second) {
		return "", errors.New("passwords do not match")
	}
	return string(first), nil
}

func fail(format string, args ...any) int {
	fmt.Fprintf(os.Stderr, "error: "+format+"\n", args...)
	return 1
}

// runUser implements `server user ...` and returns the process exit code.
func runUser(args []string) int {
	if len(args) == 0 {
		fmt.Fprintln(os.Stderr, userUsage)
		return 2
	}
	command, rest := args[0], args[1:]

	// Positional username plus an optional --name, in any order.
	var username, displayName string
	for i := 0; i < len(rest); i++ {
		switch arg := rest[i]; {
		case arg == "--name" && i+1 < len(rest):
			i++
			displayName = rest[i]
		case strings.HasPrefix(arg, "--name="):
			displayName = strings.TrimPrefix(arg, "--name=")
		case strings.HasPrefix(arg, "-"):
			return fail("unknown option %q\n%s", arg, userUsage)
		case username == "":
			username = arg
		default:
			return fail("unexpected argument %q\n%s", arg, userUsage)
		}
	}

	database, err := openFromEnv()
	if err != nil {
		return fail("%v", err)
	}
	defer database.Close()
	ctx := context.Background()

	needUser := func() bool { return username != "" }
	switch command {
	case "list":
		users, err := database.ListUsers(ctx)
		if err != nil {
			return fail("%v", err)
		}
		for _, u := range users {
			fmt.Printf("%s\t%s\t%s\n", u.Username, u.DisplayName, u.CreatedAt)
		}
	case "add":
		if !needUser() {
			return fail("username is required\n%s", userUsage)
		}
		if !usernamePattern.MatchString(username) {
			return fail("username must be 3-32 characters: letters, digits, _ . -")
		}
		password, err := readPassword()
		if err != nil {
			return fail("%v", err)
		}
		if err := auth.ValidatePassword(password); err != nil {
			return fail("%v", err)
		}
		hash, err := auth.HashPassword(password, bcryptCost)
		if err != nil {
			return fail("%v", err)
		}
		if _, err := database.CreateUser(ctx, username, hash, displayName); errors.Is(err, db.ErrExists) {
			return fail("user %q already exists", username)
		} else if err != nil {
			return fail("%v", err)
		}
		fmt.Printf("user %q created\n", username)
	case "passwd":
		if !needUser() {
			return fail("username is required\n%s", userUsage)
		}
		if _, err := database.GetUserByUsername(ctx, username); errors.Is(err, db.ErrNotFound) {
			return fail("user %q not found", username)
		}
		password, err := readPassword()
		if err != nil {
			return fail("%v", err)
		}
		if err := auth.ValidatePassword(password); err != nil {
			return fail("%v", err)
		}
		hash, err := auth.HashPassword(password, bcryptCost)
		if err != nil {
			return fail("%v", err)
		}
		if err := database.SetPassword(ctx, username, hash); err != nil {
			return fail("%v", err)
		}
		fmt.Printf("password of %q changed; its sessions were signed out\n", username)
	case "delete":
		if !needUser() {
			return fail("username is required\n%s", userUsage)
		}
		if err := database.DeleteUser(ctx, username); errors.Is(err, db.ErrNotFound) {
			return fail("user %q not found", username)
		} else if err != nil {
			return fail("%v", err)
		}
		fmt.Printf("user %q deleted (their files stay)\n", username)
	default:
		fmt.Fprintln(os.Stderr, userUsage)
		return 2
	}
	return 0
}

// runBackup implements `server backup <dest.db>`: a consistent copy, safe while the server runs.
func runBackup(args []string) int {
	if len(args) != 1 {
		return fail("usage: server backup <dest.db>")
	}
	database, err := openFromEnv()
	if err != nil {
		return fail("%v", err)
	}
	defer database.Close()
	if err := database.BackupTo(context.Background(), args[0]); err != nil {
		return fail("%v", err)
	}
	fmt.Printf("backup written to %s\n", args[0])
	return 0
}
