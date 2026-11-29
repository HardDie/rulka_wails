package main

import "context"

// App is the Wails application root.
type App struct {
	ctx context.Context
}

// NewApp creates the application root.
func NewApp() *App {
	return &App{}
}

// startup stores the Wails runtime context.
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}
