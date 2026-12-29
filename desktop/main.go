//go:build windows

package main

import (
	"crypto/rand"
 "context"
 "os/exec"
 "strings"
 "syscall"
	_ "embed"
	"encoding/hex"
	webview "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"time"
)

//go:embed WitchManga.html
var page []byte

//go:embed notices.txt
var notices []byte

func alert(text string) {
	title, _ := windows.UTF16PtrFromString("WitchManga")
	message, _ := windows.UTF16PtrFromString(text)
	windows.MessageBox(0, message, title, 0x30)
}

// Resolve the default route without sending packets.
func wifiRoute() bool {
	var row windows.MibIfRow
	dst := &windows.SockaddrInet4{Addr: [4]byte{1, 1, 1, 1}}
	return windows.GetBestInterfaceEx(dst, &row.Index) == nil && windows.GetIfEntry(&row) == nil && row.Type == 71
}

func main() {
	runtime.LockOSThread()
	root := os.Getenv("LOCALAPPDATA")
	if root == "" {
		alert("No se encontró la carpeta local del usuario.")
		return
	}
	const address = "127.0.0.1:47863"
	ln, err := net.Listen("tcp4", address)
	if err != nil {
		alert("WitchManga ya está abierto o el puerto local está ocupado.")
		return
	}
	defer ln.Close()
	var key [32]byte
	if _, err := rand.Read(key[:]); err != nil {
		return
	}
	secret := hex.EncodeToString(key[:])
	server := http.Server{ReadHeaderTimeout: 5 * time.Second, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != address {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		if r.URL.Path == "/updates" && r.Method == "POST" && r.Header.Get("X-Reader") == secret && r.Header.Get("Origin") == "http://"+address {
			href, _ := windows.UTF16PtrFromString("https://github.com/TC-KANE/WitchManga/releases/latest")
			if windows.ShellExecute(0, nil, href, nil, nil, 1) != nil {
				w.WriteHeader(500)
				return
			}
			w.WriteHeader(204)
			return
		}
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("X-Content-Type-Options", "nosniff")
        if r.URL.Path == "/kotatsu" {
            if r.Method != "GET" || r.Header.Get("X-Reader") != secret {
                http.NotFound(w,r); return
            }
            payload := r.URL.Query().Get("payload")
            if len(payload) == 0 || len(payload) > 20000 { http.Error(w,"Invalid request",400); return }
            root, err := os.Executable()
            if err != nil { http.Error(w,"Engine unavailable",503); return }
            root = filepath.Dir(root)
            ctx, cancel := context.WithTimeout(r.Context(), 42*time.Second)
            defer cancel()
            cmd := exec.CommandContext(ctx, filepath.Join(root,"runtime","bin","java.exe"), "-cp", filepath.Join(root,"engine","lib","*"), "com.covenantdevs.witchmanga.engine.MainKt")
            cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow:true}
            cmd.Stdin = strings.NewReader(payload+"\n")
            data, err := cmd.Output()
            if err != nil || len(data)>8*1024*1024 { http.Error(w,"Engine unavailable",503); return }
            w.Header().Set("Content-Type","application/json")
            w.Write(data); return
        }
		if r.URL.Path == "/remote" || r.URL.Path == "/web" {
			remote(w, r)
			return
		}
		if r.URL.Path == "/wifi" && r.Method == "GET" && r.Header.Get("X-Reader") == secret {
			if wifiRoute() {
				w.Write([]byte("wifi"))
			} else {
				w.Write([]byte("other"))
			}
			return
		}
		if r.URL.Path == "/visit" && r.Method == "POST" && r.Header.Get("X-Reader") == secret && r.Header.Get("Origin") == "http://"+address {
			u, err := url.Parse(r.URL.Query().Get("url"))
			if err != nil || u.Scheme != "https" || u.Host == "" || u.User != nil {
				http.NotFound(w, r)
				return
			}
			href, err := windows.UTF16PtrFromString(u.String())
			if err != nil || windows.ShellExecute(0, nil, href, nil, nil, 1) != nil {
				http.Error(w, "Unavailable", 500)
			}
			return
		}
		if r.Method != "GET" {
			http.NotFound(w, r)
			return
		}
		switch r.URL.Path {
		case "/":
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Write(page)
		case "/licenses":
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			w.Write(notices)
		default:
			http.NotFound(w, r)
		}
	})}
	go server.Serve(ln)
	defer server.Close()
	win := webview.NewWithOptions(webview.WebViewOptions{DataPath: filepath.Join(root, "THE COVENANT", "WitchManga", "Profile"), AutoFocus: true, WindowOptions: webview.WindowOptions{Title: "WitchManga", IconId: 1, Width: 1050, Height: 760, Center: true}})
	if win == nil {
		alert("Instalá Microsoft Edge WebView2 Runtime para abrir WitchManga.")
		return
	}
	defer win.Destroy()
	win.SetSize(340, 420, webview.HintMin)
	win.Init("if(window===top && location.origin==='http://" + address + "'){window.readerScanKey='" + secret + "'}")
	win.Navigate("http://" + address + "/")
	win.Run()
}
