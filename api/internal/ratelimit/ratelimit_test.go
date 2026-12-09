package ratelimit

import (
	"testing"
	"time"
)

func TestAllowAndBlock(t *testing.T) {
	l := New()
	for i := 0; i < 3; i++ {
		ok, _ := l.Allow("k", 3, time.Minute)
		if !ok {
			t.Fatalf("attempt %d blocked", i+1)
		}
	}
	ok, retry := l.Allow("k", 3, time.Minute)
	if ok {
		t.Fatal("fourth attempt allowed")
	}
	if retry <= 0 || retry > time.Minute {
		t.Fatalf("retry = %v", retry)
	}
}

func TestKeysAreIndependent(t *testing.T) {
	l := New()
	l.Allow("a", 1, time.Minute)
	l.Allow("a", 1, time.Minute)
	if ok, _ := l.Allow("b", 1, time.Minute); !ok {
		t.Fatal("one key blocked another")
	}
}

func TestResetAndCleanup(t *testing.T) {
	l := New()
	l.Allow("k", 1, 10*time.Millisecond)
	if ok, _ := l.Allow("k", 1, 10*time.Millisecond); ok {
		t.Fatal("limit not reached")
	}
	l.Reset("k")
	if ok, _ := l.Allow("k", 1, 10*time.Millisecond); !ok {
		t.Fatal("reset did not clear the window")
	}
	time.Sleep(20 * time.Millisecond)
	l.Cleanup(5 * time.Millisecond)
	if ok, _ := l.Allow("k", 1, 10*time.Millisecond); !ok {
		t.Fatal("expired window survived")
	}
}
