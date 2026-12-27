// Travel Animator for Windows: starts the studio server hidden and shows its page in a WebView2 window.
// The server (node.exe) belongs to a job object, so it ends with this program, even after a crash.
#include "update.h"
#include "version.h"
#include <dwmapi.h>
#include <wrl.h>
#include <algorithm>
#include <atomic>
#include <memory>
#include <thread>
#include "WebView2.h"
#include "WebView2EnvironmentOptions.h"

using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;

static const COLORREF kPaper = RGB(0xFF, 0xFF, 0xFF), kDarkPaper = RGB(0x1D, 0x1D, 0x20);
static const UINT WM_READY = WM_APP + 1, WM_REALLY_CLOSE = WM_APP + 2, WM_TELL = WM_APP + 3, WM_INSTALL = WM_APP + 4;

static std::wstring g_url;
static fs::path g_home;  // %LOCALAPPDATA%\TravelAnimator: browser profile, log, projects.txt.
static HANDLE g_server = nullptr;
static ComPtr<ICoreWebView2Controller> g_controller;
static ComPtr<ICoreWebView2> g_web;
static bool g_ready = false;
static ULONGLONG g_asked = 0;  // When the page was asked to close; 0 = not asked.
// A checked installer waiting for this window to close; `hold` keeps the file unchangeable until then.
struct Installer { fs::path path; File hold; };
static std::unique_ptr<Installer> g_installer;
static std::atomic<bool> g_working = false, g_cancel = false;

static void Fail(HWND h, const std::wstring& text) {
    MessageBoxW(h, text.c_str(), kTitle, MB_OK | MB_ICONERROR);
    DestroyWindow(h);
}

// Projects: next to the source code when the app sits inside that folder, else the folder chosen in the
// installer, else Documents\Travel Animator.
static fs::path ProjectsFolder(const fs::path& exeDir) {
    fs::path p = exeDir;
    for (int i = 0; i < 5 && p.has_parent_path() && p != p.parent_path(); i++) {
        p = p.parent_path();
        std::error_code e;
        if (fs::exists(p / L"server.js", e) && fs::is_directory(p / L"projects", e)) return p / L"projects";
    }
    std::string chosen;
    if (ReadAll(g_home / L"projects.txt", chosen, 4096) && !chosen.empty()) return Wide(chosen);
    return KnownFolder(FOLDERID_Documents) / kTitle / L"projects";
}

static bool PortFree(int port) {
    SOCKET s = socket(AF_INET, SOCK_STREAM, 0);
    BOOL yes = TRUE;
    setsockopt(s, SOL_SOCKET, SO_EXCLUSIVEADDRUSE, (const char*)&yes, sizeof yes);
    sockaddr_in a{};
    a.sin_family = AF_INET;
    a.sin_port = htons((u_short)port);
    a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    const bool ok = bind(s, (sockaddr*)&a, sizeof a) == 0;
    closesocket(s);
    return ok;
}

static bool Answers(int port) {
    SOCKET s = socket(AF_INET, SOCK_STREAM, 0);
    sockaddr_in a{};
    a.sin_family = AF_INET;
    a.sin_port = htons((u_short)port);
    a.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    const bool ok = connect(s, (sockaddr*)&a, sizeof a) == 0;
    closesocket(s);
    return ok;
}

static bool StartServer(int port, const fs::path& exeDir) {
    const fs::path in = exeDir / L"_internal";
    SetEnvironmentVariableW(L"PORT", std::to_wstring(port).c_str());
    SetEnvironmentVariableW(L"STUDIO_FACES", (in / L"faces.exe").c_str());
    if (!GetEnvironmentVariableW(L"STUDIO_DIR", nullptr, 0))
        SetEnvironmentVariableW(L"STUDIO_DIR", ProjectsFolder(exeDir).c_str());

    SECURITY_ATTRIBUTES sa{ sizeof sa, nullptr, TRUE };
    HANDLE log = CreateFileW((g_home / L"log.txt").c_str(), GENERIC_WRITE, FILE_SHARE_READ, &sa, CREATE_ALWAYS, 0, nullptr);
    STARTUPINFOW si{ sizeof si };
    si.dwFlags = STARTF_USESTDHANDLES;
    si.hStdOutput = si.hStdError = log;
    PROCESS_INFORMATION pi{};
    std::wstring cmd = L"\"" + (in / L"node.exe").wstring() + L"\" server.js";
    const std::wstring app = (in / L"app").wstring();
    // DETACHED_PROCESS: no console at all. CREATE_NO_WINDOW would start a conhost.exe beside it.
    const BOOL ok = CreateProcessW(nullptr, cmd.data(), nullptr, nullptr, TRUE, DETACHED_PROCESS | CREATE_SUSPENDED, nullptr,
                                   app.c_str(), &si, &pi);
    if (log != INVALID_HANDLE_VALUE) CloseHandle(log);
    if (!ok) return false;
    HANDLE job = CreateJobObjectW(nullptr, nullptr);  // Never closed: Windows closes it when this program ends.
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION li{};
    li.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    SetInformationJobObject(job, JobObjectExtendedLimitInformation, &li, sizeof li);
    AssignProcessToJobObject(job, pi.hProcess);
    ResumeThread(pi.hThread);
    CloseHandle(pi.hThread);
    g_server = pi.hProcess;
    return true;
}

static void Fit(HWND h) {
    if (!g_controller) return;
    RECT r;
    GetClientRect(h, &r);
    g_controller->put_Bounds(r);
}

static void OpenOutside(LPCWSTR uri) {
    if (uri && (!wcsncmp(uri, L"https://", 8) || !wcsncmp(uri, L"http://", 7)))
        ShellExecuteW(nullptr, L"open", uri, nullptr, nullptr, SW_SHOWNORMAL);
}

static void Go() {
    if (g_web && g_ready) g_web->Navigate(g_url.c_str());
}

// ───────── updates (update.cpp) ─────────
static void Tell(HWND h, const std::wstring& json) { PostMessageW(h, WM_TELL, 0, (LPARAM) new std::wstring(json)); }
static void Say(HWND h, const wchar_t* state, const std::wstring& more = L"") {
    Tell(h, std::wstring(L"{\"type\":\"update\",\"state\":\"") + state + L"\"" + more + L"}");
}
static void Check(HWND h) {
    if (g_installer || g_working.exchange(true)) return;
    std::thread([h] {
        Update u;
        const Found found = FindUpdate(u);
        g_working = false;
        if (found == Found::Newer)
            Say(h, L"found", L",\"version\":" + Quoted(Wide(u.version)) + L",\"size\":" + std::to_wstring(u.size));
        else
            Say(h, found == Found::None ? L"none" : L"offline");
    }).detach();
}
static void Fetch(HWND h) {
    if (g_installer) { PostMessageW(h, WM_CLOSE, 0, 0); return; }
    if (g_working.exchange(true)) return;
    g_cancel = false;
    std::thread([h] {
        Update u;
        auto ready = std::make_unique<Installer>();
        int shown = -1;
        const bool ok = FindUpdate(u) == Found::Newer && DownloadUpdate(u, [&](double k) {
            if ((int)(k * 100) != shown) Say(h, L"loading", L",\"p\":" + std::to_wstring(shown = (int)(k * 100)));
            return !g_cancel;
        }, ready->path, ready->hold);
        g_working = false;
        if (ok) PostMessageW(h, WM_INSTALL, 0, (LPARAM)ready.release());
        else Say(h, g_cancel ? L"cancelled" : L"failed");
    }).detach();
}
// Starts the installer, which waits for this program to end, replaces it and opens it again.
static void StartInstaller() {
    if (!g_installer) return;
    std::wstring cmd = L"\"" + g_installer->path.wstring() + L"\" /update \"" + SelfPath().parent_path().wstring() + L"\" " +
                       std::to_wstring(GetCurrentProcessId());
    STARTUPINFOW si{ sizeof si };
    PROCESS_INFORMATION pi{};
    if (CreateProcessW(g_installer->path.c_str(), cmd.data(), nullptr, nullptr, FALSE, 0, nullptr, g_home.c_str(), &si, &pi)) {
        AllowSetForegroundWindow(pi.dwProcessId);
        CloseHandle(pi.hThread);
        CloseHandle(pi.hProcess);
    }
}

/** Title bar in the page's colors, on Windows 11; ignored elsewhere. */
static void PaintTitle(HWND h, bool dark) {
    const COLORREF text = dark ? RGB(0xF4, 0xF2, 0xED) : RGB(0, 0, 0);
    const BOOL on = dark;
    DwmSetWindowAttribute(h, DWMWA_USE_IMMERSIVE_DARK_MODE, &on, sizeof on);
    DwmSetWindowAttribute(h, DWMWA_CAPTION_COLOR, dark ? &kDarkPaper : &kPaper, sizeof kPaper);
    DwmSetWindowAttribute(h, DWMWA_TEXT_COLOR, &text, sizeof text);
}

static void SetUp(HWND h) {
    ComPtr<ICoreWebView2Settings> s;
    if (SUCCEEDED(g_web->get_Settings(&s))) {
        s->put_AreDefaultContextMenusEnabled(FALSE);
        s->put_AreDevToolsEnabled(FALSE);
        s->put_IsStatusBarEnabled(FALSE);
        s->put_IsZoomControlEnabled(FALSE);
        ComPtr<ICoreWebView2Settings3> s3;
        if (SUCCEEDED(s.As(&s3))) s3->put_AreBrowserAcceleratorKeysEnabled(FALSE);
        ComPtr<ICoreWebView2Settings4> s4;
        if (SUCCEEDED(s.As(&s4))) { s4->put_IsGeneralAutofillEnabled(FALSE); s4->put_IsPasswordAutosaveEnabled(FALSE); }
        ComPtr<ICoreWebView2Settings6> s6;
        if (SUCCEEDED(s.As(&s6))) s6->put_IsSwipeNavigationEnabled(FALSE);
    }
    EventRegistrationToken t;
    // This window shows the app and nothing else; other sites open in the normal browser.
    g_web->add_NavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
        [](ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs* a) -> HRESULT {
            LPWSTR uri = nullptr;
            a->get_Uri(&uri);
            if (!uri || wcsncmp(uri, g_url.c_str(), g_url.size()) != 0) { a->put_Cancel(TRUE); OpenOutside(uri); }
            CoTaskMemFree(uri);
            return S_OK;
        }).Get(), &t);
    g_web->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
        [](ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* a) -> HRESULT {
            LPWSTR uri = nullptr;
            a->get_Uri(&uri);
            OpenOutside(uri);
            CoTaskMemFree(uri);
            return a->put_Handled(TRUE);
        }).Get(), &t);
    // Words sent by web/app.js: answers of window.closeApp, what to do about updates, and the page's look.
    g_web->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
        [h](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* a) -> HRESULT {
            LPWSTR m = nullptr, from = nullptr;
            a->get_Source(&from);
            const bool own = from && !wcsncmp(from, g_url.c_str(), g_url.size());
            if (own && SUCCEEDED(a->TryGetWebMessageAsString(&m)) && m) {
                const std::wstring word = m;
                if (word == L"close") PostMessageW(h, WM_REALLY_CLOSE, 0, 0);
                if (word == L"stay") { g_asked = 0; if (g_installer) Say(h, L"waiting"); }
                if (word == L"hello") Tell(h, L"{\"type\":\"hello\",\"version\":" + Quoted(Wide(APP_VERSION)) + L"}");
                if (word == L"check") Check(h);
                if (word == L"update") Fetch(h);
                if (word == L"cancel") g_cancel = true;
                if (word == L"dark" || word == L"light") PaintTitle(h, word == L"dark");
            }
            CoTaskMemFree(from);
            CoTaskMemFree(m);
            return S_OK;
        }).Get(), &t);
    g_web->add_ProcessFailed(Callback<ICoreWebView2ProcessFailedEventHandler>(
        [h](ICoreWebView2* w, ICoreWebView2ProcessFailedEventArgs* a) -> HRESULT {
            COREWEBVIEW2_PROCESS_FAILED_KIND k;
            if (FAILED(a->get_ProcessFailedKind(&k))) return S_OK;
            if (k == COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED) PostMessageW(h, WM_REALLY_CLOSE, 0, 0);
            else if (k == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED) w->Reload();
            return S_OK;
        }).Get(), &t);
    Go();
}

static void StartWeb(HWND h) {
    static const wchar_t* const kNoWebView = InWindowsLanguage(
        L"The window could not open: the Microsoft Edge WebView2 Runtime is missing.",
        L"Kh\u00f4ng m\u1edf \u0111\u01b0\u1ee3c c\u1eeda s\u1ed5: m\u00e1y thi\u1ebfu Microsoft Edge WebView2 Runtime.",
        L"ウィンドウを開けません。Microsoft Edge WebView2 Runtime がありません。",
        L"无法打开窗口：缺少 Microsoft Edge WebView2 Runtime。");
    auto opt = Microsoft::WRL::Make<CoreWebView2EnvironmentOptions>();
    std::wstring args = L"--force_high_performance_gpu --autoplay-policy=no-user-gesture-required --disable-features=Translate"
        // An export goes on at full speed while the window is minimised or covered.
        L" --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows";
    wchar_t debug[16];
    if (GetEnvironmentVariableW(L"STUDIO_DEBUG", debug, 16)) args += std::wstring(L" --remote-debugging-port=") + debug;
    opt->put_AdditionalBrowserArguments(args.c_str());
    const HRESULT hr = CreateCoreWebView2EnvironmentWithOptions(nullptr, (g_home / L"web").c_str(), opt.Get(),
        Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>([h](HRESULT r, ICoreWebView2Environment* env) -> HRESULT {
            if (FAILED(r) || !env) { Fail(h, kNoWebView); return S_OK; }
            return env->CreateCoreWebView2Controller(h, Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
                [h](HRESULT r2, ICoreWebView2Controller* c) -> HRESULT {
                    if (FAILED(r2) || !c) { Fail(h, kNoWebView); return S_OK; }
                    g_controller = c;
                    c->get_CoreWebView2(&g_web);
                    Fit(h);
                    SetUp(h);
                    c->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
                    return S_OK;
                }).Get());
        }).Get());
    if (FAILED(hr)) Fail(h, kNoWebView);
}

static LRESULT CALLBACK Proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    switch (m) {
    case WM_SIZE:
        if (g_controller) g_controller->put_IsVisible(w != SIZE_MINIMIZED);
        if (w != SIZE_MINIMIZED) Fit(h);
        return 0;
    case WM_MOVE:
        if (g_controller) g_controller->NotifyParentWindowPositionChanged();
        return 0;
    case WM_SETFOCUS:
        if (g_controller) g_controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        return 0;
    case WM_GETMINMAXINFO: {
        const int d = GetDpiForWindow(h);
        ((MINMAXINFO*)l)->ptMinTrackSize = { MulDiv(480, d, 96), MulDiv(520, d, 96) };
        return 0;
    }
    case WM_DPICHANGED: {
        const RECT* r = (const RECT*)l;
        SetWindowPos(h, nullptr, r->left, r->top, r->right - r->left, r->bottom - r->top, SWP_NOZORDER | SWP_NOACTIVATE);
        return 0;
    }
    case WM_READY:
        if (w) { g_ready = true; Go(); }
        else Fail(h, std::wstring(InWindowsLanguage(
            L"The studio server did not start. See the log:",
            L"Ch\u01b0a kh\u1edfi \u0111\u1ed9ng \u0111\u01b0\u1ee3c app. Xem file nh\u1eadt k\u00fd:",
            L"アプリを起動できませんでした。ログを確認してください：",
            L"应用未能启动。请查看日志：")) +
                         L"\n\n" + (g_home / L"log.txt").wstring());
        return 0;
    case WM_CLOSE:
        // The page saves first and asks when a video is being exported. A page that does not answer
        // within 3 seconds no longer holds the window.
        if (!g_web || (g_asked && GetTickCount64() - g_asked > 3000)) { DestroyWindow(h); return 0; }
        if (g_asked) return 0;
        g_asked = GetTickCount64();
        if (FAILED(g_web->ExecuteScript(L"window.closeApp ? (closeApp(), true) : false",
                Callback<ICoreWebView2ExecuteScriptCompletedHandler>([h](HRESULT r, LPCWSTR json) -> HRESULT {
                    if (FAILED(r) || !json || wcscmp(json, L"true") != 0) PostMessageW(h, WM_REALLY_CLOSE, 0, 0);
                    return S_OK;
                }).Get())))
            DestroyWindow(h);
        return 0;
    case WM_REALLY_CLOSE:
        DestroyWindow(h);
        return 0;
    case WM_TELL: {
        const std::unique_ptr<std::wstring> json((std::wstring*)l);
        if (g_web) g_web->PostWebMessageAsJson(json->c_str());
        return 0;
    }
    case WM_INSTALL:
        g_installer.reset((Installer*)l);
        Say(h, L"ready");
        PostMessageW(h, WM_CLOSE, 0, 0);
        return 0;
    case WM_DESTROY:
        g_cancel = true;
        if (g_controller) g_controller->Close();
        g_web.Reset();
        g_controller.Reset();
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(h, m, w, l);
}

int WINAPI wWinMain(HINSTANCE inst, HINSTANCE, LPWSTR, int) {
    SafeLibraries();
    if (HWND old = FindWindowW(kClass, nullptr)) {  // One window: a second start brings it forward.
        if (IsIconic(old)) ShowWindow(old, SW_RESTORE);
        SetForegroundWindow(old);
        return 0;
    }
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    SetCurrentProcessExplicitAppUserModelID(kAppId);
    if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 3;
    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa)) return 3;
    g_home = HomeFolder();
    std::error_code e;
    fs::create_directories(g_home, e);
    ForgetDownloads();

    WNDCLASSEXW wc{ sizeof wc };
    wc.lpfnWndProc = Proc;
    wc.hInstance = inst;
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    wc.hIcon = LoadIconW(inst, MAKEINTRESOURCEW(1));
    wc.hIconSm = (HICON)LoadImageW(inst, MAKEINTRESOURCEW(1), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), 0);
    wc.hbrBackground = CreateSolidBrush(kPaper);
    wc.lpszClassName = kClass;
    RegisterClassExW(&wc);

    POINT cur;
    GetCursorPos(&cur);
    MONITORINFO mi{ sizeof mi };
    GetMonitorInfoW(MonitorFromPoint(cur, MONITOR_DEFAULTTOPRIMARY), &mi);
    const RECT a = mi.rcWork;
    HWND h = CreateWindowExW(0, kClass, kTitle, WS_OVERLAPPEDWINDOW, a.left, a.top, 800, 600, nullptr, nullptr, inst, nullptr);
    if (!h) return 3;
    const int d = GetDpiForWindow(h), aw = a.right - a.left, ah = a.bottom - a.top;
    const int W = std::min<int>(MulDiv(1480, d, 96), aw * 94 / 100), H = std::min<int>(MulDiv(920, d, 96), ah * 94 / 100);
    SetWindowPos(h, nullptr, a.left + (aw - W) / 2, a.top + (ah - H) / 2, W, H, SWP_NOZORDER);
    PaintTitle(h, false);
    ShowWindow(h, SW_SHOWNORMAL);
    SetForegroundWindow(h);

    int port = 5179;  // Always the same when free: the page's settings are stored per address.
    while (port < 5199 && !PortFree(port)) port++;
    g_url = L"http://127.0.0.1:" + std::to_wstring(port) + L"/";
    if (!StartServer(port, SelfPath().parent_path())) {
        PostMessageW(h, WM_READY, 0, 0);
    } else {
        std::thread([h, port] {
            for (int i = 0; i < 300; i++) {
                if (Answers(port)) { PostMessageW(h, WM_READY, 1, 0); return; }
                if (WaitForSingleObject(g_server, 100) != WAIT_TIMEOUT) break;
            }
            PostMessageW(h, WM_READY, 0, 0);
        }).detach();
        StartWeb(h);
    }
    MSG msg;
    while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    StartInstaller();
    return 0;
}
