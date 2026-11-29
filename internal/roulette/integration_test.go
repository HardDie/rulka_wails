package roulette

import (
	"errors"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"rulka_wails/internal/autoroll"
	"rulka_wails/internal/config"
	"rulka_wails/internal/content"
	"rulka_wails/internal/random"
)

func writeImage(t *testing.T, path string, w, h int) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	img.Set(0, 0, color.RGBA{G: 255, A: 255})
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if filepath.Ext(path) == ".jpg" {
		err = jpeg.Encode(f, img, nil)
	} else {
		err = png.Encode(f, img)
	}
	if err != nil {
		t.Fatal(err)
	}
}

// imageFolder makes 12 images (8 PNG, 4 JPG, one in a subfolder) and a bad one.
func imageFolder(t *testing.T) string {
	dir := t.TempDir()
	for i, n := range []string{"a", "b", "c", "d", "e", "f", "g"} {
		writeImage(t, filepath.Join(dir, n+".png"), 10+i, 20)
	}
	writeImage(t, filepath.Join(dir, "sub", "h.png"), 3200, 100)
	for _, n := range []string{"i", "j", "k", "l"} {
		writeImage(t, filepath.Join(dir, n+".jpg"), 30, 30)
	}
	if err := os.WriteFile(filepath.Join(dir, "bad.png"), []byte("not a png"), 0o644); err != nil {
		t.Fatal(err)
	}
	return dir
}

func TestIntegration(t *testing.T) {
	home := t.TempDir()
	cfgPath := filepath.Join(home, config.AppDir, config.FileName)
	statePath := filepath.Join(home, content.AppDir, content.StateFile)
	cfg, err := config.Load(cfgPath)
	if err != nil {
		t.Fatal(err)
	}
	clk := newClock()
	s := New(Options{
		Config:      cfg,
		Clock:       clk,
		RNG:         random.NewRNG(42),
		SaveConfig:  func(c config.Config) error { return config.Save(cfgPath, c) },
		SaveContent: func(st content.State) error { return content.SaveState(statePath, st) },
	})
	defer s.Close()
	rec := &recorder{}
	s.Subscribe(rec)

	dir := imageFolder(t)
	skipped, err := s.LoadFolder(dir)
	if err != nil || len(skipped) != 1 {
		t.Fatalf("LoadFolder: skipped %v, err %v", skipped, err)
	}
	st := s.State()
	if len(st.Items) != 12 || st.LastFolder != dir || st.Loading {
		t.Fatalf("items %d, folder %q, loading %v", len(st.Items), st.LastFolder, st.Loading)
	}
	if st.Items[7].Name != "h" || st.Items[7].Width != 1600 || st.Items[8].Name != "i" {
		t.Errorf("order or size: %+v %+v", st.Items[7], st.Items[8])
	}
	if !rec.states[0].Loading || rec.last().Loading {
		t.Error("loading flag not reported")
	}
	if ls, err := content.LoadState(statePath); err != nil || ls.LastFolder != dir {
		t.Errorf("saved state %+v, %v", ls, err)
	}
	// Default mode is RandomOnScreen: present cells are distinct.
	seen := map[int]bool{}
	for _, id := range present(st) {
		if id == 0 || seen[id] {
			t.Fatalf("present %v", present(st))
		}
		seen[id] = true
	}

	for range 3 {
		st = spinToEnd(t, s, clk)
		if st.Winner == nil || st.Winner.Item == 0 {
			t.Fatalf("Winner = %+v", st.Winner)
		}
	}
	e, ok := s.DeleteWinner()
	if !ok || len(s.State().Items) != 11 {
		t.Fatalf("DeleteWinner = %+v, %v", e, ok)
	}

	c := s.State().Config
	c.RandomMode = config.RandomList
	c.CellGap = 20
	s.UpdateConfig(c)
	if disk, _ := config.Load(cfgPath); disk.CellGap == 20 {
		t.Error("config saved without Save")
	}
	if err := s.SaveConfig(); err != nil {
		t.Fatal(err)
	}
	disk, err := config.Load(cfgPath)
	if err != nil || disk.RandomMode != config.RandomList || disk.CellGap != 20 {
		t.Errorf("saved config: mode %d gap %v, %v", disk.RandomMode, disk.CellGap, err)
	}
	st = spinToEnd(t, s, clk)
	if st.Winner == nil || st.Winner.Item == 0 {
		t.Errorf("Winner after config = %+v", st.Winner)
	}

	// A single file replaces the list.
	if err := s.LoadFile(filepath.Join(dir, "i.jpg")); err != nil {
		t.Fatal(err)
	}
	st = s.State()
	if len(st.Items) != 1 || st.Items[0].Name != "i" {
		t.Errorf("items = %+v", st.Items)
	}
	for _, id := range present(st) {
		if id != st.Items[0].ID {
			t.Errorf("present %v, want all %d", present(st), st.Items[0].ID)
		}
	}
	// A cancelled picker clears the list.
	s.Clear()
	if st = s.State(); len(st.Items) != 0 || st.LastFolder != dir {
		t.Errorf("after Clear: %d items, folder %q", len(st.Items), st.LastFolder)
	}
}

func TestIntegrationConcurrentLoads(t *testing.T) {
	dir := imageFolder(t)
	s := New(Options{Config: config.Default(), RNG: random.NewRNG(1)})
	defer s.Close()
	var wg sync.WaitGroup
	var mu sync.Mutex
	ok, busy := 0, 0
	for range 6 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := s.LoadFolder(dir)
			mu.Lock()
			defer mu.Unlock()
			switch {
			case err == nil:
				ok++
			case errors.Is(err, ErrBusy):
				busy++
			default:
				t.Error(err)
			}
		}()
		wg.Add(1)
		go func() {
			defer wg.Done()
			s.Spin()
			s.State()
		}()
	}
	wg.Wait()
	if ok == 0 || ok+busy != 6 {
		t.Errorf("ok %d busy %d", ok, busy)
	}
	if n := len(s.State().Items); n != 12 {
		t.Errorf("items = %d", n)
	}
}

func TestIntegrationSystemClock(t *testing.T) {
	// Empty list, top speed, no rolling time: the plan is a short decelerate.
	c := config.Default()
	c.Acceleration = 0
	c.EvenMoveTimer = 0
	c.MoveSpeed = 100
	c.Deceleration = 9999
	s := New(Options{Config: c})
	defer s.Close()
	done := make(chan State, 4)
	s.Subscribe(Func(func(st State) {
		if !st.Spinning {
			done <- st
		}
	}))
	s.Spin()
	select {
	case st := <-done:
		if st.Winner != nil || st.Strip.Offset <= 0 {
			t.Errorf("end state: winner %+v offset %v", st.Winner, st.Strip.Offset)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("spin did not end")
	}
}

// Auto-roll on a loaded folder: a count-down with a period rolls at
// each period and at zero; each roll ends with a winner; the timer then
// stops. Timer values are not saved with the config.
func TestIntegrationAutoRoll(t *testing.T) {
	home := t.TempDir()
	cfgPath := filepath.Join(home, config.AppDir, config.FileName)
	clk := newClock()
	s := New(Options{
		Config:     config.Default(),
		Clock:      clk,
		RNG:        random.NewRNG(7),
		SaveConfig: func(c config.Config) error { return config.Save(cfgPath, c) },
	})
	defer s.Close()
	if _, err := s.LoadFolder(imageFolder(t)); err != nil {
		t.Fatal(err)
	}
	rec := &recorder{}
	s.Subscribe(rec)

	s.TimerSwitchDirection()
	s.SetTimerClock(autoroll.Fields{0, 0, 0, 60})
	s.SetTimerPeriod(autoroll.Fields{0, 0, 0, 20})
	s.TimerToggle()
	clk.Advance(60 * time.Second)
	// Rolls at 40, 20 and 0 s left; let the last one end.
	clk.AdvanceSec(30)
	if n := spins(rec); n != 3 {
		t.Errorf("%d spins, want 3", n)
	}
	st := s.State()
	if st.AutoRoll.Running || st.AutoRoll.Event != autoroll.Ended || st.Winner == nil || st.Spinning {
		t.Errorf("after the count-down: %+v, winner %+v", st.AutoRoll, st.Winner)
	}
	if err := s.SaveConfig(); err != nil {
		t.Fatal(err)
	}
	if b, err := os.ReadFile(cfgPath); err == nil && strings.Contains(string(b), "autoRoll") {
		t.Error("timer values saved with the config")
	}
	checkInvariants(t, st)
}
