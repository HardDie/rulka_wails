package update

import (
	"cmp"
	"fmt"
	"strconv"
	"strings"
)

// Version is a release version X.Y.Z (ADR 019 §2: tags are vX.Y.Z).
type Version struct {
	Major, Minor, Patch int
}

// ParseVersion reads "X.Y.Z" or "vX.Y.Z".
// Anything else, "dev" and pre-releases included, is an error.
func ParseVersion(s string) (Version, error) {
	parts := strings.Split(strings.TrimPrefix(strings.TrimSpace(s), "v"), ".")
	if len(parts) != 3 {
		return Version{}, fmt.Errorf("update: bad version %q", s)
	}
	var n [3]int
	for i, p := range parts {
		if p == "" || len(p) > 9 || strings.Trim(p, "0123456789") != "" {
			return Version{}, fmt.Errorf("update: bad version %q", s)
		}
		n[i], _ = strconv.Atoi(p)
	}
	return Version{n[0], n[1], n[2]}, nil
}

// String is "X.Y.Z", as in package names.
func (v Version) String() string {
	return fmt.Sprintf("%d.%d.%d", v.Major, v.Minor, v.Patch)
}

// Compare is -1, 0 or +1 as v is older, equal or newer than o.
func (v Version) Compare(o Version) int {
	if c := cmp.Compare(v.Major, o.Major); c != 0 {
		return c
	}
	if c := cmp.Compare(v.Minor, o.Minor); c != 0 {
		return c
	}
	return cmp.Compare(v.Patch, o.Patch)
}

// IsRelease reports a stamped release version; "dev" and "" are not.
func IsRelease(s string) bool {
	_, err := ParseVersion(s)
	return err == nil
}
