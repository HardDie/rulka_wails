package main

import "testing"

func TestAppVersionDefault(t *testing.T) {
	// The release build overrides it with -ldflags -X; go test does not.
	if AppVersion != "dev" {
		t.Fatalf("AppVersion = %q, want dev", AppVersion)
	}
}

func TestVersionArg(t *testing.T) {
	cases := []struct {
		args []string
		want bool
	}{
		{[]string{"app"}, false},
		{[]string{"app", "--version"}, true},
		{[]string{"app", "-version"}, true},
		{[]string{"app", "--version", "x"}, false},
		{[]string{"app", "-psn_0_12345"}, false},
		{nil, false},
	}
	for _, c := range cases {
		if got := versionArg(c.args); got != c.want {
			t.Errorf("versionArg(%q) = %v, want %v", c.args, got, c.want)
		}
	}
}
