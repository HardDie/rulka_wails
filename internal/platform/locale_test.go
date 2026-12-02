package platform

import (
	"strings"
	"testing"
	"time"
)

func TestNormalizeTag(t *testing.T) {
	cases := map[string]string{
		"":                "",
		"C":               "",
		"C.UTF-8":         "",
		"POSIX":           "",
		"ru":              "ru",
		"ru_RU.UTF-8":     "ru-RU",
		"ru_UA.KOI8-U":    "ru-UA",
		"en_US@rg=cyzzzz": "en-US",
		" de-DE ":         "de-DE",
		"sr_RS@latin":     "sr-RS",
	}
	for in, want := range cases {
		if got := normalizeTag(in); got != want {
			t.Errorf("normalizeTag(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestEnvLocale(t *testing.T) {
	cases := []struct {
		env  map[string]string
		want string
	}{
		{map[string]string{}, ""},
		{map[string]string{"LANG": "ru_RU.UTF-8"}, "ru-RU"},
		{map[string]string{"LANG": "ru_RU.UTF-8", "LC_MESSAGES": "en_GB.UTF-8"}, "en-GB"},
		{map[string]string{"LANG": "en_US", "LC_MESSAGES": "de_DE", "LC_ALL": "ru_RU"}, "ru-RU"},
		{map[string]string{"LC_ALL": "C", "LANG": "ru_RU.UTF-8"}, "ru-RU"},
		{map[string]string{"LC_ALL": "POSIX"}, ""},
	}
	for _, c := range cases {
		if got := envLocale(func(k string) string { return c.env[k] }); got != c.want {
			t.Errorf("%v: %q, want %q", c.env, got, c.want)
		}
	}
}

func TestFirstAppleLanguage(t *testing.T) {
	cases := map[string]string{
		"(\n    \"en-US\",\n    \"ru-CY\"\n)\n": "en-US",
		"(\n    ru,\n    en\n)\n":               "ru",
		"(\n)\n":                                "",
		"":                                      "",
	}
	for in, want := range cases {
		if got := firstAppleLanguage(in); got != want {
			t.Errorf("firstAppleLanguage(%q) = %q, want %q", in, got, want)
		}
	}
}

// Locale runs on the test's OS. It must be quick and give a tag or "".
func TestLocale(t *testing.T) {
	start := time.Now()
	tag := Locale()
	t.Logf("Locale() = %q", tag)
	if time.Since(start) > 5*time.Second {
		t.Errorf("Locale took %v", time.Since(start))
	}
	if strings.ContainsAny(tag, "_.@ ") {
		t.Errorf("not normalized: %q", tag)
	}
}
