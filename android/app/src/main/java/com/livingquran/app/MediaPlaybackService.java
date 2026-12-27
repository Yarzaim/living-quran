package com.livingquran.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.media.app.NotificationCompat.MediaStyle;

/**
 * Foreground MediaPlaybackService for Living Quran.
 *
 * IMPORTANT: Audio playback runs inside Chromium WebView's <audio> elements,
 * which natively manage Android AudioFocus via org.chromium.content.browser.AudioFocusDelegate
 * (automatically pausing for phone calls, alarms, or other media apps and resuming on
 * transient focus gain). This service intentionally does NOT call requestAudioFocus(),
 * because requesting a second AUDIOFOCUS_GAIN client in the same process steals focus
 * from WebView and causes immediate self-pausing / stutter loops.
 *
 * Responsibilities:
 * 1. Maintain a foregroundServiceType="mediaPlayback" notification so Android 15/16
 *    AudioHardening never mutes background playback.
 * 2. Publish lock-screen / notification MediaSessionCompat controls (Play/Pause/Prev/Next).
 * 3. Listen for ACTION_AUDIO_BECOMING_NOISY (headphone unplug / Bluetooth disconnect).
 * 4. Hold a PARTIAL_WAKE_LOCK while playing so screen-off playback and JS ayah transitions
 *    do not stall under Doze/CPU sleep.
 */
public class MediaPlaybackService extends Service {
    private static final String TAG = "LQ-MediaService";
    public static final String CHANNEL_ID = "living_quran_media_v1";
    public static final int NOTIFICATION_ID = 9301;

    public static final String ACTION_UPDATE = "com.livingquran.app.MEDIA_UPDATE";
    public static final String ACTION_STOP = "com.livingquran.app.MEDIA_STOP";
    public static final String ACTION_PLAY = "com.livingquran.app.MEDIA_PLAY";
    public static final String ACTION_PAUSE = "com.livingquran.app.MEDIA_PAUSE";
    public static final String ACTION_PREV = "com.livingquran.app.MEDIA_PREV";
    public static final String ACTION_NEXT = "com.livingquran.app.MEDIA_NEXT";

    public static final String EXTRA_IS_PLAYING = "isPlaying";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_ARTIST = "artist";
    public static final String EXTRA_ALBUM = "album";

    private static volatile boolean serviceRunning = false;

    public static boolean isServiceRunning() {
        return serviceRunning;
    }

    private MediaSessionCompat mediaSession;
    private PowerManager.WakeLock wakeLock;
    private boolean noisyReceiverRegistered = false;
    private boolean currentIsPlaying = false;
    private String currentTitle = "Living Quran";
    private String currentArtist = "Quran Recitation";
    private String currentAlbum = "Living Quran";

    private final BroadcastReceiver becomingNoisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                Log.i(TAG, "ACTION_AUDIO_BECOMING_NOISY -> pausing playback");
                LivingQuranNativePlugin.dispatchMediaAction("pause");
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        serviceRunning = true;
        createNotificationChannel();

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "LivingQuran:AudioPlayback");
            wakeLock.setReferenceCounted(false);
        }

        mediaSession = new MediaSessionCompat(this, "LivingQuranSession");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                LivingQuranNativePlugin.dispatchMediaAction("play");
            }

            @Override
            public void onPause() {
                LivingQuranNativePlugin.dispatchMediaAction("pause");
            }

            @Override
            public void onSkipToNext() {
                LivingQuranNativePlugin.dispatchMediaAction("next");
            }

            @Override
            public void onSkipToPrevious() {
                LivingQuranNativePlugin.dispatchMediaAction("previous");
            }

            @Override
            public void onStop() {
                LivingQuranNativePlugin.dispatchMediaAction("stop");
                stopSelf();
            }
        });
        mediaSession.setActive(true);

        IntentFilter noisyFilter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(becomingNoisyReceiver, noisyFilter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(becomingNoisyReceiver, noisyFilter);
        }
        noisyReceiverRegistered = true;
    }

    private void acquireWakeLock() {
        if (wakeLock != null && !wakeLock.isHeld()) {
            try {
                // Safety cap of 2 hours per continuous play acquisition; refreshed on updates
                wakeLock.acquire(2 * 60 * 60 * 1000L);
            } catch (Exception e) {
                Log.w(TAG, "Failed to acquire wakeLock: " + e.getMessage());
            }
        }
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_NOT_STICKY;
        String action = intent.getAction();
        if (action == null) return START_NOT_STICKY;

        switch (action) {
            case ACTION_UPDATE:
                currentIsPlaying = intent.getBooleanExtra(EXTRA_IS_PLAYING, false);
                String t = intent.getStringExtra(EXTRA_TITLE);
                String a = intent.getStringExtra(EXTRA_ARTIST);
                String al = intent.getStringExtra(EXTRA_ALBUM);
                if (t != null && !t.isEmpty()) currentTitle = t;
                if (a != null && !a.isEmpty()) currentArtist = a;
                if (al != null && !al.isEmpty()) currentAlbum = al;

                if (currentIsPlaying) {
                    acquireWakeLock();
                } else {
                    releaseWakeLock();
                }
                updateMediaSessionState();
                Notification notification = buildNotification();
                startForeground(NOTIFICATION_ID, notification);
                break;

            case ACTION_PLAY:
                LivingQuranNativePlugin.dispatchMediaAction("play");
                break;

            case ACTION_PAUSE:
                LivingQuranNativePlugin.dispatchMediaAction("pause");
                break;

            case ACTION_PREV:
                LivingQuranNativePlugin.dispatchMediaAction("previous");
                break;

            case ACTION_NEXT:
                LivingQuranNativePlugin.dispatchMediaAction("next");
                break;

            case ACTION_STOP:
                releaseWakeLock();
                stopForeground(true);
                stopSelf();
                break;

            default:
                break;
        }
        return START_NOT_STICKY;
    }

    private void updateMediaSessionState() {
        if (mediaSession == null) return;
        MediaMetadataCompat metadata = new MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, currentTitle)
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, currentArtist)
                .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, currentAlbum)
                .build();
        mediaSession.setMetadata(metadata);

        long actions = PlaybackStateCompat.ACTION_PLAY
                | PlaybackStateCompat.ACTION_PAUSE
                | PlaybackStateCompat.ACTION_PLAY_PAUSE
                | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS
                | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
                | PlaybackStateCompat.ACTION_STOP;

        int state = currentIsPlaying
                ? PlaybackStateCompat.STATE_PLAYING
                : PlaybackStateCompat.STATE_PAUSED;

        PlaybackStateCompat playbackState = new PlaybackStateCompat.Builder()
                .setActions(actions)
                .setState(state, PlaybackStateCompat.PLAYBACK_POSITION_UNKNOWN, currentIsPlaying ? 1.0f : 0f)
                .build();
        mediaSession.setPlaybackState(playbackState);
    }

    private PendingIntent serviceActionIntent(String action, int reqCode) {
        Intent i = new Intent(this, MediaPlaybackService.class);
        i.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getService(this, reqCode, i, flags);
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
                this,
                0,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        int playPauseIcon = currentIsPlaying
                ? android.R.drawable.ic_media_pause
                : android.R.drawable.ic_media_play;
        String playPauseLabel = currentIsPlaying ? "Pause" : "Play";
        String playPauseAction = currentIsPlaying ? ACTION_PAUSE : ACTION_PLAY;

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(currentTitle)
                .setContentText(currentArtist)
                .setSubText(currentAlbum)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentIntent(contentIntent)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(currentIsPlaying)
                .setOnlyAlertOnce(true)
                .addAction(
                        android.R.drawable.ic_media_previous,
                        "Previous",
                        serviceActionIntent(ACTION_PREV, 101)
                )
                .addAction(
                        playPauseIcon,
                        playPauseLabel,
                        serviceActionIntent(playPauseAction, 102)
                )
                .addAction(
                        android.R.drawable.ic_media_next,
                        "Next",
                        serviceActionIntent(ACTION_NEXT, 103)
                )
                .setStyle(
                        new MediaStyle()
                                .setMediaSession(mediaSession.getSessionToken())
                                .setShowActionsInCompactView(0, 1, 2)
                )
                .build();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Quran Recitation",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Lock-screen and notification playback controls");
            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                nm.createNotificationChannel(channel);
            }
        }
    }

    @Override
    public void onDestroy() {
        serviceRunning = false;
        releaseWakeLock();
        if (noisyReceiverRegistered) {
            try {
                unregisterReceiver(becomingNoisyReceiver);
            } catch (Exception ignored) {
            }
            noisyReceiverRegistered = false;
        }
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
