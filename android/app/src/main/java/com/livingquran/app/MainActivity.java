package com.livingquran.app;

import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LivingQuranNativePlugin.class);
        super.onCreate(savedInstanceState);

        // Allow programmatic Arabic -> Translation and consecutive ayah transitions
        // without Android WebView blocking el.play() after setTimeout/ended events.
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
        }

        // Route hardware/gesture Back button to the app so open sheets/popups close first,
        // then Reader returns to Home, and only Home exits the app.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (!LivingQuranNativePlugin.dispatchBackButton()) {
                    finish();
                }
            }
        });
    }
}
