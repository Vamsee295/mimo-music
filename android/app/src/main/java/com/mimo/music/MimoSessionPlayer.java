package com.mimo.music;

import androidx.annotation.NonNull;
import androidx.media3.common.C;
import androidx.media3.common.ForwardingPlayer;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Player;
import androidx.media3.common.Timeline;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.source.SinglePeriodTimeline;
import java.util.concurrent.CopyOnWriteArraySet;

/**
 * Single Player facade exposed to Media3's MediaSession (like BitChord's StableSessionPlayer).
 * Controls ExoPlayer directly for native streams and mirrors WebView fallback state when ExoPlayer
 * has no active items, so SystemUI, lock screen, Bluetooth, and Android Auto always see one
 * consistent session across all Android devices.
 */
@UnstableApi
public class MimoSessionPlayer extends ForwardingPlayer {

    private final CopyOnWriteArraySet<Listener> listeners = new CopyOnWriteArraySet<>();

    public MimoSessionPlayer(@NonNull Player player) {
        super(player);
    }

    @Override
    public void addListener(@NonNull Listener listener) {
        listeners.add(listener);
        super.addListener(listener);
    }

    @Override
    public void removeListener(@NonNull Listener listener) {
        listeners.remove(listener);
        super.removeListener(listener);
    }

    private boolean isExoActive() {
        return getWrappedPlayer().getMediaItemCount() > 0;
    }

    @Override
    public void play() {
        MimoMediaPlugin.onSessionPlay();
    }

    @Override
    public void pause() {
        MimoMediaPlugin.onSessionPause();
    }

    @Override
    public void setPlayWhenReady(boolean playWhenReady) {
        if (playWhenReady) MimoMediaPlugin.onSessionPlay();
        else MimoMediaPlugin.onSessionPause();
    }

    @Override
    public void stop() {
        MimoMediaPlugin.onSessionPause();
    }

    @Override
    public void seekTo(long positionMs) {
        MimoMediaPlugin.onSessionSeek(positionMs);
    }

    @Override
    public void seekTo(int mediaItemIndex, long positionMs) {
        MimoMediaPlugin.onSessionSeek(positionMs);
    }

    @Override
    public void seekToNext() {
        MimoMediaPlugin.onSessionNext();
    }

    @Override
    public void seekToNextMediaItem() {
        MimoMediaPlugin.onSessionNext();
    }

    @Override
    public void seekToPrevious() {
        MimoMediaPlugin.onSessionPrev();
    }

    @Override
    public void seekToPreviousMediaItem() {
        MimoMediaPlugin.onSessionPrev();
    }

    @Override
    @NonNull
    public Commands getAvailableCommands() {
        return new Commands.Builder()
            .addAll(super.getAvailableCommands())
            .addAll(
                COMMAND_PLAY_PAUSE,
                COMMAND_STOP,
                COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM,
                COMMAND_SEEK_TO_NEXT,
                COMMAND_SEEK_TO_NEXT_MEDIA_ITEM,
                COMMAND_SEEK_TO_PREVIOUS,
                COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM,
                COMMAND_GET_CURRENT_MEDIA_ITEM,
                COMMAND_GET_METADATA,
                COMMAND_GET_TIMELINE
            )
            .build();
    }

    @Override
    public boolean isCommandAvailable(int command) {
        return getAvailableCommands().contains(command);
    }

    @Override
    public int getPlaybackState() {
        if (isExoActive()) return super.getPlaybackState();
        return MimoMediaPlugin.hasMetadata() ? MimoMediaPlugin.fallbackPlaybackState() : STATE_IDLE;
    }

    @Override
    public boolean getPlayWhenReady() {
        if (isExoActive()) return super.getPlayWhenReady();
        return MimoMediaPlugin.isFallbackPlaying();
    }

    @Override
    public boolean isPlaying() {
        if (isExoActive()) return super.isPlaying();
        return MimoMediaPlugin.isFallbackPlaying() && !MimoMediaPlugin.isFallbackBuffering();
    }

    @Override
    public long getDuration() {
        if (isExoActive()) {
            long d = super.getDuration();
            if (d > 0) return d;
        }
        return MimoMediaPlugin.fallbackDurationMs();
    }

    @Override
    public long getCurrentPosition() {
        if (isExoActive()) return super.getCurrentPosition();
        return MimoMediaPlugin.fallbackPositionMs();
    }

    @Override
    @NonNull
    public MediaMetadata getMediaMetadata() {
        return MimoMediaPlugin.currentMediaMetadata();
    }

    @Override
    public MediaItem getCurrentMediaItem() {
        MediaItem base = super.getCurrentMediaItem();
        MediaMetadata meta = MimoMediaPlugin.currentMediaMetadata();
        if (base != null) {
            return base.buildUpon().setMediaMetadata(meta).build();
        }
        if (!MimoMediaPlugin.hasMetadata()) return null;
        return new MediaItem.Builder().setMediaId("mimo-fallback").setMediaMetadata(meta).build();
    }

    @Override
    @NonNull
    public Timeline getCurrentTimeline() {
        if (isExoActive() || !MimoMediaPlugin.hasMetadata()) return super.getCurrentTimeline();
        MediaItem item = getCurrentMediaItem();
        if (item == null) return Timeline.EMPTY;
        return new SinglePeriodTimeline(
            MimoMediaPlugin.fallbackDurationMs(),
            true,
            false,
            false,
            null,
            item
        );
    }

    @Override
    public int getCurrentMediaItemIndex() {
        if (isExoActive() || !MimoMediaPlugin.hasMetadata()) return super.getCurrentMediaItemIndex();
        return 0;
    }

    @Override
    public int getMediaItemCount() {
        if (isExoActive() || !MimoMediaPlugin.hasMetadata()) return super.getMediaItemCount();
        return 1;
    }

    /** Notify Media3 MediaSession listeners when metadata or fallback WebView state changes. */
    void notifySessionChanged() {
        MediaMetadata meta = MimoMediaPlugin.currentMediaMetadata();
        Timeline timeline = getCurrentTimeline();
        int state = getPlaybackState();
        boolean pwr = getPlayWhenReady();
        boolean playingNow = isPlaying();
        for (Listener l : listeners) {
            l.onTimelineChanged(timeline, TIMELINE_CHANGE_REASON_PLAYLIST_CHANGED);
            l.onMediaMetadataChanged(meta);
            l.onPlaybackStateChanged(state);
            l.onPlayWhenReadyChanged(pwr, PLAY_WHEN_READY_CHANGE_REASON_USER_REQUEST);
            l.onIsPlayingChanged(playingNow);
        }
    }
}
