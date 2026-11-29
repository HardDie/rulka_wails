package content

import (
	"fmt"
	"path/filepath"
)

// Library is the current image list plus the last opened folder.
type Library struct {
	items      []Item
	lastFolder string
}

// New returns an empty library that remembers lastFolder.
func New(lastFolder string) *Library {
	return &Library{lastFolder: lastFolder}
}

// Items returns a copy of the list.
func (l *Library) Items() []Item {
	return append([]Item(nil), l.items...)
}

// Len returns the number of items.
func (l *Library) Len() int {
	return len(l.items)
}

// LastFolder is the folder of the last successful load.
// A file picker or folder picker opens there.
func (l *Library) LastFolder() string {
	return l.lastFolder
}

// LoadFolder replaces the list with every image under dir.
// The list is cleared first, so a failed scan leaves it empty.
// Files that fail to decode are skipped and returned.
func (l *Library) LoadFolder(dir string) (skipped []error, err error) {
	l.items = nil
	abs, err := filepath.Abs(dir)
	if err != nil {
		return nil, err
	}
	paths, err := Scan(abs)
	if err != nil {
		return nil, err
	}
	l.lastFolder = abs
	for _, p := range paths {
		it, err := Probe(p)
		if err != nil {
			skipped = append(skipped, err)
			continue
		}
		l.items = append(l.items, it)
	}
	return skipped, nil
}

// LoadFile replaces the list with the one image at path.
// The list is cleared first, so a bad file leaves it empty.
func (l *Library) LoadFile(path string) error {
	l.items = nil
	if !Supported(path) {
		return fmt.Errorf("content: unsupported file %s", path)
	}
	it, err := Probe(path)
	if err != nil {
		return err
	}
	l.items = []Item{it}
	l.lastFolder = filepath.Dir(it.Path)
	return nil
}

// Remove deletes the item at index i and returns it.
func (l *Library) Remove(i int) (Item, error) {
	if i < 0 || i >= len(l.items) {
		return Item{}, fmt.Errorf("%w: %d of %d", ErrIndex, i, len(l.items))
	}
	it := l.items[i]
	l.items = append(l.items[:i], l.items[i+1:]...)
	return it, nil
}

// Clear empties the list. The last folder is kept.
func (l *Library) Clear() {
	l.items = nil
}
