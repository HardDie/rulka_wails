package update

import (
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
)

// ErrChecksum: the download does not match SHA256SUMS.
var ErrChecksum = errors.New("update: checksum mismatch")

// ParseSums reads sha256sum output: "<hex>  <name>" or "<hex> *<name>".
// It maps each name to its lower-case hex sum.
// Blank lines are skipped; any other odd line is an error.
func ParseSums(data []byte) (map[string]string, error) {
	sums := map[string]string{}
	for i, line := range strings.Split(string(data), "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		f := strings.Fields(line)
		if len(f) != 2 {
			return nil, fmt.Errorf("update: SHA256SUMS line %d: %q", i+1, line)
		}
		sum := strings.ToLower(f[0])
		name := strings.TrimPrefix(f[1], "*")
		if b, err := hex.DecodeString(sum); err != nil || len(b) != 32 || name == "" {
			return nil, fmt.Errorf("update: SHA256SUMS line %d: %q", i+1, line)
		}
		if old, ok := sums[name]; ok && old != sum {
			return nil, fmt.Errorf("update: SHA256SUMS lists %s twice", name)
		}
		sums[name] = sum
	}
	return sums, nil
}

// SumFor is the sum of name, or ErrNoAsset.
func SumFor(sums map[string]string, name string) (string, error) {
	s, ok := sums[name]
	if !ok {
		return "", fmt.Errorf("%w: %s in %s", ErrNoAsset, name, SumsName)
	}
	return s, nil
}

// Verify compares a computed sum with the listed one.
func Verify(got []byte, want string) error {
	if hex.EncodeToString(got) != strings.ToLower(want) {
		return fmt.Errorf("%w: got %x, want %s", ErrChecksum, got, want)
	}
	return nil
}
