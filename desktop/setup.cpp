// Installer, updater and uninstaller of the Windows app, one program with its own window (setup.html).
//   TravelAnimator-Setup.exe                      install, or replace an earlier version
//   TravelAnimator-Setup.exe /update <dir> <pid>  started by the app: waits for it to close, then replaces it
//   Uninstall.exe                                 the same program without the files, kept in the app folder
// It installs for the current user, so it never needs administrator rights. Every file is checked against
// its SHA-256 in a separate folder before the old version is replaced; projects are never touched.
#include "common.h"
#include "lzma.h"
#include "version.h"
#include <dwmapi.h>
#include <propkey.h>
#include <propvarutil.h>
#include <shobjidl.h>
#include <windowsx.h>
#include <winioctl.h>
#include <wrl.h>
#include <algorithm>
#include <atomic>
#include <functional>
#include <future>
#include <thread>
#include "WebView2.h"
#include "WebView2EnvironmentOptions.h"

using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;

static const wchar_t* const kRegistry = L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\TravelAnimator";
static const UINT WM_TELL = WM_APP + 1;
static const wchar_t *const kInner = L"_internal", *const kNew = L"_internal.new", *const kOld = L"_internal.old";

enum class Mode { Install, Update, Uninstall };
static Mode g_mode = Mode::Install;
static fs::path g_dir;
static DWORD g_pid = 0;
static HWND g_window = nullptr;
static ComPtr<ICoreWebView2Controller> g_controller;
static ComPtr<ICoreWebView2> g_web;
static std::atomic<bool> g_busy = false;

static void Tell(const std::wstring& json) { PostMessageW(g_window, WM_TELL, 0, (LPARAM) new std::wstring(json)); }

// ───────── the files inside this program ─────────
// [program][pieces: u32 packed size, u32 size, u8 kind, data]...[footer: "TASETUP2", u64 start, u64 total size].
// The first piece lists the files: u32 count, then u16 name length, name, u64 size, 32 byte SHA-256 each.
// The remaining pieces are the contents of all files, one after another. Written by desktop/setup_pack.py.
#pragma pack(push, 1)
struct Footer { char magic[8]; uint64_t start, total; };
#pragma pack(pop)
enum class Kind : unsigned char { Stored, Packed, Programs };
struct Entry { std::wstring name; uint64_t size; std::string sha256; };

class Payload {
    File file, map;
    const unsigned char *base = nullptr, *at = nullptr, *end = nullptr;
public:
    uint64_t total = 0;
    bool stored = false;  // The latest piece holds what cannot be packed any further.
    Payload() {
        file = File(CreateFileW(SelfPath().c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr));
        LARGE_INTEGER n{};
        if (!file || !GetFileSizeEx(file.h, &n) || n.QuadPart < (LONGLONG)sizeof(Footer)) return;
        map = File(CreateFileMappingW(file.h, nullptr, PAGE_READONLY, 0, 0, nullptr));
        if (!map) return;
        base = (const unsigned char*)MapViewOfFile(map.h, FILE_MAP_READ, 0, 0, 0);
        if (!base) return;
        Footer f;
        end = base + n.QuadPart - sizeof f;
        memcpy(&f, end, sizeof f);
        if (memcmp(f.magic, "TASETUP2", 8) || f.start >= (uint64_t)(end - base)) return;
        at = base + f.start;
        total = f.total;
    }
    Payload(const Payload&) = delete;
    Payload& operator=(const Payload&) = delete;
    ~Payload() {
        if (base) UnmapViewOfFile(base);
    }
    explicit operator bool() const { return at != nullptr; }
    bool Next(std::vector<unsigned char>& out) {
        uint32_t packed, size;
        if (end - at < 9) return false;
        memcpy(&packed, at, 4);
        memcpy(&size, at + 4, 4);
        const Kind kind = (Kind)at[8];
        const unsigned char* data = at + 9;
        if (packed > (uint64_t)(end - data) || size > (64u << 20)) return false;
        at = data + packed;
        stored = kind == Kind::Stored;
        if (stored) {
            out.assign(data, at);
            return packed == size;
        }
        out.resize(size);
        if (!Lzma(data, packed).Unpack(out)) return false;
        if (kind == Kind::Programs) RestoreCalls(out);
        return true;
    }
    bool List(std::vector<Entry>& files) {
        std::vector<unsigned char> d;
        if (!Next(d) || d.size() < 4) return false;
        uint32_t count;
        memcpy(&count, d.data(), 4);
        size_t p = 4;
        while (count--) {
            uint16_t len;
            if (p + 2 > d.size()) return false;
            memcpy(&len, &d[p], 2);
            p += 2;
            if (p + len + 40 > d.size()) return false;
            Entry e;
            e.name = Wide(std::string((const char*)&d[p], len));
            memcpy(&e.size, &d[p + len], 8);
            e.sha256.assign((const char*)&d[p + len + 8], 32);
            p += len + 40u;
            // Names stay inside the folder: no drive, no root, no "..".
            const fs::path rel(e.name);
            if (rel.empty() || rel.is_absolute() || rel.has_root_name() || rel.has_root_directory()) return false;
            for (const auto& part : rel) if (part == L"..") return false;
            files.push_back(std::move(e));
        }
        return true;
    }
};

// ───────── install ─────────
static std::wstring g_error;  // Key of the message shown by the page.
static bool Problem(const wchar_t* key) {
    g_error = key;
    return false;
}
static bool IsApp(const fs::path& dir) {
    std::error_code e;
    return fs::exists(dir / kExe, e) && fs::exists(dir / kInner / L"app" / L"server.js", e);
}
// A folder that holds other things gets a subfolder, so uninstalling never meets foreign files.
static fs::path OwnFolder(const fs::path& chosen) {
    std::error_code e;
    if (IsApp(chosen) || !fs::exists(chosen, e) || (fs::is_directory(chosen, e) && fs::is_empty(chosen, e) && chosen.has_relative_path()))
        return chosen;
    return chosen / kTitle;
}
static bool Retry(const std::function<bool()>& work, int seconds) {
    for (int i = 0;; i++) {
        if (work()) return true;
        if (i >= seconds * 4) return false;
        Sleep(250);
    }
}
static bool Move(const fs::path& from, const fs::path& to) { return MoveFileExW(from.c_str(), to.c_str(), MOVEFILE_REPLACE_EXISTING) != 0; }

static HWND RunningApp(const fs::path& dir) {
    HWND h = FindWindowW(kClass, nullptr);
    DWORD pid = 0;
    if (!h || !GetWindowThreadProcessId(h, &pid)) return nullptr;
    File p(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid));
    wchar_t path[1024];
    DWORD n = 1024;
    std::error_code e;
    return p && QueryFullProcessImageNameW(p.h, 0, path, &n) && fs::equivalent(fs::path(path).parent_path(), dir, e) ? h : nullptr;
}
static bool CloseApp(const fs::path& dir) {
    if (HWND h = RunningApp(dir)) PostMessageW(h, WM_CLOSE, 0, 0);  // It saves first, and asks during an export.
    return Retry([&] { return !RunningApp(dir); }, 60);
}

// Windows keeps the file packed on the disk and unpacks it while reading. Where the disk cannot do that, it stays as it is.
static void Shrink(const fs::path& path) {
    struct { WOF_EXTERNAL_INFO by; FILE_PROVIDER_EXTERNAL_INFO_V1 how; } ask{
        { WOF_CURRENT_VERSION, WOF_PROVIDER_FILE }, { FILE_PROVIDER_CURRENT_VERSION, FILE_PROVIDER_COMPRESSION_LZX, 0 } };
    File f;
    DWORD n = 0;
    if (Retry([&] {  // A virus scanner may be reading the new file.
            f = File(CreateFileW(path.c_str(), GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr));
            return (bool)f;
        }, 3))
        DeviceIoControl(f.h, FSCTL_SET_EXTERNAL_BACKING, &ask, sizeof ask, nullptr, 0, &n, nullptr);
}
static uint64_t SizeOnDisk(const fs::path& dir) {
    std::error_code e;
    uint64_t sum = 0;
    for (const auto& f : fs::recursive_directory_iterator(dir, e)) {
        DWORD high = 0;
        const DWORD low = f.is_regular_file(e) ? GetCompressedFileSizeW(f.path().c_str(), &high) : 0;
        if (low != INVALID_FILE_SIZE) sum += (uint64_t)high << 32 | low;
    }
    return sum;
}

static bool Unpack(const fs::path& dir) {
    Payload payload;
    std::vector<Entry> files;
    std::vector<std::future<void>> shrinking;  // Beside the unpacking; leaving this function waits for all.
    if (!payload || !payload.List(files)) return Problem(L"corrupt");
    std::vector<unsigned char> piece;
    size_t at = 0;
    uint64_t done = 0;
    int shown = -1;
    for (const Entry& f : files) {
        // Files of the app folder itself wait in the new inner folder until everything is checked.
        const fs::path rel(f.name);
        const bool inner = *rel.begin() == kInner;
        const fs::path to = inner ? dir / kNew / rel.lexically_relative(kInner) : dir / kNew / L".top" / rel;
        std::error_code e;
        fs::create_directories(to.parent_path(), e);
        File out(CreateFileW(to.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr));
        if (!out) return Problem(L"write");
        Sha256 hash;
        for (uint64_t left = f.size; left;) {
            if (at == piece.size()) {
                if (!payload.Next(piece) || piece.empty()) return Problem(L"corrupt");
                at = 0;
            }
            const DWORD n = (DWORD)std::min<uint64_t>(left, std::min<size_t>(piece.size() - at, 1 << 20));
            DWORD wrote = 0;
            if (!WriteFile(out.h, &piece[at], n, &wrote, nullptr) || wrote != n) return Problem(L"write");
            hash.Add(&piece[at], n);
            at += n;
            left -= n;
            done += n;
            const int percent = (int)(done * 96 / std::max<uint64_t>(payload.total, 1));
            if (percent != shown) Tell(L"{\"type\":\"progress\",\"p\":" + std::to_wstring(shown = percent) + L"}");
        }
        if (hash.Finish() != f.sha256) return Problem(L"corrupt");
        out = File();
        if (f.size > (64u << 10) && !payload.stored) shrinking.push_back(std::async(std::launch::async, Shrink, to));
    }
    return true;
}

static bool Shortcut(const fs::path& at, const fs::path& target) {
    ComPtr<IShellLinkW> link;
    ComPtr<IPersistFile> file;
    if (FAILED(CoCreateInstance(CLSID_ShellLink, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&link)))) return false;
    link->SetPath(target.c_str());
    link->SetWorkingDirectory(target.parent_path().c_str());
    ComPtr<IPropertyStore> store;
    PROPVARIANT id;
    if (SUCCEEDED(link.As(&store)) && SUCCEEDED(InitPropVariantFromString(kAppId, &id))) {
        store->SetValue(PKEY_AppUserModel_ID, id);
        store->Commit();
        PropVariantClear(&id);
    }
    std::error_code e;
    fs::create_directories(at.parent_path(), e);
    return SUCCEEDED(link.As(&file)) && SUCCEEDED(file->Save(at.c_str(), TRUE));
}
static fs::path StartMenu() { return KnownFolder(FOLDERID_Programs) / L"Travel Animator.lnk"; }
static fs::path Desktop() { return KnownFolder(FOLDERID_Desktop) / L"Travel Animator.lnk"; }

static std::wstring Recorded(const wchar_t* name) {
    wchar_t text[1024];
    DWORD n = sizeof text;
    return RegGetValueW(HKEY_CURRENT_USER, kRegistry, name, RRF_RT_REG_SZ, nullptr, text, &n) == ERROR_SUCCESS ? text : L"";
}
static void Record(const fs::path& dir, uint64_t size) {
    HKEY k;
    if (RegCreateKeyExW(HKEY_CURRENT_USER, kRegistry, 0, nullptr, 0, KEY_WRITE, nullptr, &k, nullptr) != ERROR_SUCCESS) return;
    auto text = [&](const wchar_t* name, const std::wstring& v) {
        RegSetValueExW(k, name, 0, REG_SZ, (const BYTE*)v.c_str(), (DWORD)((v.size() + 1) * sizeof(wchar_t)));
    };
    auto number = [&](const wchar_t* name, DWORD v) { RegSetValueExW(k, name, 0, REG_DWORD, (const BYTE*)&v, sizeof v); };
    text(L"DisplayName", kTitle);
    text(L"DisplayVersion", Wide(APP_VERSION));
    text(L"Publisher", kTitle);
    text(L"DisplayIcon", (dir / kExe).wstring());
    text(L"InstallLocation", dir.wstring());
    text(L"UninstallString", L"\"" + (dir / L"Uninstall.exe").wstring() + L"\"");
    number(L"EstimatedSize", (DWORD)(size / 1024));
    number(L"NoModify", 1);
    number(L"NoRepair", 1);
    RegCloseKey(k);
}

static bool Replace(const fs::path& dir) {
    std::error_code e;
    const fs::path inner = dir / kInner, fresh = dir / kNew, old = dir / kOld, top = fresh / L".top";
    const bool had = fs::exists(inner, e);
    fs::remove_all(old, e);
    if (had && !Retry([&] { return Move(inner, old); }, 20)) return Problem(L"busy");
    // The top files leave the new folder last, so a failure can still go back to the old version.
    bool ok = Retry([&] { return Move(fresh, inner); }, 5);
    std::vector<fs::path> replaced;
    if (ok)
        for (const auto& f : fs::directory_iterator(inner / top.filename(), e)) {
            const fs::path to = dir / f.path().filename(), kept = old / (L"top-" + f.path().filename().wstring());
            if (had && fs::exists(to, e) && Move(to, kept)) replaced.push_back(f.path().filename());
            if (!Retry([&] { return Move(f.path(), to); }, 5)) { ok = false; break; }
        }
    if (!ok) {
        fs::remove_all(fresh, e);
        if (had) {
            for (const auto& name : replaced) Move(old / (L"top-" + name.wstring()), dir / name);
            Move(inner, fresh);
            Move(old, inner);
            fs::remove_all(fresh, e);
        }
        return Problem(L"busy");
    }
    fs::remove_all(inner / top.filename(), e);
    fs::remove_all(old, e);
    return true;
}

static bool Install(const fs::path& chosen, const fs::path& projects, bool desktop, bool shortcuts) {
    const fs::path dir = OwnFolder(chosen);
    std::error_code e;
    uint64_t total = Payload().total;
    if (!total) return Problem(L"corrupt");
    if (!dir.is_absolute() || (!fs::create_directories(dir, e) && !fs::is_directory(dir, e))) return Problem(L"write");
    if (fs::space(dir, e).available < total + (200ull << 20)) return Problem(L"space");
    if (g_pid) {
        File p(OpenProcess(SYNCHRONIZE, FALSE, g_pid));
        if (p) WaitForSingleObject(p.h, 60000);
    }
    if (!CloseApp(dir)) return Problem(L"busy");
    fs::remove_all(dir / kNew, e);
    const bool ok = Unpack(dir) && Replace(dir);
    if (!ok) {
        fs::remove_all(dir / kNew, e);
        fs::remove(dir, e);  // Goes only when empty.
        return false;
    }
    g_dir = dir;
    if (!projects.empty()) {
        const fs::path home = HomeFolder();
        fs::create_directories(home, e);
        fs::create_directories(projects, e);
        File f(CreateFileW((home / L"projects.txt").c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, 0, nullptr));
        const std::string text = Utf8(projects.wstring());
        DWORD n;
        if (f) WriteFile(f.h, text.data(), (DWORD)text.size(), &n, nullptr);
    }
    if (shortcuts) {
        Shortcut(StartMenu(), dir / kExe);
        if (desktop) Shortcut(Desktop(), dir / kExe);
        Record(dir, SizeOnDisk(dir));
    } else if (fs::path(Recorded(L"InstallLocation")) == dir) {
        Record(dir, SizeOnDisk(dir));
    }
    return true;
}

static bool Uninstall(const fs::path& dir, bool everything) {
    if (!IsApp(dir)) return Problem(L"notfound");
    if (!CloseApp(dir)) return Problem(L"busy");
    std::error_code e;
    // Renaming first tells whether anything is still in use, before a single file is gone.
    fs::remove_all(dir / kOld, e);
    if (!Retry([&] { return Move(dir / kInner, dir / kOld); }, 20)) return Problem(L"busy");
    Tell(L"{\"type\":\"progress\",\"p\":30}");
    fs::remove_all(dir / kOld, e);
    Tell(L"{\"type\":\"progress\",\"p\":85}");
    for (const wchar_t* name : { kExe, L"README.md", L"Uninstall.exe" })
        Retry([&] { return DeleteFileW((dir / name).c_str()) || GetLastError() == ERROR_FILE_NOT_FOUND; }, 5);
    RemoveDirectoryW(dir.c_str());  // Goes only when empty.
    if (fs::path(Recorded(L"InstallLocation")) == dir) {
        DeleteFileW(StartMenu().c_str());
        DeleteFileW(Desktop().c_str());
        RegDeleteKeyW(HKEY_CURRENT_USER, kRegistry);
    }
    if (everything) fs::remove_all(HomeFolder(), e);
    return true;
}

// ───────── the page ─────────
static fs::path ProjectsNow() {
    std::string text;
    if (ReadAll(HomeFolder() / L"projects.txt", text, 4096) && !text.empty()) return Wide(text);
    // An installer lying in the folder of the source version offers the projects already there.
    std::error_code e;
    fs::path p = SelfPath();
    for (int i = 0; i < 4 && p != p.parent_path(); i++) {
        p = p.parent_path();
        if (fs::exists(p / L"server.js", e) && fs::is_directory(p / L"projects", e)) return p / L"projects";
    }
    return KnownFolder(FOLDERID_Documents) / kTitle / L"projects";
}
static std::wstring Facts(const wchar_t* type) {
    std::error_code e;
    fs::path near_ = g_dir;
    while (!fs::exists(near_, e) && near_ != near_.parent_path()) near_ = near_.parent_path();
    const wchar_t* mode = g_mode == Mode::Install ? L"install" : g_mode == Mode::Update ? L"update" : L"uninstall";
    static const uint64_t total = Payload().total;
    return std::wstring(L"{\"type\":\"") + type + L"\",\"mode\":\"" + mode + L"\",\"version\":" + Quoted(Wide(APP_VERSION)) +
           L",\"old\":" + Quoted(IsApp(g_dir) ? Recorded(L"DisplayVersion") : L"") + L",\"there\":" + (IsApp(g_dir) ? L"true" : L"false") +
           L",\"dir\":" + Quoted(g_dir.wstring()) + L",\"projects\":" + Quoted(ProjectsNow().wstring()) +
           L",\"size\":" + std::to_wstring(total) + L",\"free\":" + std::to_wstring(fs::space(near_, e).available) + L"}";
}
static bool PickFolder(fs::path& path) {
    ComPtr<IFileOpenDialog> d;
    if (FAILED(CoCreateInstance(CLSID_FileOpenDialog, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&d)))) return false;
    d->SetOptions(FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST);
    ComPtr<IShellItem> item;
    std::error_code e;
    fs::path from = path;
    while (!fs::exists(from, e) && from != from.parent_path()) from = from.parent_path();
    if (SUCCEEDED(SHCreateItemFromParsingName(from.c_str(), nullptr, IID_PPV_ARGS(&item)))) d->SetFolder(item.Get());
    PWSTR name = nullptr;
    if (FAILED(d->Show(g_window)) || FAILED(d->GetResult(&item)) || FAILED(item->GetDisplayName(SIGDN_FILESYSPATH, &name))) return false;
    path = name;
    CoTaskMemFree(name);
    return true;
}
static void Work(std::function<bool()> job) {
    if (g_busy.exchange(true)) return;
    std::thread([job = std::move(job)] {
        const HRESULT co = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
        const bool ok = job();
        g_busy = false;
        Tell(ok ? L"{\"type\":\"progress\",\"p\":100}" : L"{\"type\":\"error\",\"key\":" + Quoted(g_error) + L"}");
        if (ok) Tell(Facts(L"done"));
        if (SUCCEEDED(co)) CoUninitialize();
    }).detach();
}
static void Launch() {
    const fs::path exe = g_dir / kExe;
    STARTUPINFOW si{ sizeof si };
    PROCESS_INFORMATION pi{};
    std::wstring cmd = L"\"" + exe.wstring() + L"\"";
    if (CreateProcessW(exe.c_str(), cmd.data(), nullptr, nullptr, FALSE, 0, nullptr, g_dir.c_str(), &si, &pi)) {
        AllowSetForegroundWindow(pi.dwProcessId);
        CloseHandle(pi.hThread);
        CloseHandle(pi.hProcess);
    }
}
// Messages from the page: a word, then its values, one per line.
static void Asked(const std::wstring& message) {
    std::vector<std::wstring> v;
    for (size_t from = 0;;) {
        const size_t to = message.find(L'\n', from);
        v.push_back(message.substr(from, to - from));
        if (to == std::wstring::npos) break;
        from = to + 1;
    }
    v.resize(5);
    if (v[0] == L"ready") {
        Tell(Facts(L"start"));
        if (g_mode == Mode::Update) Work([] { return Install(g_dir, {}, false, false); });
    } else if (v[0] == L"minimize") {
        ShowWindow(g_window, SW_MINIMIZE);
    } else if (v[0] == L"close") {
        if (!g_busy) DestroyWindow(g_window);
    } else if (g_busy) {
        return;
    } else if (v[0] == L"folder") {
        if (PickFolder(g_dir)) { g_dir = OwnFolder(g_dir); Tell(Facts(L"folder")); }
    } else if (v[0] == L"projects") {
        fs::path p = v[1];
        if (PickFolder(p)) Tell(L"{\"type\":\"projects\",\"projects\":" + Quoted(p.wstring()) + L"}");
    } else if (v[0] == L"install" && g_mode == Mode::Install) {
        Work([projects = fs::path(v[1]), desktop = v[2] == L"1"] { return Install(g_dir, projects, desktop, true); });
    } else if (v[0] == L"retry" && g_mode == Mode::Update) {
        Work([] { return Install(g_dir, {}, false, false); });
    } else if (v[0] == L"uninstall" && g_mode == Mode::Uninstall) {
        Work([all = v[1] == L"1"] { return Uninstall(g_dir, all); });
    } else if (v[0] == L"run") {
        Launch();
        DestroyWindow(g_window);
    }
}

static void Fail(const wchar_t* text) {
    MessageBoxW(g_window, text, kTitle, MB_OK | MB_ICONERROR);
    if (g_window) DestroyWindow(g_window);
}
static void Fit() {
    RECT r;
    GetClientRect(g_window, &r);
    if (g_controller) g_controller->put_Bounds(r);
}
static std::wstring Page() {
    HRSRC r = FindResourceW(nullptr, MAKEINTRESOURCEW(2), RT_RCDATA);
    HGLOBAL g = r ? LoadResource(nullptr, r) : nullptr;
    return g ? Wide(std::string((const char*)LockResource(g), SizeofResource(nullptr, r))) : L"";
}
static fs::path Profile() { return fs::temp_directory_path() / L"TravelAnimator-setup"; }

static void StartWeb() {
    static const wchar_t* const kMissing = InWindowsLanguage(
        L"Travel Animator needs the Microsoft Edge WebView2 Runtime, which is missing on this computer.\n\nInstall it from Microsoft's website, then start this program again.",
        L"Travel Animator c\u1ea7n Microsoft Edge WebView2 Runtime, nh\u01b0ng m\u00e1y n\u00e0y ch\u01b0a c\u00f3.\n\nH\u00e3y c\u00e0i t\u1eeb trang web c\u1ee7a Microsoft r\u1ed3i ch\u1ea1y l\u1ea1i ch\u01b0\u01a1ng tr\u00ecnh n\u00e0y.",
        L"Travel Animator には Microsoft Edge WebView2 Runtime が必要ですが、このパソコンにはありません。\n\nMicrosoft の公式サイトからインストールして、このプログラムをもう一度実行してください。",
        L"Travel Animator 需要 Microsoft Edge WebView2 Runtime，但这台电脑上没有。\n\n请从 Microsoft 官网安装，然后重新运行本程序。");
    auto opt = Microsoft::WRL::Make<CoreWebView2EnvironmentOptions>();
#ifdef UPDATE_TEST
    wchar_t debug[16];
    if (GetEnvironmentVariableW(L"STUDIO_DEBUG", debug, 16))
        opt->put_AdditionalBrowserArguments((std::wstring(L"--remote-debugging-port=") + debug).c_str());
#endif
    const HRESULT hr = CreateCoreWebView2EnvironmentWithOptions(nullptr, Profile().c_str(), opt.Get(),
        Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>([](HRESULT r, ICoreWebView2Environment* env) -> HRESULT {
            if (FAILED(r) || !env) { Fail(kMissing); return S_OK; }
            return env->CreateCoreWebView2Controller(g_window, Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
                [](HRESULT r2, ICoreWebView2Controller* c) -> HRESULT {
                    if (FAILED(r2) || !c) { Fail(kMissing); return S_OK; }
                    g_controller = c;
                    c->get_CoreWebView2(&g_web);
                    ComPtr<ICoreWebView2Settings> s;
                    if (SUCCEEDED(g_web->get_Settings(&s))) {
                        s->put_AreDefaultContextMenusEnabled(FALSE);
                        s->put_AreDevToolsEnabled(FALSE);
                        s->put_IsStatusBarEnabled(FALSE);
                        s->put_IsZoomControlEnabled(FALSE);
                        ComPtr<ICoreWebView2Settings9> s9;
                        if (SUCCEEDED(s.As(&s9))) s9->put_IsNonClientRegionSupportEnabled(TRUE);
                    }
                    EventRegistrationToken t;
                    g_web->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
                        [](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* a) -> HRESULT {
                            LPWSTR m = nullptr;
                            if (SUCCEEDED(a->TryGetWebMessageAsString(&m)) && m) Asked(m);
                            CoTaskMemFree(m);
                            return S_OK;
                        }).Get(), &t);
                    g_web->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
                        [](ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* a) -> HRESULT { return a->put_Handled(TRUE); }).Get(), &t);
                    Fit();
                    g_web->NavigateToString(Page().c_str());
                    return S_OK;
                }).Get());
        }).Get());
    if (FAILED(hr)) Fail(kMissing);
}

static LRESULT CALLBACK Proc(HWND h, UINT m, WPARAM w, LPARAM l) {
    switch (m) {
    case WM_NCCALCSIZE:
        if (w) return 0;  // The page draws the whole window; Windows adds the shadow and round corners.
        break;
    case WM_NCHITTEST:
        return HTCLIENT;
    case WM_SIZE:
        Fit();
        return 0;
    case WM_TELL: {
        std::wstring* json = (std::wstring*)l;
        if (g_web) g_web->PostWebMessageAsJson(json->c_str());
        delete json;
        return 0;
    }
    case WM_CLOSE:
        if (!g_busy) DestroyWindow(h);
        return 0;
    case WM_DESTROY:
        if (g_controller) g_controller->Close();
        g_web.Reset();
        g_controller.Reset();
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(h, m, w, l);
}

// A running program cannot delete itself: the uninstaller works from a copy in the temporary folder.
static int UninstallFromCopy(const fs::path& self) {
    const fs::path copy = fs::temp_directory_path() / L"TravelAnimator-Uninstall.exe";
    if (!CopyFileW(self.c_str(), copy.c_str(), FALSE)) return 3;
    std::wstring cmd = L"\"" + copy.wstring() + L"\" /uninstall \"" + self.parent_path().wstring() + L"\"";
    STARTUPINFOW si{ sizeof si };
    PROCESS_INFORMATION pi{};
    const fs::path temp = copy.parent_path();
    if (!CreateProcessW(copy.c_str(), cmd.data(), nullptr, nullptr, FALSE, 0, nullptr, temp.c_str(), &si, &pi)) return 3;
    AllowSetForegroundWindow(pi.dwProcessId);
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    return 0;
}

int WINAPI wWinMain(HINSTANCE inst, HINSTANCE, LPWSTR, int) {
    SafeLibraries();
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    int argc = 0;
    LPWSTR* argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    const std::wstring verb = argc > 2 ? argv[1] : L"";
    const fs::path self = SelfPath();
    if (Payload()) {
        if (verb == L"/update") {
            g_mode = Mode::Update;
            g_dir = argv[2];
            g_pid = argc > 3 ? wcstoul(argv[3], nullptr, 10) : 0;
            if (!IsApp(g_dir)) return 3;
        } else {
            const fs::path before = Recorded(L"InstallLocation");
            g_dir = !before.empty() && IsApp(before) ? before : KnownFolder(FOLDERID_UserProgramFiles) / kTitle;
#ifdef UPDATE_TEST
            wchar_t test[1024];
            if (GetEnvironmentVariableW(L"TEST_DIR", test, 1024)) g_dir = test;
#endif
        }
    } else if (verb == L"/uninstall") {
        g_mode = Mode::Uninstall;
        g_dir = argv[2];
    } else {
        return UninstallFromCopy(self);
    }
    if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 3;

    WNDCLASSEXW wc{ sizeof wc };
    wc.lpfnWndProc = Proc;
    wc.hInstance = inst;
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    wc.hIcon = LoadIconW(inst, MAKEINTRESOURCEW(1));
    wc.hbrBackground = CreateSolidBrush(RGB(0xFF, 0xE0, 0x4A));
    wc.lpszClassName = L"TravelAnimatorSetup";
    RegisterClassExW(&wc);
    POINT cur;
    GetCursorPos(&cur);
    MONITORINFO mi{ sizeof mi };
    GetMonitorInfoW(MonitorFromPoint(cur, MONITOR_DEFAULTTOPRIMARY), &mi);
    const RECT a = mi.rcWork;
    g_window = CreateWindowExW(0, wc.lpszClassName, kTitle, WS_POPUP | WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX, a.left, a.top, 100, 100,
                               nullptr, nullptr, inst, nullptr);
    if (!g_window) return 3;
    const int d = GetDpiForWindow(g_window), W = MulDiv(860, d, 96), H = MulDiv(540, d, 96);
    const MARGINS shadow{ 0, 0, 1, 0 };
    DwmExtendFrameIntoClientArea(g_window, &shadow);
    const DWM_WINDOW_CORNER_PREFERENCE round = DWMWCP_ROUND;
    DwmSetWindowAttribute(g_window, DWMWA_WINDOW_CORNER_PREFERENCE, &round, sizeof round);
    SetWindowPos(g_window, nullptr, (a.left + a.right - W) / 2, (a.top + a.bottom - H) / 2, W, H, SWP_NOZORDER | SWP_FRAMECHANGED);
    ShowWindow(g_window, SW_SHOWNORMAL);
    SetForegroundWindow(g_window);
    StartWeb();
    MSG msg;
    while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    Retry([] {  // The browser needs a moment to let go of its profile.
        std::error_code e;
        fs::remove_all(Profile(), e);
        return !fs::exists(Profile(), e);
    }, 4);
    return 0;
}
