package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"rulka_wails/internal/overlay"
)

type target struct{}

func (target) Add(a, b int) int              { return a + b }
func (target) Pair(s string) (string, error) { return s + s, nil }
func (target) Fail() (int, error)            { return 7, errors.New("boom") }
func (target) Nothing()                      {}

func raw(vs ...string) []json.RawMessage {
	out := make([]json.RawMessage, len(vs))
	for i, v := range vs {
		out[i] = json.RawMessage(v)
	}
	return out
}

func TestCall(t *testing.T) {
	if v, err := call(target{}, "Add", raw("2", "3")); err != nil || v != 5 {
		t.Fatalf("Add = %v, %v", v, err)
	}
	if v, err := call(target{}, "Pair", raw(`"ab"`)); err != nil || v != "abab" {
		t.Fatalf("Pair = %v, %v", v, err)
	}
	if _, err := call(target{}, "Fail", nil); err == nil || err.Error() != "boom" {
		t.Fatalf("Fail err = %v", err)
	}
	if v, err := call(target{}, "Nothing", nil); err != nil || v != nil {
		t.Fatalf("Nothing = %v, %v", v, err)
	}
	if _, err := call(target{}, "Missing", nil); !errors.Is(err, errNoMethod) {
		t.Fatalf("Missing err = %v", err)
	}
	if _, err := call(target{}, "Add", raw("1")); err == nil {
		t.Fatal("Add with one arg: no error")
	}
	if _, err := call(target{}, "Add", raw("1", `"x"`)); err == nil {
		t.Fatal("Add with a string: no error")
	}
}

type client struct {
	t    *testing.T
	base string
}

func (c client) do(method, path, body string) *http.Response {
	c.t.Helper()
	req, err := http.NewRequest(method, c.base+path, strings.NewReader(body))
	if err != nil {
		c.t.Fatal(err)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		c.t.Fatal(err)
	}
	return res
}

func (c client) json(method, path, body string, v any) {
	c.t.Helper()
	res := c.do(method, path, body)
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		c.t.Fatalf("%s %s: %s", method, path, res.Status)
	}
	if err := json.NewDecoder(res.Body).Decode(v); err != nil {
		c.t.Fatal(err)
	}
}

// The app flow through the bridge: load, events, images, overlay on, delete.
func TestBridgeSession(t *testing.T) {
	page := fstest.MapFS{overlay.PageFile: {Data: []byte("<title>OBS</title>")}}
	br := newBridge(t.TempDir(), page, 4)
	defer br.closeAll()
	ts := httptest.NewServer(br.Handler())
	defer ts.Close()
	c := client{t, ts.URL}

	var sess struct {
		ID          string `json:"id"`
		Folder      string `json:"folder"`
		OverlayPort int    `json:"overlayPort"`
	}
	c.json("POST", "/session", "", &sess)
	if sess.ID == "" || sess.Folder == "" || !overlay.ValidPort(sess.OverlayPort) {
		t.Fatalf("session = %+v", sess)
	}
	s := "/s/" + sess.ID

	// Events: the stream is open before the call.
	ev := c.do("GET", s+"/events", "")
	defer ev.Body.Close()
	if ev.Header.Get("Access-Control-Allow-Origin") != "*" {
		t.Fatal("no CORS header")
	}
	events := make(chan Event, 64)
	go func() {
		sc := bufio.NewScanner(ev.Body)
		sc.Buffer(make([]byte, 1<<20), 1<<20)
		for sc.Scan() {
			if d, ok := strings.CutPrefix(sc.Text(), "data: "); ok {
				var e Event
				if json.Unmarshal([]byte(d), &e) == nil {
					events <- e
				}
			}
		}
	}()

	var load reply
	c.json("POST", s+"/call/Roulette/OpenFolder", "[]", &load)
	if load.Error != "" {
		t.Fatal(load.Error)
	}
	var st struct {
		Result struct {
			Items      []struct{ ID int } `json:"items"`
			LastFolder string             `json:"lastFolder"`
		} `json:"result"`
	}
	c.json("POST", s+"/call/Roulette/State", "", &st)
	if len(st.Result.Items) != 4 || st.Result.LastFolder != sess.Folder {
		t.Fatalf("state after load = %+v", st.Result)
	}
	waitEvent(t, events, "roulette:state")

	img := c.do("GET", fmt.Sprintf("%s/img/%d", s, st.Result.Items[0].ID), "")
	img.Body.Close()
	if img.StatusCode != http.StatusOK || img.Header.Get("Content-Type") != "image/png" {
		t.Fatalf("img: %s %s", img.Status, img.Header.Get("Content-Type"))
	}

	// Settings.Save with the overlay on: the server runs on the port.
	var form struct {
		Result map[string]any `json:"result"`
	}
	c.json("POST", s+"/call/Settings/Get", "", &form)
	form.Result["overlay"] = map[string]any{"enabled": true, "port": sess.OverlayPort}
	body, _ := json.Marshal([]any{form.Result})
	var saved reply
	c.json("POST", s+"/call/Settings/Save", string(body), &saved)
	if saved.Error != "" {
		t.Fatal(saved.Error)
	}
	waitEvent(t, events, "overlay:status")
	pg, err := http.Get(fmt.Sprintf("http://127.0.0.1:%d/", sess.OverlayPort))
	if err != nil {
		t.Fatal(err)
	}
	pg.Body.Close()
	if pg.StatusCode != http.StatusOK {
		t.Fatalf("overlay page: %s", pg.Status)
	}

	// A bad port: the promise rejects with Go's text.
	form.Result["overlay"] = map[string]any{"enabled": true, "port": 1}
	body, _ = json.Marshal([]any{form.Result})
	var bad reply
	c.json("POST", s+"/call/Settings/Save", string(body), &bad)
	if !strings.Contains(bad.Error, "outside") {
		t.Fatalf("bad port error = %q", bad.Error)
	}

	for _, p := range []string{s + "/call/Nope/State", s + "/call/Roulette/Nope", "/s/99/call/Roulette/State"} {
		res := c.do("POST", p, "")
		res.Body.Close()
		if res.StatusCode != http.StatusNotFound {
			t.Fatalf("%s: %s", p, res.Status)
		}
	}
	opt := c.do("OPTIONS", s+"/call/Roulette/State", "")
	opt.Body.Close()
	if opt.StatusCode != http.StatusNoContent {
		t.Fatalf("OPTIONS: %s", opt.Status)
	}

	del := c.do("DELETE", "/session/"+sess.ID, "")
	del.Body.Close()
	if _, ok := br.get(sess.ID); ok {
		t.Fatal("session kept after DELETE")
	}
	if _, err := http.Get(fmt.Sprintf("http://127.0.0.1:%d/", sess.OverlayPort)); err == nil {
		t.Fatal("overlay still up after DELETE")
	}
}

func waitEvent(t *testing.T, events <-chan Event, name string) {
	t.Helper()
	deadline := time.After(5 * time.Second)
	for {
		select {
		case e := <-events:
			if e.Name == name {
				return
			}
		case <-deadline:
			t.Fatalf("no %s event", name)
		}
	}
}
