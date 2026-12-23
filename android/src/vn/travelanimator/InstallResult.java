package vn.travelanimator;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Hears from Android what became of an update. Not exported: no other app can send to it. */
public final class InstallResult extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        Updater.answered(context, intent);
    }
}
