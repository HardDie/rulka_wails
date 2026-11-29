package main

import (
	"context"
	"testing"
)

type ctxKey struct{}

func TestAppStartupStoresContext(t *testing.T) {
	app := NewApp()
	if app.ctx != nil {
		t.Fatal("new App must have no context before startup")
	}

	ctx := context.WithValue(context.Background(), ctxKey{}, "rulka")
	app.startup(ctx)

	if app.ctx != ctx {
		t.Fatal("startup must store the given context")
	}
}

func TestWindowTitle(t *testing.T) {
	if WindowTitle != "Rulka Image Roulette" {
		t.Fatalf("WindowTitle = %q", WindowTitle)
	}
}
