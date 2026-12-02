//go:build !windows && !darwin

package platform

import "os"

// Locale is the user's language as a tag such as "ru-RU", or "" if unknown.
// It reads LC_ALL, LC_MESSAGES and LANG.
func Locale() string {
	return envLocale(os.Getenv)
}
