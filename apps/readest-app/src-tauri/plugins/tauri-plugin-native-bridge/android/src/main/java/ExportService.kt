package com.readest.native_bridge

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/**
 * Keeps the app alive and the processor awake while the export queue reads
 * books into MP3 files, also with the screen off. The reading itself happens in
 * Rust (export_queue.rs); this only holds the notification and the wake lock.
 */
class ExportService : Service() {
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val notification = build(this, current)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            // A whole book takes longer than the six hours a data sync may run.
            startForeground(
                NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
        started = true
        // Stopped before it had started.
        if (!wanted) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (wakeLock == null) {
            val power = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "readestPM:export")
                .apply { acquire() }
        }
        // Nothing to go on with once the process is gone.
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        started = false
        wakeLock?.takeIf { it.isHeld }?.release()
        wakeLock = null
        super.onDestroy()
    }

    data class State(val title: String, val text: String, val percent: Int)

    companion object {
        private const val CHANNEL = "mp3_export"
        private const val NOTIFICATION_ID = 7301
        @Volatile private var current = State("", "", 0)
        @Volatile private var wanted = false
        @Volatile private var started = false

        /** Starts the service, or only updates its notification. */
        fun show(context: Context, state: State) {
            current = state
            if (wanted) {
                context.getSystemService(NotificationManager::class.java)
                    .notify(NOTIFICATION_ID, build(context, state))
                return
            }
            wanted = true
            try {
                ContextCompat.startForegroundService(
                    context, Intent(context, ExportService::class.java)
                )
            } catch (e: Exception) {
                wanted = false
                throw e
            }
        }

        fun hide(context: Context) {
            if (!wanted) return
            wanted = false
            // Android closes an app whose service is stopped before it has shown
            // its notification; onStartCommand stops it then.
            if (started) context.stopService(Intent(context, ExportService::class.java))
        }

        private fun build(context: Context, state: State): Notification {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.getSystemService(NotificationManager::class.java)
                    .createNotificationChannel(
                        NotificationChannel(CHANNEL, "MP3", NotificationManager.IMPORTANCE_LOW)
                    )
            }
            val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
                PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE)
            }
            return NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle(state.title)
                .setContentText(state.text)
                .setProgress(100, state.percent, false)
                .setContentIntent(open)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .build()
        }
    }
}
