package io.github.slovenec88.bake;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.SurfaceTexture;
import android.media.MediaPlayer;
import android.view.Surface;
import android.view.TextureView;
import java.io.IOException;

/** Silent, offline 576 × 240 demonstration. Never request audio focus from the alarm. */
final class MethodVideo extends TextureView implements TextureView.SurfaceTextureListener {
    private final String clip;
    private MediaPlayer player;

    MethodVideo(Context context, String clip) {
        super(context);
        this.clip = clip;
        setSurfaceTextureListener(this);
    }

    @Override public void onSurfaceTextureAvailable(SurfaceTexture texture, int width, int height) {
        try (AssetFileDescriptor file = getContext().getAssets().openFd("method/"+clip+".mp4")) {
            player = new MediaPlayer();
            player.setOnErrorListener((mp,what,extra)->{ failed(); return true; });
            Surface surface = new Surface(texture);
            try { player.setSurface(surface); } finally { surface.release(); }
            player.setDataSource(file.getFileDescriptor(),file.getStartOffset(),file.getLength());
            player.setVolume(0,0);
            player.setLooping(true);
            player.setOnPreparedListener(mp->{ if (mp==player) mp.start(); });
            player.prepareAsync();
        } catch (IOException | RuntimeException e) { failed(); }
    }

    private void failed() {
        release();
        setVisibility(GONE);
    }
    private void release() {
        if (player!=null) {
            player.release();
            player=null;
        }
    }
    @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture texture) { release(); return true; }
    @Override public void onSurfaceTextureSizeChanged(SurfaceTexture texture,int width,int height) {}
    @Override public void onSurfaceTextureUpdated(SurfaceTexture texture) {}
}
