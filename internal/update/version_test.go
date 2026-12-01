package update

import "testing"

func TestParseVersion(t *testing.T) {
	good := map[string]Version{
		"0.1.0":    {0, 1, 0},
		"v0.2.0":   {0, 2, 0},
		" v1.2.3 ": {1, 2, 3},
		"10.20.30": {10, 20, 30},
	}
	for s, want := range good {
		v, err := ParseVersion(s)
		if err != nil || v != want {
			t.Errorf("ParseVersion(%q) = %v, %v", s, v, err)
		}
		if !IsRelease(s) {
			t.Errorf("IsRelease(%q) = false", s)
		}
	}
	for _, s := range []string{"", "dev", "v", "1.2", "1.2.3.4", "1.2.x", "1..3", "-1.2.3",
		"1.2.3-rc1", "1.2.3+b", "v1.2.3 x", "1234567890.0.0", "0.0.0.0"} {
		if _, err := ParseVersion(s); err == nil {
			t.Errorf("ParseVersion(%q) accepted", s)
		}
		if IsRelease(s) {
			t.Errorf("IsRelease(%q) = true", s)
		}
	}
}

func TestVersionCompare(t *testing.T) {
	cases := []struct {
		a, b string
		want int
	}{
		{"0.1.0", "0.1.0", 0},
		{"0.1.0", "0.2.0", -1},
		{"0.10.0", "0.9.0", 1},
		{"1.0.0", "0.99.99", 1},
		{"0.2.1", "0.2.0", 1},
		{"0.2.0", "0.2.1", -1},
		{"1.0.0", "2.0.0", -1},
	}
	for _, c := range cases {
		a, _ := ParseVersion(c.a)
		b, _ := ParseVersion(c.b)
		if got := a.Compare(b); got != c.want {
			t.Errorf("%s vs %s = %d, want %d", c.a, c.b, got, c.want)
		}
	}
	if s := (Version{1, 2, 3}).String(); s != "1.2.3" {
		t.Errorf("String = %q", s)
	}
}
