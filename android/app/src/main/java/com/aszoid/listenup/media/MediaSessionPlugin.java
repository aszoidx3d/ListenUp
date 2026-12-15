package com.aszoid.listenup.media;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Bridges the web player to a native MediaSession so Android shows playback
 * controls on the lock screen, in the notification shade, on Bluetooth
 * devices and in the media output switcher.
 */
@CapacitorPlugin(name = "ListenUpMedia")
public class MediaSessionPlugin extends Plugin {
  private static final int NOTIFICATION_PERMISSION_REQUEST = 0x4C4E;

  private static volatile MediaSessionPlugin instance;

  @Override
  public void load() {
    instance = this;
    requestNotificationPermission();
  }

  private void requestNotificationPermission() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
    try {
      Activity activity = getActivity();
      if (activity == null) return;
      if (ContextCompat.checkSelfPermission(activity, Manifest.permission.POST_NOTIFICATIONS)
          == PackageManager.PERMISSION_GRANTED) return;
      ActivityCompat.requestPermissions(
          activity,
          new String[] {Manifest.permission.POST_NOTIFICATIONS},
          NOTIFICATION_PERMISSION_REQUEST);
    } catch (Exception ignored) {
      // notifications stay hidden until the user grants the permission
    }
  }

  @PluginMethod
  public void start(PluginCall call) {
    send(PlaybackService.ACTION_START, call);
    call.resolve();
  }

  @PluginMethod
  public void update(PluginCall call) {
    if (!PlaybackService.isRunning()) {
      call.resolve();
      return;
    }
    send(PlaybackService.ACTION_UPDATE, call);
    call.resolve();
  }

  @PluginMethod
  public void setState(PluginCall call) {
    // Always deliver state updates: ACTION_STATE re-enters foreground and
    // republishes the notification if the service was stopped while playing.
    send(PlaybackService.ACTION_STATE, call);
    call.resolve();
  }

  private void send(String action, PluginCall call) {
    Intent intent = PlaybackService.buildIntent(getContext(), action);
    writeExtras(intent, call);
    try {
      ContextCompat.startForegroundService(getContext(), intent);
    } catch (Exception error) {
      // Android may refuse a foreground-service start from the background; the
      // player keeps running, it just loses the notification until next update
    }
  }

  @PluginMethod
  public void stop(PluginCall call) {
    if (PlaybackService.isRunning()) {
      Intent intent = PlaybackService.buildIntent(getContext(), PlaybackService.ACTION_STOP);
      try {
        getContext().startService(intent);
      } catch (Exception error) {
        // background apps may not start services on Android 12+; stopping the
        // service directly still tears the session and notification down
        getContext().stopService(intent);
      }
    }
    call.resolve();
  }

  private void writeExtras(Intent intent, PluginCall call) {
    if (call.hasOption(PlaybackService.EXTRA_TITLE))
      intent.putExtra(PlaybackService.EXTRA_TITLE, call.getString(PlaybackService.EXTRA_TITLE, ""));
    if (call.hasOption(PlaybackService.EXTRA_ARTIST))
      intent.putExtra(
          PlaybackService.EXTRA_ARTIST, call.getString(PlaybackService.EXTRA_ARTIST, ""));
    if (call.hasOption(PlaybackService.EXTRA_ALBUM))
      intent.putExtra(PlaybackService.EXTRA_ALBUM, call.getString(PlaybackService.EXTRA_ALBUM, ""));
    if (call.hasOption(PlaybackService.EXTRA_ARTWORK_URL)) {
      String artwork = call.getString(PlaybackService.EXTRA_ARTWORK_URL, null);
      if (artwork != null) intent.putExtra(PlaybackService.EXTRA_ARTWORK_URL, artwork);
    }
    if (call.hasOption(PlaybackService.EXTRA_DURATION))
      intent.putExtra(
          PlaybackService.EXTRA_DURATION,
          (long) call.getDouble(PlaybackService.EXTRA_DURATION, 0d).doubleValue());
    if (call.hasOption(PlaybackService.EXTRA_POSITION))
      intent.putExtra(
          PlaybackService.EXTRA_POSITION,
          (long) call.getDouble(PlaybackService.EXTRA_POSITION, 0d).doubleValue());
    if (call.hasOption(PlaybackService.EXTRA_PLAYING))
      intent.putExtra(
          PlaybackService.EXTRA_PLAYING, call.getBoolean(PlaybackService.EXTRA_PLAYING, false));
    if (call.hasOption(PlaybackService.EXTRA_CAN_NEXT))
      intent.putExtra(
          PlaybackService.EXTRA_CAN_NEXT, call.getBoolean(PlaybackService.EXTRA_CAN_NEXT, true));
    if (call.hasOption(PlaybackService.EXTRA_CAN_PREVIOUS))
      intent.putExtra(
          PlaybackService.EXTRA_CAN_PREVIOUS,
          call.getBoolean(PlaybackService.EXTRA_CAN_PREVIOUS, true));
  }

  /** Called by {@link PlaybackService} when the user uses a media control. */
  static void dispatch(final String action, final long positionMs) {
    final MediaSessionPlugin plugin = instance;
    if (plugin == null) return;
    new Handler(Looper.getMainLooper())
        .post(
            () -> {
              JSObject data = new JSObject();
              data.put("action", action);
              if (positionMs >= 0) data.put("positionMs", positionMs);
              try {
                plugin.notifyListeners("action", data);
              } catch (Exception ignored) {
                // renderer is gone; nothing to forward
              }
            });
  }
}
