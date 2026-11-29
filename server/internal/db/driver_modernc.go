package db

// Production driver: pure Go (no CGO), registered under the name "sqlite".
import _ "modernc.org/sqlite"

const driverName = "sqlite"
