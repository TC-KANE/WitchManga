package main

import (
	"net/http"
	"net/netip"
	"net/url"
	"testing"
)

func TestRemote(t *testing.T) {
	for raw, allowed := range map[string]bool{
		"https://api.mangadex.org/manga":                                         false,
		"https://example.mangadex.network/data/a":                                false,
		"https://example.mangadex.network.evil.invalid/data":                     false,
		"http://api.mangadex.org/manga":                                          false,
		"https://api.mangadex.org@localhost/":                                    false,
		"https://127.0.0.1/":                                                     false,
		"https://www.webtoons.com/en/example/rss?title_no=200":                   true,
		"https://www.webtoons.com/en/example/viewer":                             false,
		"https://raw.githubusercontent.com/TC-KANE/WitchManga/main/sources.json": true,
		"https://raw.githubusercontent.com/other":                                false,
	} {
		u, err := url.Parse(raw)
		if err != nil || allowedURL(u) != allowed {
			t.Fatal(raw)
		}
	}
}
func TestWeb(t *testing.T) {
	for s, want := range map[string]bool{"https://reader.example/serie": true, "http://reader.example/": false, "https://127.0.0.1": false, "https://name@reader.example/": false, "https://reader.example:42/": false, "https://printer.local": false} {
		u, _ := url.Parse(s)
		if publicWeb(u) != want {
			t.Fatal(s)
		}
	}
	for _, s := range []string{"::1", "::ffff:192.168.1.1", "127.0.0.1", "10.0.0.1", "169.254.169.254", "100.72.2.1", "fc00::a"} {
		if routable(netip.MustParseAddr(s)) {
			t.Fatal(s)
		}
	}
}

func TestRedirects(t *testing.T) {
	for _, tc := range []struct {
		client *http.Client
		dest   string
		hops   int
		allow  bool
	}{
		{webClient, "https://cdn.example.org/p.jpg", 3, true},
		{webClient, "https://cdn.example.org/p.jpg", 4, false},
		{webClient, "http://cdn.example.org/p.jpg", 1, false},
		{webClient, "https://127.0.0.1/p.jpg", 1, false},
		{sourceClient, "https://cdn.example.org/p.jpg", 1, false},
		{sourceClient, "https://uploads.mangadex.org/p.jpg", 1, false},
	} {
		r, _ := http.NewRequest("GET", tc.dest, nil)
		r.Header.Set("Referer", "https://original.example/")
		if (tc.client.CheckRedirect(r, make([]*http.Request, tc.hops)) == nil) != tc.allow || tc.allow && r.Referer() != "" {
			t.Fatal(tc.dest, tc.hops)
		}
	}
}
