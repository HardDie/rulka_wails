package bindings

import "rulka_wails/internal/global"

// Global is the Wails binding of the app-wide settings (internal/global).
type Global struct {
	store *global.Store
}

// NewGlobal binds store.
func NewGlobal(store *global.Store) *Global {
	return &Global{store: store}
}

// Language is the UI language code: "ru" or "en".
func (g *Global) Language() string { return g.store.Language().Code() }

// SetLanguage is a language button: switch and save at once.
// An unknown code changes nothing and returns an error.
func (g *Global) SetLanguage(code string) error {
	l, err := global.ParseLanguage(code)
	if err != nil {
		return err
	}
	return g.store.SetLanguage(l)
}
