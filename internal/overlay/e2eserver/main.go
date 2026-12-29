// Command e2eserver runs the real overlay server for the Playwright
// tests frontend/e2e/overlay-server.spec.ts (P4.4) and flow.spec.ts
// (P5.1). It is a test tool, not part of the app.
//
// It loads generated images into a roulette service, serves the built
// page (frontend/dist) on -port, and a control API on -control:
//
//	GET  /state  the full roulette.State as JSON
//	POST /spin   Roulette.Roll; answers the new state
//	POST /rotate?deg=N  startRotation N; answers the new state
//
// With -bridge, a third listener serves app sessions for the app
// window under vite dev (bridge.go).
//
// The control API and the bridge are on their own listeners; the
// overlay server keeps its read-only routes (ADR 015 §8.1).
package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"syscall"

	"rulka_wails/internal/config"
	"rulka_wails/internal/media"
	"rulka_wails/internal/overlay"
	"rulka_wails/internal/random"
	"rulka_wails/internal/roulette"
)

func main() {
	dist := flag.String("dist", "frontend/dist", "frontend build folder")
	port := flag.Int("port", 47470, "overlay port")
	control := flag.Int("control", 47471, "control API port")
	images := flag.Int("images", 10, "number of test images")
	bridgePort := flag.Int("bridge", 0, "app bridge port; 0: off")
	flag.Parse()
	if err := run(*dist, *port, *control, *bridgePort, *images); err != nil {
		log.Fatal(err)
	}
}

func run(dist string, port, control, bridgePort, n int) error {
	if _, err := os.Stat(filepath.Join(dist, overlay.PageFile)); err != nil {
		return fmt.Errorf("no built page, run npm run build: %w", err)
	}
	dir, err := os.MkdirTemp("", "rulka-e2e-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(dir)
	if err := writeImages(dir, n); err != nil {
		return err
	}

	svc := roulette.New(roulette.Options{Config: fastConfig(), RNG: random.NewRNG(1)})
	defer svc.Close()
	if _, err := svc.LoadFolder(dir); err != nil {
		return err
	}
	imgs := media.Handler(func(id int) (string, bool) {
		e, ok := svc.Entry(id)
		return e.Path, ok
	})
	srv := overlay.New(overlay.Options{
		Host:   "127.0.0.1",
		Port:   port,
		Images: imgs,
		Page:   os.DirFS(dist),
		Source: svc,
		Logf:   log.Printf,
	})
	if err := srv.Start(); err != nil {
		return err
	}
	defer srv.Stop()

	// The bridge listens before the control API: Playwright waits on /state.
	if bridgePort != 0 {
		bln, err := net.Listen("tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(bridgePort)))
		if err != nil {
			return err
		}
		br := newBridge(dir, os.DirFS(dist), n)
		defer br.closeAll()
		bsrv := &http.Server{Handler: br.Handler()}
		go bsrv.Serve(bln)
		defer bsrv.Close()
		log.Printf("bridge http://%s", bln.Addr())
	}

	ln, err := net.Listen("tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(control)))
	if err != nil {
		return err
	}
	api := &http.Server{Handler: controlAPI(svc)}
	go api.Serve(ln)
	log.Printf("overlay %s, control http://%s", srv.Status().URL, ln.Addr())

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	<-ctx.Done()
	return api.Shutdown(context.Background())
}

// fastConfig is the default config with a spin of about two seconds.
func fastConfig() config.Config {
	c := config.Default()
	c.MoveSpeed = 3000
	c.Acceleration = 9999
	c.EvenMoveTimer = 0.3
	c.Deceleration = 3000
	return c
}

func controlAPI(svc *roulette.Service) http.Handler {
	mux := http.NewServeMux()
	reply := func(w http.ResponseWriter) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		json.NewEncoder(w).Encode(svc.State())
	}
	mux.HandleFunc("GET /state", func(w http.ResponseWriter, _ *http.Request) { reply(w) })
	mux.HandleFunc("POST /spin", func(w http.ResponseWriter, _ *http.Request) {
		svc.Spin()
		reply(w)
	})
	mux.HandleFunc("POST /rotate", func(w http.ResponseWriter, r *http.Request) {
		deg, err := strconv.ParseFloat(r.URL.Query().Get("deg"), 64)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		c := svc.State().Config
		c.StartRotation = deg
		svc.ApplyConfig(c)
		reply(w)
	})
	return mux
}

// writeImages writes n PNGs of alternating sizes and distinct colors.
func writeImages(dir string, n int) error {
	for i := 1; i <= n; i++ {
		w, h := 600, 400
		if i%2 == 0 {
			w, h = 300, 450
		}
		img := image.NewRGBA(image.Rect(0, 0, w, h))
		c := color.RGBA{R: uint8(37 * i), G: uint8(255 - 23*i), B: uint8(91 * i), A: 255}
		for y := 0; y < h; y++ {
			for x := 0; x < w; x++ {
				if x < 12 || y < 12 || x >= w-12 || y >= h-12 {
					img.Set(x, y, color.Black)
				} else {
					img.Set(x, y, c)
				}
			}
		}
		f, err := os.Create(filepath.Join(dir, fmt.Sprintf("img%02d.png", i)))
		if err != nil {
			return err
		}
		err = png.Encode(f, img)
		if cerr := f.Close(); err == nil {
			err = cerr
		}
		if err != nil {
			return err
		}
	}
	return nil
}
