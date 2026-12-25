// LumenThumb.dll — proveedor de miniaturas (IThumbnailProvider) para archivos PDF.
//
// Renderiza la primera página con la API del sistema Windows.Data.Pdf (Windows 10/11),
// por lo que no depende de ninguna librería externa. El Explorador de archivos le pasa el
// contenido del PDF y recibe un HBITMAP; Windows pinta el icono de la app encima (la
// "cuña" abajo a la derecha), igual que hace VLC con los vídeos.
//
// CLSID: {7B1C6E3A-2D41-4B8E-9C55-5A3F0E8D1A42}  (debe coincidir con electron/main.cjs)

#include <windows.h>
#include <propsys.h>
#include <shlwapi.h>
#include <shcore.h>
#include <thumbcache.h>
#include <wincodec.h>
#include <new>
#include <thread>
#include <vector>

#include <winrt/base.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Storage.Streams.h>
#include <winrt/Windows.Data.Pdf.h>
#include <winrt/Windows.UI.h>

using namespace winrt;
using namespace Windows::Storage::Streams;
using namespace Windows::Data::Pdf;

// {7B1C6E3A-2D41-4B8E-9C55-5A3F0E8D1A42}
static const CLSID CLSID_LumenThumb = {0x7B1C6E3A, 0x2D41, 0x4B8E, {0x9C, 0x55, 0x5A, 0x3F, 0x0E, 0x8D, 0x1A, 0x42}};

static HMODULE g_module = nullptr;
static LONG g_objects = 0;
static LONG g_locks = 0;

// ---------------------------------------------------------------------------
// Render: bytes de PDF -> bytes de PNG (en un hilo propio con apartamento MTA,
// porque IAsyncOperation::get() no debe bloquear un hilo STA).
// ---------------------------------------------------------------------------
static bool RenderFirstPagePng(const std::vector<uint8_t>& pdf, UINT maxSide, std::vector<uint8_t>& pngOut)
{
    bool ok = false;
    std::thread worker([&]() {
        try {
            init_apartment(apartment_type::multi_threaded);

            InMemoryRandomAccessStream src;
            {
                DataWriter w(src);
                w.WriteBytes(array_view<const uint8_t>(pdf.data(), pdf.data() + pdf.size()));
                w.StoreAsync().get();
                w.FlushAsync().get();
                w.DetachStream();
            }
            src.Seek(0);

            PdfDocument doc = PdfDocument::LoadFromStreamAsync(src).get();
            if (doc.PageCount() == 0) return;
            PdfPage page = doc.GetPage(0);

            const auto size = page.Size();
            if (size.Width <= 0 || size.Height <= 0) return;
            UINT w, h;
            if (size.Width >= size.Height) {
                w = maxSide;
                h = static_cast<UINT>(maxSide * size.Height / size.Width + 0.5);
            } else {
                h = maxSide;
                w = static_cast<UINT>(maxSide * size.Width / size.Height + 0.5);
            }
            if (w == 0) w = 1;
            if (h == 0) h = 1;

            PdfPageRenderOptions opts;
            opts.DestinationWidth(w);
            opts.DestinationHeight(h);
            opts.BackgroundColor(Windows::UI::Color{255, 255, 255, 255});

            InMemoryRandomAccessStream out;
            page.RenderToStreamAsync(out, opts).get();

            const uint64_t len = out.Size();
            if (len == 0 || len > (64ull << 20)) return;
            out.Seek(0);
            DataReader r(out);
            r.LoadAsync(static_cast<uint32_t>(len)).get();
            pngOut.resize(static_cast<size_t>(len));
            r.ReadBytes(array_view<uint8_t>(pngOut.data(), pngOut.data() + pngOut.size()));
            ok = true;
        } catch (...) {
            ok = false;
        }
    });
    worker.join();
    return ok;
}

// PNG en memoria -> HBITMAP 32 bpp premultiplicado (WTSAT_ARGB)
static HRESULT PngToHBitmap(const std::vector<uint8_t>& png, HBITMAP* phbmp)
{
    *phbmp = nullptr;
    com_ptr<IWICImagingFactory> factory;
    HRESULT hr = CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(factory.put()));
    if (FAILED(hr)) return hr;

    com_ptr<IStream> stream;
    stream.attach(SHCreateMemStream(png.data(), static_cast<UINT>(png.size())));
    if (!stream) return E_OUTOFMEMORY;

    com_ptr<IWICBitmapDecoder> decoder;
    hr = factory->CreateDecoderFromStream(stream.get(), nullptr, WICDecodeMetadataCacheOnDemand, decoder.put());
    if (FAILED(hr)) return hr;

    com_ptr<IWICBitmapFrameDecode> frame;
    hr = decoder->GetFrame(0, frame.put());
    if (FAILED(hr)) return hr;

    com_ptr<IWICFormatConverter> conv;
    hr = factory->CreateFormatConverter(conv.put());
    if (FAILED(hr)) return hr;
    hr = conv->Initialize(frame.get(), GUID_WICPixelFormat32bppPBGRA, WICBitmapDitherTypeNone, nullptr, 0.0, WICBitmapPaletteTypeCustom);
    if (FAILED(hr)) return hr;

    UINT w = 0, h = 0;
    hr = conv->GetSize(&w, &h);
    if (FAILED(hr) || w == 0 || h == 0) return FAILED(hr) ? hr : E_FAIL;

    BITMAPINFO bi = {};
    bi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    bi.bmiHeader.biWidth = static_cast<LONG>(w);
    bi.bmiHeader.biHeight = -static_cast<LONG>(h); // de arriba hacia abajo
    bi.bmiHeader.biPlanes = 1;
    bi.bmiHeader.biBitCount = 32;
    bi.bmiHeader.biCompression = BI_RGB;

    void* bits = nullptr;
    HDC dc = GetDC(nullptr);
    HBITMAP bmp = CreateDIBSection(dc, &bi, DIB_RGB_COLORS, &bits, nullptr, 0);
    ReleaseDC(nullptr, dc);
    if (!bmp) return E_OUTOFMEMORY;

    hr = conv->CopyPixels(nullptr, w * 4, w * h * 4, static_cast<BYTE*>(bits));
    if (FAILED(hr)) {
        DeleteObject(bmp);
        return hr;
    }
    *phbmp = bmp;
    return S_OK;
}

// ---------------------------------------------------------------------------
// Objeto COM
// ---------------------------------------------------------------------------
class LumenThumbProvider : public IInitializeWithStream, public IThumbnailProvider
{
public:
    LumenThumbProvider() : m_ref(1) { InterlockedIncrement(&g_objects); }
    ~LumenThumbProvider() { InterlockedDecrement(&g_objects); }

    // IUnknown
    IFACEMETHODIMP QueryInterface(REFIID riid, void** ppv) override
    {
        if (!ppv) return E_POINTER;
        *ppv = nullptr;
        if (riid == IID_IUnknown || riid == IID_IInitializeWithStream) *ppv = static_cast<IInitializeWithStream*>(this);
        else if (riid == IID_IThumbnailProvider) *ppv = static_cast<IThumbnailProvider*>(this);
        else return E_NOINTERFACE;
        AddRef();
        return S_OK;
    }
    IFACEMETHODIMP_(ULONG) AddRef() override { return InterlockedIncrement(&m_ref); }
    IFACEMETHODIMP_(ULONG) Release() override
    {
        ULONG r = InterlockedDecrement(&m_ref);
        if (r == 0) delete this;
        return r;
    }

    // IInitializeWithStream: se lee TODO el PDF en memoria aquí (hilo del llamador) para no pasar
    // el IStream a otro apartamento COM.
    IFACEMETHODIMP Initialize(IStream* pstm, DWORD) override
    {
        if (!pstm) return E_INVALIDARG;
        if (!m_data.empty()) return HRESULT_FROM_WIN32(ERROR_ALREADY_INITIALIZED);

        STATSTG st = {};
        if (SUCCEEDED(pstm->Stat(&st, STATFLAG_NONAME)) && st.cbSize.QuadPart > (256ull << 20)) return E_FAIL; // > 256 MB: sin miniatura

        LARGE_INTEGER zero = {};
        pstm->Seek(zero, STREAM_SEEK_SET, nullptr);
        std::vector<uint8_t> buf;
        uint8_t chunk[64 * 1024];
        for (;;) {
            ULONG read = 0;
            HRESULT hr = pstm->Read(chunk, sizeof(chunk), &read);
            if (read) buf.insert(buf.end(), chunk, chunk + read);
            if (FAILED(hr) || read == 0) break;
        }
        if (buf.empty()) return E_FAIL;
        m_data = std::move(buf);
        return S_OK;
    }

    // IThumbnailProvider
    IFACEMETHODIMP GetThumbnail(UINT cx, HBITMAP* phbmp, WTS_ALPHATYPE* pdwAlpha) override
    {
        if (!phbmp || !pdwAlpha) return E_POINTER;
        *phbmp = nullptr;
        if (m_data.empty()) return E_UNEXPECTED;
        if (cx == 0) cx = 256;
        if (cx > 1024) cx = 1024;

        std::vector<uint8_t> png;
        if (!RenderFirstPagePng(m_data, cx, png)) return E_FAIL;
        HRESULT hr = PngToHBitmap(png, phbmp);
        if (SUCCEEDED(hr)) *pdwAlpha = WTSAT_ARGB;
        return hr;
    }

private:
    LONG m_ref;
    std::vector<uint8_t> m_data;
};

class Factory : public IClassFactory
{
public:
    IFACEMETHODIMP QueryInterface(REFIID riid, void** ppv) override
    {
        if (riid == IID_IUnknown || riid == IID_IClassFactory) {
            *ppv = static_cast<IClassFactory*>(this);
            AddRef();
            return S_OK;
        }
        *ppv = nullptr;
        return E_NOINTERFACE;
    }
    IFACEMETHODIMP_(ULONG) AddRef() override { return 2; }   // objeto estático
    IFACEMETHODIMP_(ULONG) Release() override { return 1; }
    IFACEMETHODIMP CreateInstance(IUnknown* outer, REFIID riid, void** ppv) override
    {
        if (outer) return CLASS_E_NOAGGREGATION;
        auto* p = new (std::nothrow) LumenThumbProvider();
        if (!p) return E_OUTOFMEMORY;
        HRESULT hr = p->QueryInterface(riid, ppv);
        p->Release();
        return hr;
    }
    IFACEMETHODIMP LockServer(BOOL lock) override
    {
        if (lock) InterlockedIncrement(&g_locks);
        else InterlockedDecrement(&g_locks);
        return S_OK;
    }
};

static Factory g_factory;

STDAPI DllGetClassObject(REFCLSID clsid, REFIID riid, void** ppv)
{
    if (clsid != CLSID_LumenThumb) return CLASS_E_CLASSNOTAVAILABLE;
    return g_factory.QueryInterface(riid, ppv);
}

STDAPI DllCanUnloadNow()
{
    return (g_objects == 0 && g_locks == 0) ? S_OK : S_FALSE;
}

BOOL APIENTRY DllMain(HMODULE module, DWORD reason, LPVOID)
{
    if (reason == DLL_PROCESS_ATTACH) {
        g_module = module;
        DisableThreadLibraryCalls(module);
    }
    return TRUE;
}
