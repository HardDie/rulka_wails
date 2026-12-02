//go:build !windows

package platform

import "testing"

// On Linux and macOS a set locale variable wins.
func TestLocaleFromEnv(t *testing.T) {
	t.Setenv("LC_ALL", "ru_RU.UTF-8")
	if got := Locale(); got != "ru-RU" {
		t.Errorf("Locale() = %q, want ru-RU", got)
	}
}
