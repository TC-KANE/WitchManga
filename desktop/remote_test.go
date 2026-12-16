package main

import (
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
