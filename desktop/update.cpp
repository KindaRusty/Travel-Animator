// What protects an update from being replaced by something else:
//  1. It is fetched over HTTPS, from this project's GitHub releases only, and redirects must stay on GitHub.
//  2. update.txt is signed (ECDSA P-256). The private key is not on GitHub, so somebody who takes over the
//     account or the connection still cannot make a file this program accepts.
//  3. update.txt holds the size and SHA-256 of the installer; any other content is deleted, never started.
//  4. Only a higher version is accepted: an old release with a known fault cannot be offered again.
//  5. The antivirus program of Windows scans the file, and the file stays locked from the final check until
//     it has started.
#include "update.h"
#include <winhttp.h>
#include <shobjidl.h>
#include <algorithm>
#include "update_key.h"
#include "version.h"

#ifdef UPDATE_TEST  // Test builds talk to a server on this computer; the released program never does.
static const std::wstring kLatest = L"http://127.0.0.1:" UPDATE_TEST L"/latest/";
static std::wstring FileUrl(const Update& u) { return L"http://127.0.0.1:" UPDATE_TEST L"/v" + Wide(u.version + "/" + u.file); }
static bool Trusted(const std::wstring& url) { return url.starts_with(L"http://127.0.0.1:"); }
#else
static const std::wstring kLatest = L"https://github.com/" UPDATE_REPO L"/releases/latest/download/";
static std::wstring FileUrl(const Update& u) {
    return L"https://github.com/" UPDATE_REPO L"/releases/download/v" + Wide(u.version + "/" + u.file);
}
static bool Trusted(const std::wstring& url) {
    if (!url.starts_with(L"https://")) return false;
    const std::wstring host = url.substr(8, url.find(L'/', 8) - 8);
    return host == L"github.com" || host == L"objects.githubusercontent.com" || host == L"release-assets.githubusercontent.com";
}
#endif

static const uint64_t kMaxInstaller = 1ull << 30;

struct Net {
    HINTERNET h = nullptr;
    explicit Net(HINTERNET x) : h(x) {}
    Net(const Net&) = delete;
    Net& operator=(const Net&) = delete;
    ~Net() { if (h) WinHttpCloseHandle(h); }
};

// Reads an address piece by piece; `sink` returning false stops. True only for a complete 200 answer.
static bool Fetch(const std::wstring& url, uint64_t max, const std::function<bool(const char*, DWORD)>& sink) {
    URL_COMPONENTS c{ sizeof c };
    wchar_t host[256], path[1024];
    c.lpszHostName = host;
    c.dwHostNameLength = 256;
    c.lpszUrlPath = path;
    c.dwUrlPathLength = 1024;
    if (!Trusted(url) || !WinHttpCrackUrl(url.c_str(), 0, 0, &c)) return false;
    Net session(WinHttpOpen(L"TravelAnimator", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, nullptr, nullptr, 0));
    if (!session.h) return false;
    WinHttpSetTimeouts(session.h, 10000, 10000, 20000, 30000);
    Net server(WinHttpConnect(session.h, host, c.nPort, 0));
    if (!server.h) return false;
    const DWORD secure = c.nScheme == INTERNET_SCHEME_HTTPS ? WINHTTP_FLAG_SECURE : 0;
    Net req(WinHttpOpenRequest(server.h, L"GET", path, nullptr, nullptr, nullptr, secure));
    if (!req.h) return false;
    DWORD policy = WINHTTP_OPTION_REDIRECT_POLICY_DISALLOW_HTTPS_TO_HTTP, off = WINHTTP_DISABLE_COOKIES | WINHTTP_DISABLE_AUTHENTICATION;
    WinHttpSetOption(req.h, WINHTTP_OPTION_REDIRECT_POLICY, &policy, sizeof policy);
    WinHttpSetOption(req.h, WINHTTP_OPTION_DISABLE_FEATURE, &off, sizeof off);
    if (!WinHttpSendRequest(req.h, nullptr, 0, nullptr, 0, 0, 0) || !WinHttpReceiveResponse(req.h, nullptr)) return false;
    DWORD status = 0, n = sizeof status;
    WinHttpQueryHeaders(req.h, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, nullptr, &status, &n, nullptr);
    std::wstring last(4096, L'\0');
    n = (DWORD)(last.size() * sizeof(wchar_t));
    if (status != 200 || !WinHttpQueryOption(req.h, WINHTTP_OPTION_URL, last.data(), &n) || !Trusted(last)) return false;
    std::vector<char> piece(1 << 16);
    for (uint64_t total = 0;;) {
        DWORD got = 0;
        if (!WinHttpReadData(req.h, piece.data(), (DWORD)piece.size(), &got)) return false;
        if (!got) return true;
        if ((total += got) > max || !sink(piece.data(), got)) return false;
    }
}
static bool FetchText(const std::wstring& url, std::string& out) {
    out.clear();
    return Fetch(url, 4096, [&](const char* p, DWORD n) { out.append(p, n); return true; });
}

static bool Signed(const std::string& text, const std::string& hex) {
    if (hex.size() < 128) return false;
    unsigned char sig[64];
    for (int i = 0; i < 64; i++) {
        unsigned v = 0;
        if (!isxdigit((unsigned char)hex[i * 2]) || !isxdigit((unsigned char)hex[i * 2 + 1])) return false;
        if (sscanf_s(hex.c_str() + i * 2, "%2x", &v) != 1) return false;
        sig[i] = (unsigned char)v;
    }
    Sha256 h;
    h.Add(text.data(), text.size());
    std::string digest = h.Finish();
    if (digest.empty()) return false;
    struct { BCRYPT_ECCKEY_BLOB head; unsigned char xy[64]; } blob{ { BCRYPT_ECDSA_PUBLIC_P256_MAGIC, 32 }, {} };
    memcpy(blob.xy, kUpdateKey, 64);
    BCRYPT_ALG_HANDLE alg = nullptr;
    BCRYPT_KEY_HANDLE key = nullptr;
    bool ok = BCryptOpenAlgorithmProvider(&alg, BCRYPT_ECDSA_P256_ALGORITHM, nullptr, 0) == 0 &&
              BCryptImportKeyPair(alg, nullptr, BCRYPT_ECCPUBLIC_BLOB, &key, (PUCHAR)&blob, sizeof blob, 0) == 0 &&
              BCryptVerifySignature(key, nullptr, (PUCHAR)digest.data(), 32, sig, 64, 0) == 0;
    if (key) BCryptDestroyKey(key);
    if (alg) BCryptCloseAlgorithmProvider(alg, 0);
    return ok;
}

// The value of a "name=value" line.
static std::string Line(const std::string& text, const std::string& name) {
    const size_t at = text.find("\n" + name + "=");
    if (at == std::string::npos) return {};
    const size_t from = at + name.size() + 2;
    return text.substr(from, text.find('\n', from) - from);
}

Found FindUpdate(Update& out) {
    std::string text, sig;
    if (!FetchText(kLatest + L"update.txt", text) || !FetchText(kLatest + L"update.sig", sig)) return Found::Unreachable;
    if (!Signed(text, sig) || !text.starts_with("TravelAnimator windows\n")) return Found::Unreachable;
    out = { Line(text, "version"), Line(text, "file"), Line(text, "sha256"), strtoull(Line(text, "size").c_str(), nullptr, 10) };
    const bool plain = std::all_of(out.file.begin(), out.file.end(), [](unsigned char c) { return isalnum(c) || c == '-' || c == '_' || c == '.'; });
    if (!plain || !out.file.ends_with(".exe") || out.sha256.size() != 64 || !out.size || out.size > kMaxInstaller) return Found::Unreachable;
    return VersionNumber(out.version) > VersionNumber(APP_VERSION) ? Found::Newer : Found::None;
}

static fs::path Folder() { return HomeFolder() / L"update"; }

void ForgetDownloads() {
    std::error_code e;
    for (const auto& f : fs::directory_iterator(Folder(), e))
        if (f.path().filename().wstring().starts_with(L"TravelAnimator-")) DeleteFileW(f.path().c_str());
}

// Hands the file to the antivirus program, the way browsers do for downloads.
static bool Scanned(const fs::path& path, const std::wstring& url) {
    static const GUID kClient = { 0x6f1c8c52, 0x3d0e, 0x4a57, { 0x9b, 0x21, 0x5e, 0x77, 0x40, 0x1a, 0xc3, 0x9d } };
    const HRESULT co = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
    IAttachmentExecute* a = nullptr;
    HRESULT hr = CoCreateInstance(CLSID_AttachmentServices, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&a));
    if (SUCCEEDED(hr)) {
        a->SetClientGuid(kClient);
        a->SetLocalPath(path.c_str());
        a->SetSource(url.c_str());
        hr = a->Save();
        a->Release();
    }
    if (SUCCEEDED(co)) CoUninitialize();
    return SUCCEEDED(hr) && GetFileAttributesW(path.c_str()) != INVALID_FILE_ATTRIBUTES;
}

bool DownloadUpdate(const Update& u, const std::function<bool(double)>& progress, fs::path& path, File& hold) {
    std::error_code e;
    fs::create_directories(Folder(), e);
    path = Folder() / Wide("TravelAnimator-" + u.version + ".exe");
    const std::wstring url = FileUrl(u);
    bool ok = false;
    {
        File f(CreateFileW(path.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr));
        uint64_t done = 0;
        ok = f && Fetch(url, u.size, [&](const char* p, DWORD n) {
            DWORD wrote = 0;
            done += n;
            return WriteFile(f.h, p, n, &wrote, nullptr) && wrote == n && progress((double)done / (double)u.size);
        }) && done == u.size;
    }
    ok = ok && Scanned(path, url);
    if (ok) {
        // From here on nobody can write to the file; what is checked is what will run.
        File f(CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr));
        Sha256 h;
        std::vector<char> piece(1 << 20);
        DWORD got = 0;
        while (f && ReadFile(f.h, piece.data(), (DWORD)piece.size(), &got, nullptr) && got) h.Add(piece.data(), got);
        ok = f && Hex(h.Finish()) == u.sha256;
        if (ok) hold = std::move(f);
    }
    if (!ok) DeleteFileW(path.c_str());
    return ok;
}
