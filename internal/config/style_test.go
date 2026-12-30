package config

import "testing"

// The style is kept when known; anything else is the Rulka look (ADR 026).
func TestStyle(t *testing.T) {
	for in, want := range map[string]Style{
		`{}`:                  StyleRulka,
		`{"style": "rulka"}`:  StyleRulka,
		`{"style": "switch"}`: StyleSwitch,
		`{"style": "sega"}`:   StyleRulka,
		`{"style": ""}`:       StyleRulka,
	} {
		c, err := Decode([]byte(in))
		if err != nil {
			t.Fatal(err)
		}
		if c.Style != want {
			t.Errorf("%s: style %q, want %q", in, c.Style, want)
		}
	}
	if Default().Style != StyleRulka {
		t.Errorf("default style %q", Default().Style)
	}
}
