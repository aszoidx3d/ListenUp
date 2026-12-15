package com.aszoid.listenup.media;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.media.app.NotificationCompat.MediaStyle;

import com.aszoid.listenup.MainActivity;
import com.aszoid.listenup.R;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Foreground service that owns the MediaSession for the web player.
 * Actual decoding/playback stays in the WebView; this service keeps the
 * process alive and forwards notification / lock-screen / headset actions
 * to the renderer through {@link MediaSessionPlugin}.
 */
public class PlaybackService extends Service {
  private static final String TAG = "ListenUpPlayback";

  public static final String ACTION_START = "com.aszoid.listenup.media.START";
  public static final String ACTION_UPDATE = "com.aszoid.listenup.media.UPDATE";
  public static final String ACTION_STATE = "com.aszoid.listenup.media.STATE";
  public static final String ACTION_STOP = "com.aszoid.listenup.media.STOP";
  public static final String ACTION_DISMISS = "com.aszoid.listenup.media.DISMISS";
  public static final String ACTION_TOGGLE = "com.aszoid.listenup.media.TOGGLE";
  public static final String ACTION_NEXT = "com.aszoid.listenup.media.NEXT";
  public static final String ACTION_PREVIOUS = "com.aszoid.listenup.media.PREVIOUS";

  public static final String EXTRA_TITLE = "title";
  public static final String EXTRA_ARTIST = "artist";
  public static final String EXTRA_ALBUM = "album";
  public static final String EXTRA_ARTWORK_URL = "artworkUrl";
  public static final String EXTRA_DURATION = "durationMs";
  public static final String EXTRA_POSITION = "positionMs";
  public static final String EXTRA_PLAYING = "playing";
  public static final String EXTRA_CAN_NEXT = "canNext";
  public static final String EXTRA_CAN_PREVIOUS = "canPrevious";

  private static final String CHANNEL_ID = "listenup_playback";
  private static final int NOTIFICATION_ID = 0x4C4E52;
  private static final int PENDING_FLAGS =
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
  private static final long MAX_ARTWORK_BYTES = 4L * 1024L * 1024L;

  private static volatile boolean running = false;

  private MediaSessionCompat session;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final ExecutorService artworkExecutor = Executors.newSingleThreadExecutor();

  private String title = "";
  private String artist = "";
  private String album = "";
  private String artworkUrl = null;
  private String artworkLoadedUrl = null;
  private Bitmap artwork = null;
  private long durationMs = 0;
  private long positionMs = 0;
  private boolean playing = false;
  private boolean canNext = true;
  private boolean canPrevious = true;

  public static boolean isRunning() {
    return running;
  }

  public static Intent buildIntent(Context context, String action) {
    Intent intent = new Intent(context, PlaybackService.class);
    intent.setAction(action);
    return intent;
  }

  @Override
  public void onCreate() {
    super.onCreate();
    running = true;
    createChannel();
    session = new MediaSessionCompat(this, "Listen Up");
    session.setFlags(
        MediaSessionCompat.FLAG_HANDLES_MEDIA_BUTTONS
            | MediaSessionCompat.FLAG_HANDLES_TRANSPORT_CONTROLS);
    session.setMediaButtonReceiver(
        PendingIntent.getService(
            this, 1, buildIntent(this, Intent.ACTION_MEDIA_BUTTON), PENDING_FLAGS));
    session.setCallback(
        new MediaSessionCompat.Callback() {
          @Override
          public void onPlay() {
            emit("play", -1);
          }

          @Override
          public void onPause() {
            emit("pause", -1);
          }

          @Override
          public void onSkipToNext() {
            emit("next", -1);
          }

          @Override
          public void onSkipToPrevious() {
            emit("previous", -1);
          }

          @Override
          public void onSeekTo(long pos) {
            emit("seek", pos);
          }

          @Override
          public void onStop() {
            emit("stop", -1);
          }
        });
    session.setActive(true);
    updatePlaybackState();
  }

  @Override
  public int onStartCommand(@Nullable Intent intent, int flags, int startId) {
    String action = intent == null || intent.getAction() == null ? ACTION_START : intent.getAction();
    if (intent != null) readExtras(intent);

    switch (action) {
      case ACTION_START:
      case ACTION_UPDATE:
      case ACTION_STATE:
        ensureForeground();
        publish();
        break;
      case ACTION_TOGGLE:
        // optimistic flip so the notification reacts before the renderer answers
        playing = !playing;
        ensureForeground();
        publish();
        emit(playing ? "play" : "pause", -1);
        break;
      case ACTION_NEXT:
        emit("next", -1);
        break;
      case ACTION_PREVIOUS:
        emit("previous", -1);
        break;
      case ACTION_DISMISS:
        emit("stop", -1);
        shutdown();
        break;
      case ACTION_STOP:
        shutdown();
        break;
      case Intent.ACTION_MEDIA_BUTTON:
        androidx.media.session.MediaButtonReceiver.handleIntent(session, intent);
        break;
      default:
        ensureForeground();
        publish();
        break;
    }
    return START_STICKY;
  }

  private void readExtras(Intent intent) {
    if (intent.hasExtra(EXTRA_TITLE)) title = safe(intent.getStringExtra(EXTRA_TITLE));
    if (intent.hasExtra(EXTRA_ARTIST)) artist = safe(intent.getStringExtra(EXTRA_ARTIST));
    if (intent.hasExtra(EXTRA_ALBUM)) album = safe(intent.getStringExtra(EXTRA_ALBUM));
    if (intent.hasExtra(EXTRA_ARTWORK_URL)) artworkUrl = intent.getStringExtra(EXTRA_ARTWORK_URL);
    if (intent.hasExtra(EXTRA_DURATION)) durationMs = intent.getLongExtra(EXTRA_DURATION, 0);
    if (intent.hasExtra(EXTRA_POSITION)) positionMs = intent.getLongExtra(EXTRA_POSITION, 0);
    if (intent.hasExtra(EXTRA_PLAYING)) playing = intent.getBooleanExtra(EXTRA_PLAYING, false);
    if (intent.hasExtra(EXTRA_CAN_NEXT)) canNext = intent.getBooleanExtra(EXTRA_CAN_NEXT, true);
    if (intent.hasExtra(EXTRA_CAN_PREVIOUS))
      canPrevious = intent.getBooleanExtra(EXTRA_CAN_PREVIOUS, true);
  }

  private static String safe(String value) {
    return value == null ? "" : value;
  }

  private void publish() {
    loadArtworkIfNeeded();
    session.setMetadata(
        new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artist)
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, album)
            .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, Math.max(0, durationMs))
            .putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, artwork)
            .build());
    updatePlaybackState();
    notifyNow();
  }

  private void updatePlaybackState() {
    if (session == null) return;
    long actions =
        PlaybackStateCompat.ACTION_PLAY
            | PlaybackStateCompat.ACTION_PAUSE
            | PlaybackStateCompat.ACTION_PLAY_PAUSE
            | PlaybackStateCompat.ACTION_SEEK_TO
            | PlaybackStateCompat.ACTION_STOP;
    if (canNext) actions |= PlaybackStateCompat.ACTION_SKIP_TO_NEXT;
    if (canPrevious) actions |= PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS;
    int state = playing ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED;
    session.setPlaybackState(
        new PlaybackStateCompat.Builder()
            .setActions(actions)
            .setState(state, Math.max(0L, positionMs), playing ? 1f : 0f)
            .build());
  }

  private void ensureForeground() {
    int type =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
            ? android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            : 0;
    try {
      ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(), type);
    } catch (Exception error) {
      Log.w(TAG, "could not enter foreground", error);
    }
  }

  private void notifyNow() {
    NotificationManager manager = getSystemService(NotificationManager.class);
    if (manager != null) manager.notify(NOTIFICATION_ID, buildNotification());
  }

  private Notification buildNotification() {
    Intent open = new Intent(this, MainActivity.class);
    open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    PendingIntent contentIntent =
        PendingIntent.getActivity(this, 2, open, PENDING_FLAGS);

    NotificationCompat.Builder builder =
        new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_listenup)
            .setContentTitle(title.isEmpty() ? getString(R.string.app_name) : title)
            .setContentText(artist)
            .setContentIntent(contentIntent)
            .setDeleteIntent(
                PendingIntent.getService(
                    this, 3, buildIntent(this, ACTION_DISMISS), PENDING_FLAGS))
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setOngoing(playing)
            .setSilent(true);

    if (artwork != null) builder.setLargeIcon(artwork);

    java.util.List<Integer> compact = new java.util.ArrayList<>();
    if (canPrevious) {
      compact.add(0);
      builder.addAction(
          R.drawable.ic_media_previous,
          getString(R.string.media_previous),
          PendingIntent.getService(this, 4, buildIntent(this, ACTION_PREVIOUS), PENDING_FLAGS));
    }
    compact.add(compact.size());
    builder.addAction(
        playing ? R.drawable.ic_media_pause : R.drawable.ic_media_play,
        getString(playing ? R.string.media_pause : R.string.media_play),
        PendingIntent.getService(this, 5, buildIntent(this, ACTION_TOGGLE), PENDING_FLAGS));
    if (canNext) {
      compact.add(compact.size());
      builder.addAction(
          R.drawable.ic_media_next,
          getString(R.string.media_next),
          PendingIntent.getService(this, 6, buildIntent(this, ACTION_NEXT), PENDING_FLAGS));
    }

    int[] compactView = new int[compact.size()];
    for (int i = 0; i < compact.size(); i++) compactView[i] = compact.get(i);
    builder.setStyle(
        new MediaStyle()
            .setMediaSession(session.getSessionToken())
            .setShowActionsInCompactView(compactView));

    return builder.build();
  }

  private void loadArtworkIfNeeded() {
    final String url = artworkUrl;
    if (url == null || url.isEmpty() || url.equals(artworkLoadedUrl)) return;
    if (!url.startsWith("https://") && !url.startsWith("http://")) return;
    artworkLoadedUrl = url;
    artworkExecutor.execute(
        () -> {
          Bitmap bitmap = download(url);
          if (bitmap == null) return;
          main.post(
              () -> {
                if (url.equals(artworkLoadedUrl)) {
                  artwork = bitmap;
                  publish();
                }
              });
        });
  }

  private static Bitmap download(String url) {
    HttpURLConnection connection = null;
    try {
      connection = (HttpURLConnection) new URL(url).openConnection();
      connection.setConnectTimeout(8000);
      connection.setReadTimeout(8000);
      connection.setInstanceFollowRedirects(true);
      connection.setRequestProperty("User-Agent", "ListenUp/Android");
      int status = connection.getResponseCode();
      if (status < 200 || status >= 300) return null;
      if (connection.getContentLengthLong() > MAX_ARTWORK_BYTES) return null;
      try (InputStream stream = connection.getInputStream()) {
        return BitmapFactory.decodeStream(stream);
      }
    } catch (Exception error) {
      Log.d(TAG, "artwork download failed: " + error.getMessage());
      return null;
    } finally {
      if (connection != null) connection.disconnect();
    }
  }

  private void createChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
    NotificationManager manager = getSystemService(NotificationManager.class);
    if (manager == null) return;
    NotificationChannel channel =
        new NotificationChannel(CHANNEL_ID, getString(R.string.media_channel_name),
            NotificationManager.IMPORTANCE_LOW);
    channel.setDescription(getString(R.string.media_channel_description));
    channel.setShowBadge(false);
    channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
    manager.createNotificationChannel(channel);
  }

  private void emit(final String action, final long position) {
    MediaSessionPlugin.dispatch(action, position);
  }

  private void shutdown() {
    try {
      if (session != null) session.setActive(false);
    } catch (Exception ignored) {
    }
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
    running = false;
    stopSelf();
  }

  @Override
  public void onTaskRemoved(Intent rootIntent) {
    // the WebView (and therefore the audio) dies with the task
    shutdown();
    super.onTaskRemoved(rootIntent);
  }

  @Override
  public void onDestroy() {
    running = false;
    main.removeCallbacksAndMessages(null);
    artworkExecutor.shutdownNow();
    if (session != null) {
      session.release();
      session = null;
    }
    super.onDestroy();
  }

  @Nullable
  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }
}
