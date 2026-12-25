package com.lumenpdf.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

import androidx.core.content.IntentCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LumenNativePlugin.class);
        super.onCreate(savedInstanceState);
        normalize(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        normalize(intent);
        super.onNewIntent(intent);
    }

    /** "Compartir → Lumen PDF" (ACTION_SEND) se trata igual que "Abrir con" (ACTION_VIEW) */
    private void normalize(Intent intent) {
        if (intent == null) return;
        if (Intent.ACTION_SEND.equals(intent.getAction())) {
            Uri stream = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (stream != null) {
                intent.setAction(Intent.ACTION_VIEW);
                intent.setData(stream);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }
        }
    }
}
