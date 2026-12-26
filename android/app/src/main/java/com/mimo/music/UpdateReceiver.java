package com.mimo.music;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/** Android's answers about an update (UpdatePlugin). Installing closes Mimo, and an app may not reopen itself, so a
 *  notification says it's done and opens it. */
public class UpdateReceiver extends BroadcastReceiver {

    static final String RESULT = "com.mimo.music.UPDATE_RESULT";

    /** An update Mimo started itself is under way (one installed by hand needs no notification). */
    static void expect(Context c, boolean on) {
        c.getSharedPreferences("update", Context.MODE_PRIVATE).edit().putBoolean("on", on).commit(); // now: Mimo may be closed any moment
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) {
            UpdatePlugin.file(c).delete();
            c.getSystemService(NotificationManager.class).cancel(UpdateJob.NOTIFICATION); // "is available": not any more
            UpdateJob.schedule(c);
            if (!c.getSharedPreferences("update", Context.MODE_PRIVATE).getBoolean("on", false)) return;
            expect(c, false);
            notify(c, 2, "Mimo is updated", "Tap to open it and carry on listening",
                PendingIntent.getActivity(c, 2, c.getPackageManager().getLaunchIntentForPackage(c.getPackageName()), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
            return;
        }
        if (!RESULT.equals(i.getAction())) return;
        int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = Build.VERSION.SDK_INT >= 33
                ? i.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class)
                : i.getParcelableExtra(Intent.EXTRA_INTENT);
            UpdatePlugin.ask(c, confirm);
        } else if (status != PackageInstaller.STATUS_SUCCESS) {
            expect(c, false);
            String msg = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            android.util.Log.w("Mimo", "update not installed: " + status + " " + msg);
            UpdatePlugin.failed(status == PackageInstaller.STATUS_FAILURE_ABORTED, status, msg);
        }
    }

    static void notify(Context c, int id, String title, String text, PendingIntent open) {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel("updates", "Updates", NotificationManager.IMPORTANCE_HIGH));
        nm.notify(id, new NotificationCompat.Builder(c, "updates")
            .setSmallIcon(R.drawable.ic_stat_mimo)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(open)
            .build());
    }
}
