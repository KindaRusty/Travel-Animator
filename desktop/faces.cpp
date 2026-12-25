// Finds faces in one picture with the detector that is part of Windows; server/pictures.js calls it for "Find faces".
//   faces.exe <picture>      prints [[left, top, right, bottom], ...] as fractions of the upright picture
// It works on this computer only, tells nobody apart and keeps nothing.
#include <algorithm>
#include <cstdio>
#include <filesystem>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Graphics.Imaging.h>
#include <winrt/Windows.Media.FaceAnalysis.h>
#include <winrt/Windows.Storage.h>
#include <winrt/Windows.Storage.Streams.h>

using namespace winrt;
using namespace Windows::Graphics::Imaging;
using namespace Windows::Media::FaceAnalysis;

static constexpr double kSide = 1600;  // Larger pictures cost time and bring more false finds.

int wmain(int argc, wchar_t** argv) {
    if (argc != 2) return 2;
    try {
        init_apartment(apartment_type::multi_threaded);
        if (!FaceDetector::IsSupported()) return 3;
        const auto path = std::filesystem::absolute(argv[1]).make_preferred();
        const auto file = Windows::Storage::StorageFile::GetFileFromPathAsync(path.c_str()).get();
        const auto decoder = BitmapDecoder::CreateAsync(file.OpenReadAsync().get()).get();
        const double w = decoder.PixelWidth(), h = decoder.PixelHeight(), k = std::min(1.0, kSide / std::max(w, h));
        BitmapTransform size;
        size.ScaledWidth(std::max(1u, (uint32_t)(w * k)));
        size.ScaledHeight(std::max(1u, (uint32_t)(h * k)));
        size.InterpolationMode(BitmapInterpolationMode::Fant);
        const auto picture = decoder.GetSoftwareBitmapAsync(BitmapPixelFormat::Bgra8, BitmapAlphaMode::Ignore, size,
            ExifOrientationMode::RespectExifOrientation, ColorManagementMode::DoNotColorManage).get();
        const auto grey = SoftwareBitmap::Convert(picture, BitmapPixelFormat::Gray8);
        const auto faces = FaceDetector::CreateAsync().get().DetectFacesAsync(grey).get();
        const double pw = grey.PixelWidth(), ph = grey.PixelHeight();
        printf("[");
        bool first = true;
        for (const auto& face : faces) {
            const BitmapBounds b = face.FaceBox();
            printf("%s[%.4f,%.4f,%.4f,%.4f]", first ? "" : ",", b.X / pw, b.Y / ph, (b.X + b.Width) / pw, (b.Y + b.Height) / ph);
            first = false;
        }
        printf("]\n");
        return 0;
    } catch (const hresult_error& e) {
        fprintf(stderr, "0x%08x\n", (unsigned)e.code().value);
        return 1;
    } catch (const std::exception& e) {
        fprintf(stderr, "%s\n", e.what());
        return 1;
    }
}
