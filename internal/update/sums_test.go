package update

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strings"
	"testing"
)

const sumA = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

func TestParseSums(t *testing.T) {
	data := sumA + "  rulka-0.2.0-linux-amd64.tar.gz\n" +
		strings.ToUpper(sumA[:63]) + "b *rulka-0.2.0-windows-amd64.zip\r\n\n" +
		sumA + "  rulka-0.2.0-linux-amd64.tar.gz\n"
	sums, err := ParseSums([]byte(data))
	if err != nil {
		t.Fatal(err)
	}
	if len(sums) != 2 || sums["rulka-0.2.0-linux-amd64.tar.gz"] != sumA ||
		sums["rulka-0.2.0-windows-amd64.zip"] != sumA[:63]+"b" {
		t.Errorf("sums = %v", sums)
	}
	if s, err := SumFor(sums, "rulka-0.2.0-linux-amd64.tar.gz"); err != nil || s != sumA {
		t.Errorf("SumFor = %q, %v", s, err)
	}
	if _, err := SumFor(sums, "rulka-0.2.0-macos-universal.zip"); !errors.Is(err, ErrNoAsset) {
		t.Errorf("missing line: err = %v", err)
	}
	for _, bad := range []string{
		"abc  x.zip",
		sumA,
		sumA + "  a b",
		strings.Repeat("g", 64) + "  x.zip",
		sumA + " *",
		sumA + "  x.zip\n" + strings.Repeat("b", 64) + "  x.zip",
	} {
		if _, err := ParseSums([]byte(bad)); err == nil {
			t.Errorf("accepted %q", bad)
		}
	}
}

func TestVerify(t *testing.T) {
	h := sha256.Sum256([]byte("pkg"))
	good := strings.ToUpper(hex.EncodeToString(h[:]))
	if err := Verify(h[:], good); err != nil {
		t.Errorf("good: %v", err)
	}
	if err := Verify(h[:], sumA); !errors.Is(err, ErrChecksum) {
		t.Errorf("mismatch: err = %v", err)
	}
}
