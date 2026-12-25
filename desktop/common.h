// Shared by the app (window.cpp), its updater (update.cpp) and the installer (setup.cpp).
#pragma once
#include <winsock2.h>
#include <windows.h>
#include <bcrypt.h>
#include <shellapi.h>
#include <shlobj.h>
#include <cstdint>
#include <filesystem>
#include <string>
#include <vector>
#include "version.h"

namespace fs = std::filesystem;

inline const wchar_t* const kTitle = L"Travel Animator";
inline const wchar_t* const kClass = L"TravelAnimatorWindow";
inline const wchar_t* const kAppId = L"TravelAnimator.App";
inline const wchar_t* const kExe = L"TravelAnimator.exe";

// Messages shown before the page exists come in the language of Windows, as far as the app speaks it.
inline const wchar_t* InWindowsLanguage(const wchar_t* en, const wchar_t* vi, const wchar_t* ja, const wchar_t* zh) {
    switch (PRIMARYLANGID(GetUserDefaultUILanguage())) {
    case LANG_VIETNAMESE: return vi;
    case LANG_JAPANESE: return ja;
    case LANG_CHINESE: return zh;
    }
    return en;
}

// Libraries come from System32 only: a planted DLL next to a downloaded installer is never loaded.
// The linker option /DEPENDENTLOADFLAG:0x800 does the same for those loaded before this runs.
inline void SafeLibraries() {
    SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_SYSTEM32);
    SetDllDirectoryW(L"");
}

inline fs::path KnownFolder(REFKNOWNFOLDERID id) {
    PWSTR p = nullptr;
    fs::path out;
    if (SUCCEEDED(SHGetKnownFolderPath(id, 0, nullptr, &p))) out = p;
    CoTaskMemFree(p);
    return out;
}
// Browser profile, log, downloads of updates, and projects.txt.
inline fs::path HomeFolder() {
#ifdef UPDATE_TEST  // Test builds stay away from the installed app.
    wchar_t test[1024];
    if (GetEnvironmentVariableW(L"TEST_HOME", test, 1024)) return test;
#endif
    return KnownFolder(FOLDERID_LocalAppData) / L"TravelAnimator";
}

inline fs::path SelfPath() {
    std::wstring s(32768, L'\0');
    s.resize(GetModuleFileNameW(nullptr, s.data(), (DWORD)s.size()));
    return s;
}

inline std::string Utf8(const std::wstring& w) {
    std::string s(WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), nullptr, 0, nullptr, nullptr), '\0');
    WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), s.data(), (int)s.size(), nullptr, nullptr);
    return s;
}
inline std::wstring Wide(const std::string& s) {
    std::wstring w(MultiByteToWideChar(CP_UTF8, 0, s.c_str(), (int)s.size(), nullptr, 0), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, s.c_str(), (int)s.size(), w.data(), (int)w.size());
    return w;
}
inline std::wstring Quoted(const std::wstring& s) {  // A JSON string.
    std::wstring out = L"\"";
    for (wchar_t c : s) {
        if (c == L'"' || c == L'\\') out += L'\\';
        if (c >= 32) out += c;
    }
    return out + L"\"";
}

// Closes a handle when it goes out of scope.
struct File {
    HANDLE h = INVALID_HANDLE_VALUE;
    File() = default;
    explicit File(HANDLE x) : h(x) {}
    File(File&& o) noexcept : h(o.h) { o.h = INVALID_HANDLE_VALUE; }
    File& operator=(File&& o) noexcept { std::swap(h, o.h); return *this; }
    ~File() { if (*this) CloseHandle(h); }
    explicit operator bool() const { return h != INVALID_HANDLE_VALUE && h != nullptr; }
};

inline bool ReadAll(const fs::path& p, std::string& out, size_t max) {
    File f(CreateFileW(p.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr));
    LARGE_INTEGER n;
    if (!f || !GetFileSizeEx(f.h, &n) || (uint64_t)n.QuadPart > max) return false;
    out.resize((size_t)n.QuadPart);
    DWORD got = 0;
    return ReadFile(f.h, out.data(), (DWORD)out.size(), &got, nullptr) && got == out.size();
}

class Sha256 {
    BCRYPT_ALG_HANDLE alg = nullptr;
    BCRYPT_HASH_HANDLE hash = nullptr;
public:
    Sha256() {
        BCryptOpenAlgorithmProvider(&alg, BCRYPT_SHA256_ALGORITHM, nullptr, 0);
        BCryptCreateHash(alg, &hash, nullptr, 0, nullptr, 0, 0);
    }
    Sha256(const Sha256&) = delete;
    Sha256& operator=(const Sha256&) = delete;
    ~Sha256() {
        if (hash) BCryptDestroyHash(hash);
        if (alg) BCryptCloseAlgorithmProvider(alg, 0);
    }
    void Add(const void* data, size_t n) { BCryptHashData(hash, (PUCHAR)data, (ULONG)n, 0); }
    std::string Finish() {  // 32 raw bytes, empty when hashing is not possible.
        std::string out(32, '\0');
        return hash && BCryptFinishHash(hash, (PUCHAR)out.data(), 32, 0) == 0 ? out : std::string();
    }
};
inline std::string Hex(const std::string& raw) {
    std::string s;
    for (unsigned char c : raw) { s += "0123456789abcdef"[c >> 4]; s += "0123456789abcdef"[c & 15]; }
    return s;
}

// 1.10.0 is newer than 1.9.3. Anything that is not three numbers counts as version 0.
inline uint64_t VersionNumber(const std::string& s) {
    unsigned a = 0, b = 0, c = 0;
    char rest = 0;
    if (sscanf_s(s.c_str(), "%4u.%4u.%4u%c", &a, &b, &c, &rest, 1) != 3) return 0;
    return ((uint64_t)a << 32) | ((uint64_t)b << 16) | c;
}
