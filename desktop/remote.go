package main

import (
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

func allowedURL(u *url.URL) bool {
	if u == nil || u.Scheme != "https" || u.User != nil || u.Host == "" || u.Port() != "" {
		return false
	}
	switch u.Host {
	case "olympusxyz.com", "img.imolbl1.site", "api.mangadex.org", "uploads.mangadex.org", "www.peppercarrot.com":
		return true
	case "www.webtoons.com":
		return strings.HasSuffix(u.Path, "/rss")
	case "raw.githubusercontent.com":
		return u.Path == "/TC-KANE/WitchManga/main/sources.json"
	}
	return strings.HasSuffix(u.Host, ".mangadex.network")
}

var sourceClient = &http.Client{Timeout: 26 * time.Second, CheckRedirect: func(r *http.Request, via []*http.Request) error { return http.ErrUseLastResponse }}

func remote(w http.ResponseWriter, r *http.Request) {
	u, err := url.Parse(r.URL.Query().Get("url"))
	if err != nil || !allowedURL(u) || r.Method != "GET" || r.Header.Get("Sec-Fetch-Site") != "same-origin" {
		http.NotFound(w, r)
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), "GET", u.String(), nil)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	req.Header.Set("User-Agent", "WitchManga/0.1 (contacto@covenantdevs.com)")
	res, err := sourceClient.Do(req)
	if err != nil {
		http.Error(w, "Unavailable", 502)
		return
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		http.Error(w, "Unavailable", 502)
		return
	}
	mime := res.Header.Get("Content-Type")
	if !strings.HasPrefix(mime, "image/") || strings.Contains(mime, "svg") {
		mime = "text/plain; charset=utf-8"
	}
	w.Header().Set("Content-Type", mime)
	io.Copy(w, io.LimitReader(res.Body, 32<<20))
}
