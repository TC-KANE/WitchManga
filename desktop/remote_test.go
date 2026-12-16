package main

import (
	"net/netip"
	"net/url"
	"testing"
)

func TestRemote(t *testing.T) {
	for raw, allowed := range map[string]bool{
		"https://api.mangadex.org/manga":                                         true,
		"https://example.mangadex.network/data/a":                                true,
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
