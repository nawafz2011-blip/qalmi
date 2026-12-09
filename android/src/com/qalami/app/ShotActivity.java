package com.qalami.app;

import android.app.Activity;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.os.Bundle;

/** Asks Android for permission to take one picture of the screen (for saving the floating pen's writing). */
public class ShotActivity extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        MediaProjectionManager m = (MediaProjectionManager) getSystemService(MEDIA_PROJECTION_SERVICE);
        try { startActivityForResult(m.createScreenCaptureIntent(), 1); }
        catch (Exception e) { if (FloatPen.on != null) FloatPen.on.shotDenied(); finish(); }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (FloatPen.on != null) { if (res == RESULT_OK && data != null) FloatPen.on.shot(res, data); else FloatPen.on.shotDenied(); }
        finish();
        overridePendingTransition(0, 0);
    }
}
