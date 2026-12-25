package com.mimo.music;

import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Looks for a new Mimo twice a day, also while Mimo is closed, and says so in a notification: once per version. Android
 * picks the moment (online, and when the phone is awake anyway), so it can come some hours after the release.
 */
public class UpdateJob extends JobService {

    private static final int ID = 7;
    static final int NOTIFICATION = 3;

    static void schedule(Context c) {
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        if (jobs.getPendingJob(ID) != null) return; // scheduling again would start the wait over
        jobs.schedule(new JobInfo.Builder(ID, new ComponentName(c, UpdateJob.class))
            .setPeriodic(12 * 3600_000L)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPersisted(true) // also after the phone restarts
            .build());
    }

    /** You've been told about this version (by the popup or a notification). false = you already had been. */
    static boolean tell(Context c, String version) {
        android.content.SharedPreferences p = c.getSharedPreferences("update", MODE_PRIVATE);
        if (version.equals(p.getString("told", ""))) return false;
        p.edit().putString("told", version).apply();
        return true;
    }

    static boolean newer(Context c, String version) {
        if (!version.matches(UpdatePlugin.VERSION)) return false;
        String[] v = version.split("\\.");
        int code = Integer.parseInt(v[0]) * 10000 + Integer.parseInt(v[1]) * 100 + Integer.parseInt(v[2]); // as in build.gradle
        try {
            return code > c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode;
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    @Override
    public boolean onStartJob(JobParameters job) {
        new Thread(() -> {
            try {
                String json = UpdatePlugin.fetchLatest(this);
                JSONObject r = new JSONObject(json.isEmpty() ? "{}" : json);
                String version = r.optString("version");
                if (newer(this, version) && tell(this, version)) {
                    JSONArray notes = r.optJSONArray("notes");
                    String what = notes == null || notes.length() == 0 ? "Tap to see it" : notes.optString(0);
                    Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName()).putExtra("update", true);
                    UpdateReceiver.notify(this, NOTIFICATION, "Mimo " + version + " is available", what,
                        PendingIntent.getActivity(this, NOTIFICATION, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
                }
            } catch (Exception e) {
                android.util.Log.w("Mimo", "update check: " + e); // offline or unreadable: the next round tries again
            }
            jobFinished(job, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters job) {
        return true;
    }
}
