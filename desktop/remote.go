package main

import (
	"context"
 "bytes"
	"errors"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"regexp"
	"strings"
	"time"
)

func allowedURL(u *url.URL) bool {
	if u == nil || u.Scheme != "https" || u.User != nil || u.Host == "" || u.Port() != "" {
		return false
	}
	switch u.Host {
	case "olympusxyz.com", "img.imolbl1.site", "www.peppercarrot.com":
		return true
	case "www.webtoons.com":
		return strings.HasSuffix(u.Path, "/rss")
	case "raw.githubusercontent.com":
		return u.Path == "/TC-KANE/WitchManga/main/sources.json"
	}
	return false
}

func redirects(valid func(*url.URL) bool) func(*http.Request, []*http.Request) error {
	return func(r *http.Request, via []*http.Request) error {
		if len(via) > 3 || !valid(r.URL) {
			return http.ErrUseLastResponse
		}
		r.Header.Del("Referer")
		return nil
	}
}

var sourceClient = &http.Client{Timeout: 26 * time.Second, CheckRedirect: redirects(allowedURL)}

// Read the actual raster magic, never reinterpret HTML or script as an image.
func rasterType(b []byte) string {
 if len(b)<12 { return "" }
 switch {
 case bytes.HasPrefix(b,[]byte{255,216,255}): return "image/jpeg"
 case bytes.HasPrefix(b,[]byte{137,80,78,71,13,10,26,10}): return "image/png"
 case bytes.HasPrefix(b,[]byte("GIF87a"))||bytes.HasPrefix(b,[]byte("GIF89a")): return "image/gif"
 case string(b[:4])=="RIFF"&&string(b[8:12])=="WEBP": return "image/webp"
 case string(b[4:8])=="ftyp"&&(string(b[8:12])=="avif"||string(b[8:12])=="avis"): return "image/avif"
 case bytes.HasPrefix(b,[]byte("BM")): return "image/bmp"
 }
 return ""
}

func remote(w http.ResponseWriter, r *http.Request) {
	u, err := url.Parse(r.URL.Query().Get("url"))
	web := r.URL.Path == "/web"
	image := r.URL.Query().Get("image") == "1"
	if err != nil || (web && !publicWeb(u)) || (!web && !allowedURL(u)) || r.Method != "GET" || r.Header.Get("Sec-Fetch-Site") != "same-origin" {
		http.NotFound(w, r)
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), "GET", u.String(), nil)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	req.Header.Set("User-Agent", "WitchManga/2.2.10 (contacto@covenantdevs.com)")
	if u.Host == "api.manhwaweb.com" { req.Header.Set("Accept", "application/json") }
	if image {
		req.Header.Set("Accept", "image/avif,image/webp,image/png,image/jpeg,image/gif,image/bmp,*/*;q=0.1")
	}
	client := sourceClient
	if web {
		client = webClient
	}
	res, err := client.Do(req)
	if err != nil {
		http.Error(w, "Unavailable", 502)
		return
	}
	defer res.Body.Close()
	if res.StatusCode >= 400 && res.StatusCode <= 599 {
		http.Error(w, "Unavailable", res.StatusCode)
		return
	}
	if res.StatusCode != 200 {
		http.Error(w, "Unavailable", 502)
		return
	}
	limit := int64(8 << 20)
	if image || strings.HasPrefix(res.Header.Get("Content-Type"), "image/") {
		limit = 32 << 20
	}
	if res.ContentLength > limit {
		http.Error(w, "Response too large", http.StatusRequestEntityTooLarge)
		return
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if err != nil {
		http.Error(w, "Incomplete response", http.StatusBadGateway)
		return
	}
	if int64(len(body)) > limit {
		http.Error(w, "Response too large", http.StatusRequestEntityTooLarge)
		return
	}
	w.Header().Set("X-Reader-URL", res.Request.URL.String())
	mime := res.Header.Get("Content-Type")
	if image {
  mime=rasterType(body)
  if mime=="" { http.Error(w,"Not a raster image",415);return }
 } else if !strings.HasPrefix(mime, "image/") || strings.Contains(mime, "svg") {
		mime = "text/plain; charset=utf-8"
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Type", mime)
	w.Header().Set("Cache-Control", "no-store")
	w.Write(body)
}

var domain = regexp.MustCompile("^[a-z0-9.-]+[.][a-z]{2,}$")

func publicWeb(u *url.URL) bool {
	return u != nil && u.Scheme == "https" && u.User == nil && domain.MatchString(u.Host) && !strings.HasSuffix(u.Host, ".local") && !strings.HasSuffix(u.Host, ".localhost") && len(u.String()) <= 8192
}
func routable(ip netip.Addr) bool {
	ip = ip.Unmap()
	if !ip.IsGlobalUnicast() || ip.IsPrivate() {
		return false
	}
	if ip.Is6() {
		return netip.MustParsePrefix("2000::/3").Contains(ip) && !netip.MustParsePrefix("2002::/16").Contains(ip)
	}
	return !netip.MustParsePrefix("100.64.0.0/10").Contains(ip) && !netip.MustParsePrefix("0.0.0.0/8").Contains(ip) && !netip.MustParsePrefix("198.18.0.0/15").Contains(ip)
}

// Connect to exactly the address checked here. TLS still verifies the original host.
func dialWeb(ctx context.Context, network, address string) (net.Conn, error) {
	host, port, err := net.SplitHostPort(address)
	if err != nil || port != "443" {
		return nil, errors.New("invalid destination")
	}
	ips, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
	if err != nil {
		return nil, err
	}
	for _, ip := range ips {
		if !routable(ip) {
			continue
		}
		d := net.Dialer{Timeout: 6 * time.Second}
		if conn, e := d.DialContext(ctx, network, net.JoinHostPort(ip.String(), port)); e == nil {
			return conn, nil
		}
	}
	return nil, errors.New("unavailable destination")
}

var webClient = &http.Client{Timeout: sourceClient.Timeout, CheckRedirect: redirects(publicWeb), Transport: &http.Transport{DialContext: dialWeb, MaxConnsPerHost: 6, IdleConnTimeout: 30 * time.Second}}
