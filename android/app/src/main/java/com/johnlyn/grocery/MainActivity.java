package com.johnlyn.grocery;

import android.content.Intent;
import android.os.Bundle;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final String ACTION_NEW_LIST = "com.johnlyn.grocery.action.NEW_LIST";
    private static final String ACTION_RESUME_SHOPPING = "com.johnlyn.grocery.action.RESUME_SHOPPING";
    private String pendingShortcut = null;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        super.onCreate(savedInstanceState);

        WindowInsetsControllerCompat insetsController =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        // The status bar overlays the green hero, so use light icons for contrast.
        insetsController.setAppearanceLightStatusBars(false);

        captureShortcut(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureShortcut(intent);
        dispatchPendingShortcut();
    }

    @Override
    public void onStart() {
        super.onStart();
        dispatchPendingShortcut();
    }

    private void captureShortcut(Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        if (ACTION_NEW_LIST.equals(action)) {
            pendingShortcut = "new-list";
        } else if (ACTION_RESUME_SHOPPING.equals(action)) {
            pendingShortcut = "resume-shopping";
        }
    }

    private void dispatchPendingShortcut() {
        if (pendingShortcut == null || getBridge() == null || getBridge().getWebView() == null) return;
        String shortcut = pendingShortcut;
        pendingShortcut = null;
        getBridge().getWebView().post(() ->
            getBridge().getWebView().evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('app-shortcut', { detail: '" + shortcut + "' }));",
                null
            )
        );
    }
}
