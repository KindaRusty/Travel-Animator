// Finds, downloads and checks new versions of the Windows app. See docs/RELEASING.md.
#pragma once
#include <functional>
#include "common.h"

struct Update {
    std::string version, file, sha256;
    uint64_t size = 0;
};

// Looks at the newest release. Newer: it is newer than this program and correctly signed.
enum class Found { Newer, None, Unreachable };
Found FindUpdate(Update& out);
// Downloads the installer and checks it. `path` is the file and `hold` keeps it locked against changes
// until it has been started. Progress goes from 0 to 1; returning false cancels.
bool DownloadUpdate(const Update& u, const std::function<bool(double)>& progress, fs::path& path, File& hold);
// Removes installers left over from earlier updates.
void ForgetDownloads();
