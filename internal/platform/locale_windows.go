//go:build windows

package platform

import "golang.org/x/sys/windows"

// Locale is the user's language as a tag such as "ru-RU", or "" if unknown.
// It is the first of the user's preferred UI languages: the language
// Windows itself is shown in, not the format locale.
func Locale() string {
	langs, err := windows.GetUserPreferredUILanguages(windows.MUI_LANGUAGE_NAME)
	if err != nil || len(langs) == 0 {
		return ""
	}
	return normalizeTag(langs[0])
}
