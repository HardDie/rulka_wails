package update

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync/atomic"
	"time"
)

const (
	// DefaultAPI is GitHub's REST API.
	DefaultAPI = "https://api.github.com"
	// DefaultWeb is GitHub's site; it has no API rate limit.
	DefaultWeb = "https://github.com"
	// DefaultRepo is where releases are published.
	DefaultRepo = "HardDie/rulka_wails"
	// UserAgent is sent on every request; it names no user.
	UserAgent = "Rulka-updater"
	// DefaultTimeout bounds the release query and SHA256SUMS.
	DefaultTimeout = 15 * time.Second
	// DefaultStall aborts a download that gets no bytes for this long.
	DefaultStall = 30 * time.Second
)

// Release is the part of GitHub's release JSON the updater reads.
type Release struct {
	Tag    string  `json:"tag_name"`
	URL    string  `json:"html_url"`
	Assets []Asset `json:"assets"`
}

// Asset is one file of a release.
type Asset struct {
	Name string `json:"name"`
	URL  string `json:"browser_download_url"`
	Size int64  `json:"size"`
}

// ErrStalled: a download got no bytes for the stall window.
var ErrStalled = errors.New("update: download stalled")

// ErrTooLarge: a response is over its size limit.
var ErrTooLarge = errors.New("update: file too large")

// Client talks to GitHub. The zero value uses the defaults.
type Client struct {
	// API is the API base URL; tests point it at httptest.
	API string
	// Web is the site base URL, asked when the API fails.
	Web string
	// Repo is "owner/name".
	Repo string
	// HTTP is the client; nil uses one with header timeouts.
	HTTP *http.Client
	// Timeout bounds small requests.
	Timeout time.Duration
	// Stall is the download stall window.
	Stall time.Duration
}

var defaultHTTP = &http.Client{Transport: func() http.RoundTripper {
	t := http.DefaultTransport.(*http.Transport).Clone()
	t.ResponseHeaderTimeout = 30 * time.Second
	return t
}()}

func (c *Client) http() *http.Client {
	if c.HTTP != nil {
		return c.HTTP
	}
	return defaultHTTP
}

func or[T comparable](v, def T) T {
	var zero T
	if v == zero {
		return def
	}
	return v
}

func (c *Client) get(ctx context.Context, url, accept string) (*http.Response, error) {
	return c.do(ctx, http.MethodGet, url, accept)
}

func (c *Client) do(ctx context.Context, method, url, accept string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, method, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", UserAgent)
	if accept != "" {
		req.Header.Set("Accept", accept)
	}
	res, err := c.http().Do(req)
	if err != nil {
		return nil, err
	}
	if res.StatusCode != http.StatusOK {
		res.Body.Close()
		return nil, fmt.Errorf("update: %s %s: HTTP %d", method, url, res.StatusCode)
	}
	return res, nil
}

// Fetch reads a small file of at most limit bytes.
func (c *Client) Fetch(ctx context.Context, url string, limit int64) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, or(c.Timeout, DefaultTimeout))
	defer cancel()
	res, err := c.get(ctx, url, "")
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	b, err := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if err != nil {
		return nil, err
	}
	if int64(len(b)) > limit {
		return nil, fmt.Errorf("%w: %s", ErrTooLarge, url)
	}
	return b, nil
}

// Latest is the repo's latest release; GitHub skips drafts and pre-releases.
func (c *Client) Latest(ctx context.Context) (Release, error) {
	url := strings.TrimRight(or(c.API, DefaultAPI), "/") + "/repos/" + or(c.Repo, DefaultRepo) + "/releases/latest"
	ctx, cancel := context.WithTimeout(ctx, or(c.Timeout, DefaultTimeout))
	defer cancel()
	res, err := c.get(ctx, url, "application/vnd.github+json")
	if err != nil {
		return Release{}, err
	}
	defer res.Body.Close()
	var rel Release
	if err := json.NewDecoder(io.LimitReader(res.Body, 4<<20)).Decode(&rel); err != nil {
		return Release{}, fmt.Errorf("update: release JSON: %w", err)
	}
	return rel, nil
}

const (
	tagPath      = "/releases/tag/"
	downloadPath = "/releases/download/"
)

// LatestWeb finds the latest release without the API: the site's
// releases/latest redirects to releases/tag/<tag>.
// The page lists no files, so Assets is empty; see WebAsset.
func (c *Client) LatestWeb(ctx context.Context) (Release, error) {
	url := strings.TrimRight(or(c.Web, DefaultWeb), "/") + "/" + or(c.Repo, DefaultRepo) + "/releases/latest"
	ctx, cancel := context.WithTimeout(ctx, or(c.Timeout, DefaultTimeout))
	defer cancel()
	res, err := c.do(ctx, http.MethodHead, url, "")
	if err != nil {
		return Release{}, err
	}
	res.Body.Close()
	page := res.Request.URL // after the redirects
	_, tag, ok := strings.Cut(page.Path, tagPath)
	if !ok || tag == "" {
		return Release{}, fmt.Errorf("update: %s leads to no release: %s", url, page)
	}
	return Release{Tag: tag, URL: page.String()}, nil
}

// WebAsset is the file called name of a LatestWeb release, by GitHub's
// URL scheme. Nothing is asked: a missing file fails its download.
func (r Release) WebAsset(name string) Asset {
	return Asset{Name: name, URL: strings.Replace(r.URL, tagPath, downloadPath, 1) + "/" + name}
}

// Download streams url into w, at most limit bytes.
// progress, if set, gets bytes done and the total (-1 if unknown):
// first with 0, then after each write.
// ctx cancels it; no bytes for the stall window give ErrStalled.
func (c *Client) Download(ctx context.Context, url string, w io.Writer, limit int64, progress func(done, total int64)) (n int64, err error) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	stall := or(c.Stall, DefaultStall)
	var stalled atomic.Bool
	timer := time.AfterFunc(stall, func() {
		stalled.Store(true)
		cancel()
	})
	defer timer.Stop()
	defer func() {
		if err != nil && stalled.Load() {
			err = ErrStalled
		}
	}()
	res, err := c.get(ctx, url, "application/octet-stream")
	if err != nil {
		return 0, err
	}
	defer res.Body.Close()
	total := res.ContentLength
	if total > limit {
		return 0, fmt.Errorf("%w: %d bytes", ErrTooLarge, total)
	}
	if progress == nil {
		progress = func(int64, int64) {}
	}
	progress(0, total)
	buf := make([]byte, 64<<10)
	for {
		k, rerr := res.Body.Read(buf)
		if k > 0 {
			timer.Reset(stall)
			if n+int64(k) > limit {
				return n, fmt.Errorf("%w: over %d bytes", ErrTooLarge, limit)
			}
			if _, werr := w.Write(buf[:k]); werr != nil {
				return n, werr
			}
			n += int64(k)
			progress(n, total)
		}
		if rerr == io.EOF {
			if total >= 0 && n != total {
				return n, fmt.Errorf("update: got %d of %d bytes", n, total)
			}
			return n, nil
		}
		if rerr != nil {
			return n, rerr
		}
	}
}
