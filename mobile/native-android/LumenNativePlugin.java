package com.lumenpdf.app;

import android.app.Activity;
import android.content.Context;
import android.content.pm.ActivityInfo;
import android.os.Build;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.provider.OpenableColumns;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.FileOutputStream;

/** Puente nativo: impresión del sistema y nombre real de los PDF recibidos (content://). */
@CapacitorPlugin(name = "LumenNative")
public class LumenNativePlugin extends Plugin {

    /** Abre el servicio de impresión de Android: impresora, copias, papel, color, rango de páginas… */
    @PluginMethod
    public void printPdf(final PluginCall call) {
        final String b64 = call.getString("base64");
        final String name = call.getString("name", "documento.pdf");
        if (b64 == null) {
            call.reject("Sin datos para imprimir");
            return;
        }
        final byte[] data = Base64.decode(b64, Base64.DEFAULT);
        getActivity().runOnUiThread(() -> {
            try {
                PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                pm.print(name, new PdfAdapter(data, name), new PrintAttributes.Builder().build());
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    /**
     * Modo presentación: pantalla completa inmersiva (sin barra de estado ni de navegación;
     * se muestran un instante al deslizar desde el borde) y orientación automática por sensor,
     * aunque la rotación del sistema esté bloqueada. Si la primera página es apaisada, arranca en horizontal.
     */
    @PluginMethod
    public void setPresentation(final PluginCall call) {
        final boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        final boolean landscape = Boolean.TRUE.equals(call.getBoolean("landscape", false));
        getActivity().runOnUiThread(() -> {
            try {
                Activity a = getActivity();
                Window w = a.getWindow();
                WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
                if (enabled) {
                    WindowCompat.setDecorFitsSystemWindows(w, false);
                    if (Build.VERSION.SDK_INT >= 28) {
                        WindowManager.LayoutParams lp = w.getAttributes();
                        lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                        w.setAttributes(lp);
                    }
                    c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    c.hide(WindowInsetsCompat.Type.systemBars());
                    a.setRequestedOrientation(landscape
                            ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                            : ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
                } else {
                    c.show(WindowInsetsCompat.Type.systemBars());
                    WindowCompat.setDecorFitsSystemWindows(w, true);
                    if (Build.VERSION.SDK_INT >= 28) {
                        WindowManager.LayoutParams lp = w.getAttributes();
                        lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
                        w.setAttributes(lp);
                    }
                    a.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                }
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    /** Sale de Lumen y regresa a la app que lo abrió (Android trae al frente la tarea anterior) */
    @PluginMethod
    public void closeToPrevious(final PluginCall call) {
        getActivity().runOnUiThread(() -> {
            call.resolve();
            getActivity().finishAndRemoveTask();
        });
    }

    /** Nombre visible de un URI content:// (los URI no suelen terminar en el nombre del archivo) */
    @PluginMethod
    public void describeUri(PluginCall call) {
        String uri = call.getString("uri");
        JSObject out = new JSObject();
        if (uri != null) {
            try (Cursor c = getContext().getContentResolver().query(Uri.parse(uri), null, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    int i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (i >= 0) out.put("name", c.getString(i));
                }
            } catch (Exception ignored) {
                /* sin nombre: la app usará uno por defecto */
            }
        }
        call.resolve(out);
    }

    private static class PdfAdapter extends PrintDocumentAdapter {
        private final byte[] data;
        private final String name;

        PdfAdapter(byte[] data, String name) {
            this.data = data;
            this.name = name;
        }

        @Override
        public void onLayout(PrintAttributes oldA, PrintAttributes newA, CancellationSignal cancel, LayoutResultCallback cb, Bundle extras) {
            if (cancel.isCanceled()) {
                cb.onLayoutCancelled();
                return;
            }
            PrintDocumentInfo info = new PrintDocumentInfo.Builder(name)
                    .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                    .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
                    .build();
            cb.onLayoutFinished(info, true);
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor dest, CancellationSignal cancel, WriteResultCallback cb) {
            try (FileOutputStream out = new FileOutputStream(dest.getFileDescriptor())) {
                out.write(data);
                cb.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
            } catch (Exception e) {
                cb.onWriteFailed(e.getMessage());
            }
        }
    }
}
