package com.aszoid.listenup;

import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.aszoid.listenup.media.MediaSessionPlugin;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  protected void onCreate(Bundle savedInstanceState) {
    registerPlugin(MediaSessionPlugin.class);
    super.onCreate(savedInstanceState);

    // Capacitor/AndroidX route system back through OnBackPressedDispatcher.
    // Registering a callback is more reliable than overriding the deprecated
    // Activity.onBackPressed(), which newer AndroidX versions can bypass.
    getOnBackPressedDispatcher()
        .addCallback(
            this,
            new OnBackPressedCallback(true) {
              @Override
              public void handleOnBackPressed() {
                forwardBackToWeb();
              }
            });
  }

  /**
   * Ask the renderer to perform the same action as the in-app back button.
   * The web app calls preventDefault() on "androidback" when it closes the
   * player, a modal, the queue, or navigates back. Only an unhandled back
   * finishes the activity.
   */
  private void forwardBackToWeb() {
    Bridge bridge = getBridge();
    WebView webView = bridge == null ? null : bridge.getWebView();
    if (webView == null) {
      finish();
      return;
    }

    // Return an actual boolean. A JS string "true" would be delivered as
    // "\"true\"" and must never be compared as a plain "true".
    final String script =
        "(function(){"
            + "var e=new CustomEvent('androidback',{cancelable:true,bubbles:true});"
            + "var handled=!window.dispatchEvent(e)||e.defaultPrevented;"
            + "return !!handled;"
            + "})()";

    webView.evaluateJavascript(
        script,
        value -> {
          String normalized = value == null ? "" : value.replace("\"", "").trim();
          if (!"true".equals(normalized)) {
            runOnUiThread(this::finish);
          }
        });
  }
}
