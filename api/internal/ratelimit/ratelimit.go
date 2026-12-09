// Package ratelimit is a small in-memory fixed-window limiter for sensitive
// endpoints. It suits the single Render service; a multi-instance deployment
// should move the counters to Postgres or Redis.
package ratelimit

import (
	"sync"
	"time"
)

type window struct {
	start time.Time
	count int
}

type Limiter struct {
	mu      sync.Mutex
	windows map[string]window
}

func New() *Limiter {
	return &Limiter{windows: make(map[string]window)}
}

// Allow reports whether key may proceed. When blocked, retryAfter is the time
// until the current window ends.
func (l *Limiter) Allow(key string, limit int, duration time.Duration) (bool, time.Duration) {
	if limit <= 0 {
		return true, 0
	}
	now := time.Now()
	l.mu.Lock()
	defer l.mu.Unlock()

	if len(l.windows) > 5000 {
		for k, w := range l.windows {
			if now.Sub(w.start) > 24*time.Hour {
				delete(l.windows, k)
			}
		}
	}

	w, ok := l.windows[key]
	if !ok || now.Sub(w.start) >= duration {
		l.windows[key] = window{start: now, count: 1}
		return true, 0
	}
	if w.count >= limit {
		return false, time.Until(w.start.Add(duration))
	}
	w.count++
	l.windows[key] = w
	return true, 0
}

// Reset clears a key, used after a successful login so a legitimate user is
// not penalised by earlier failed attempts.
func (l *Limiter) Reset(key string) {
	l.mu.Lock()
	delete(l.windows, key)
	l.mu.Unlock()
}

// Cleanup drops expired windows to keep memory bounded.
func (l *Limiter) Cleanup(maxAge time.Duration) {
	now := time.Now()
	l.mu.Lock()
	for key, w := range l.windows {
		if now.Sub(w.start) > maxAge {
			delete(l.windows, key)
		}
	}
	l.mu.Unlock()
}
