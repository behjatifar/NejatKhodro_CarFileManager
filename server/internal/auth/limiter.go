package auth

import (
	"sync"
	"time"
)

const (
	maxFailures = 5
	failWindow  = time.Minute
)

// limiter counts failed logins per key (IP + username) over a sliding one-minute window, in memory.
type limiter struct {
	mu       sync.Mutex
	now      func() time.Time
	failures map[string][]time.Time
}

func newLimiter(now func() time.Time) *limiter {
	return &limiter{now: now, failures: map[string][]time.Time{}}
}

// recent returns the failures inside the window and stores the pruned list. Caller holds the lock.
func (l *limiter) recent(key string) []time.Time {
	cutoff := l.now().Add(-failWindow)
	kept := l.failures[key][:0]
	for _, at := range l.failures[key] {
		if at.After(cutoff) {
			kept = append(kept, at)
		}
	}
	if len(kept) == 0 {
		delete(l.failures, key)
		return nil
	}
	l.failures[key] = kept
	return kept
}

func (l *limiter) blocked(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	return len(l.recent(key)) >= maxFailures
}

func (l *limiter) fail(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.failures[key] = append(l.recent(key), l.now())
}

func (l *limiter) reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.failures, key)
}

// sweep drops entries whose failures all expired, so the map cannot grow without bound.
func (l *limiter) sweep() {
	l.mu.Lock()
	defer l.mu.Unlock()
	for key := range l.failures {
		l.recent(key)
	}
}
