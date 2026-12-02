package platform

import (
	"context"
	"os"
	"os/exec"
	"time"
)

// localeTimeout bounds each `defaults` call.
const localeTimeout = 2 * time.Second

// Locale is the user's language as a tag such as "ru-RU", or "" if unknown.
// Locale variables win when set; apps started from Finder get none.
// Then the first of the user's preferred languages, then AppleLocale.
func Locale() string {
	if tag := envLocale(os.Getenv); tag != "" {
		return tag
	}
	if tag := firstAppleLanguage(readDefault("AppleLanguages")); tag != "" {
		return tag
	}
	return normalizeTag(readDefault("AppleLocale"))
}

// readDefault prints a global user default; any failure gives "".
func readDefault(key string) string {
	ctx, cancel := context.WithTimeout(context.Background(), localeTimeout)
	defer cancel()
	out, err := exec.CommandContext(ctx, "defaults", "read", "-g", key).Output()
	if err != nil {
		return ""
	}
	return string(out)
}
