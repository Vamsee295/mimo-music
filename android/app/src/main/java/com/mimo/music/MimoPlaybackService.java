package com.mimo.music;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Bundle;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.annotation.OptIn;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.session.CommandButton;
import androidx.media3.session.DefaultMediaNotificationProvider;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;
import androidx.media3.session.SessionCommand;
import androidx.media3.session.SessionCommands;
import androidx.media3.session.SessionResult;
import com.google.common.collect.ImmutableList;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;

/**
 * Media3 MediaSessionService for playback (matching BitChord's PlaybackService architecture):
 * Media3 owns the foreground service, system media notification, lock screen, Bluetooth buttons,
 * and Android Auto integration directly via MimoSessionPlayer.
 */
@OptIn(markerClass = UnstableApi.class)
public class MimoPlaybackService extends MediaSessionService {

    static volatile boolean running = false;
    private static volatile MimoPlaybackService active;

    private MediaSession mediaSession;
    private MimoSessionPlayer sessionPlayer;
    private static final SessionCommand LIKE_CMD = new SessionCommand(MimoMediaPlugin.CUSTOM_LIKE, Bundle.EMPTY);

    @Override
    public void onCreate() {
        super.onCreate();
        active = this;
        running = true;

        DefaultMediaNotificationProvider provider = new DefaultMediaNotificationProvider.Builder(this)
            .setChannelId(MimoMediaPlugin.CHANNEL)
            .setChannelName(R.string.playback_channel_name)
            .build();
        provider.setSmallIcon(R.drawable.ic_stat_mimo);
        setMediaNotificationProvider(provider);

        sessionPlayer = MimoMediaPlugin.createSessionPlayer(this);
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent sessionActivity = open == null
            ? null
            : PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        MediaSession.Builder builder = new MediaSession.Builder(this, sessionPlayer)
            .setId("Mimo")
            .setCustomLayout(customButtons(MimoMediaPlugin.isLiked()))
            .setCallback(new MediaSession.Callback() {
                @Override
                @NonNull
                public MediaSession.ConnectionResult onConnect(
                    @NonNull MediaSession session,
                    @NonNull MediaSession.ControllerInfo controller
                ) {
                    SessionCommands cmds = MediaSession.ConnectionResult.DEFAULT_SESSION_COMMANDS.buildUpon()
                        .add(LIKE_CMD)
                        .build();
                    return new MediaSession.ConnectionResult.AcceptedResultBuilder(session)
                        .setAvailableSessionCommands(cmds)
                        .build();
                }

                @Override
                @NonNull
                public ListenableFuture<SessionResult> onCustomCommand(
                    @NonNull MediaSession session,
                    @NonNull MediaSession.ControllerInfo controller,
                    @NonNull SessionCommand customCommand,
                    @NonNull Bundle args
                ) {
                    if (MimoMediaPlugin.CUSTOM_LIKE.equals(customCommand.customAction)) {
                        MimoMediaPlugin.onSessionLike();
                        return Futures.immediateFuture(new SessionResult(SessionResult.RESULT_SUCCESS));
                    }
                    return MediaSession.Callback.super.onCustomCommand(session, controller, customCommand, args);
                }
            });
        if (sessionActivity != null) builder.setSessionActivity(sessionActivity);
        mediaSession = builder.build();
        MimoMediaPlugin.logTrace("MediaSessionService created");
    }

    private ImmutableList<CommandButton> customButtons(boolean liked) {
        CommandButton like = new CommandButton.Builder(CommandButton.ICON_HEART_UNFILLED)
            .setDisplayName(liked ? "Unlove" : "Love")
            .setCustomIconResId(liked ? R.drawable.ic_heart : R.drawable.ic_heart_outline)
            .setSessionCommand(LIKE_CMD)
            .build();
        return ImmutableList.of(like);
    }

    static void refreshSession(boolean liked) {
        MimoPlaybackService s = active;
        if (s == null) return;
        if (s.sessionPlayer != null) s.sessionPlayer.notifySessionChanged();
        if (s.mediaSession != null) s.mediaSession.setCustomLayout(s.customButtons(liked));
    }

    @Nullable
    @Override
    public MediaSession onGetSession(@NonNull MediaSession.ControllerInfo controllerInfo) {
        return mediaSession;
    }

    @Override
    public void onTaskRemoved(@Nullable Intent rootIntent) {
        if (mediaSession == null || !mediaSession.getPlayer().getPlayWhenReady()) {
            stopSelf();
        }
    }

    @Override
    public void onDestroy() {
        running = false;
        active = null;
        if (mediaSession != null) {
            mediaSession.release();
            mediaSession = null;
        }
        sessionPlayer = null;
        super.onDestroy();
    }
}
