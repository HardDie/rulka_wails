package platform

import "strings"

// envLocale is the first set locale variable, as POSIX orders them:
// LC_ALL, then LC_MESSAGES, then LANG.
// "C" and "POSIX" mean no language and are skipped.
func envLocale(getenv func(string) string) string {
	for _, k := range []string{"LC_ALL", "LC_MESSAGES", "LANG"} {
		if tag := normalizeTag(getenv(k)); tag != "" {
			return tag
		}
	}
	return ""
}

// normalizeTag turns a POSIX or Apple locale into a BCP-47-ish tag.
// "ru_RU.UTF-8" and "en_US@rg=cyzzzz" give "ru-RU" and "en-US".
// "", "C", "C.UTF-8" and "POSIX" give "".
func normalizeTag(s string) string {
	s = strings.TrimSpace(s)
	if i := strings.IndexAny(s, ".@"); i >= 0 {
		s = s[:i]
	}
	if s == "C" || s == "POSIX" {
		return ""
	}
	return strings.ReplaceAll(s, "_", "-")
}

// firstAppleLanguage is the first entry of
// `defaults read -g AppleLanguages`, a plist array such as
// ("en-US", "ru-CY") printed one entry per line.
func firstAppleLanguage(out string) string {
	for _, line := range strings.Split(out, "\n") {
		line = strings.Trim(strings.TrimSpace(line), `",`)
		if line == "" || line == "(" || line == ")" {
			continue
		}
		return normalizeTag(line)
	}
	return ""
}
