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
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap

/**
 * Keeps the app alive and the processor awake while books are read into MP3
 * files or web novels are downloaded, also with the screen off. The work itself
 * happens in Rust (export_queue.rs, novel_fetch.rs); this only holds the
 * notifications, one for each kind of work, and the wake lock.
 */
class ExportService : Service() {
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_PAUSE) {
            intent.getStringExtra(EXTRA_WORK)?.let { pauseAsked.add(it) }
            if (instance == null) stopSelf()
            return START_NOT_STICKY
        }
        instance = this
        starting = false
        val work = synchronized(shown) { shown.keys.firstOrNull() }
        front = work
        // Android wants the notification even when the work ended meanwhile.
        goToFront(work, shown[work] ?: State("", "", 0))
        if (work == null) {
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

    private fun goToFront(work: String?, state: State) {
        val notification = build(this, work ?: "", state)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            // A whole book takes longer than the six hours a data sync may run.
            startForeground(
                idOf(work), notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            startForeground(idOf(work), notification)
        }
    }

    override fun onDestroy() {
        instance = null
        front = null
        wakeLock?.takeIf { it.isHeld }?.release()
        wakeLock = null
        Hush.stop()
        super.onDestroy()
    }

    /** `pause` is the label of a button that asks the work to stop; none without. */
    data class State(
        val title: String, val text: String, val percent: Int, val pause: String = ""
    )

    companion object {
        private const val CHANNEL = "mp3_export"
        private const val CHANNEL_DONE = "novel_done"
        private const val NOTIFICATION_ID = 7301
        private const val NOVEL_ID = 7302
        private const val DONE_ID = 7303
        private const val ACTION_PAUSE = "com.readest.native_bridge.PAUSE"
        private const val EXTRA_WORK = "work"
        const val EXTRA_OPEN = "readestpm_open"

        // By kind of work, oldest first.
        private val shown = Collections.synchronizedMap(LinkedHashMap<String, State>())
        private val pauseAsked: MutableSet<String> = ConcurrentHashMap.newKeySet()
        @Volatile private var starting = false
        @Volatile private var instance: ExportService? = null
        @Volatile private var front: String? = null

        private fun idOf(work: String?) = if (work == "novel") NOVEL_ID else NOTIFICATION_ID

        /**
         * Starts the service, or only updates the work's notification. Returns
         * whether the pause button was pressed since the last call.
         */
        @Synchronized
        fun show(context: Context, work: String, state: State): Boolean {
            shown[work] = state
            if (work == "mp3") Hush.start(context)
            if (instance != null || starting) {
                context.getSystemService(NotificationManager::class.java)
                    .notify(idOf(work), build(context, work, state))
            } else {
                starting = true
                try {
                    ContextCompat.startForegroundService(
                        context, Intent(context, ExportService::class.java)
                    )
                } catch (e: Exception) {
                    starting = false
                    shown.remove(work)
                    if (work == "mp3") Hush.stop()
                    throw e
                }
            }
            return pauseAsked.remove(work)
        }

        @Synchronized
        fun hide(context: Context, work: String) {
            pauseAsked.remove(work)
            if (work == "mp3") Hush.stop()
            if (shown.remove(work) == null) return
            val service = instance
            val next = synchronized(shown) { shown.entries.firstOrNull()?.toPair() }
            if (next == null) {
                starting = false
                // Android closes an app whose service is stopped before it has
                // shown its notification; onStartCommand stops it then.
                if (service != null) {
                    context.stopService(Intent(context, ExportService::class.java))
                }
            } else if (service != null && front == work) {
                front = next.first
                service.goToFront(next.first, next.second)
            }
            context.getSystemService(NotificationManager::class.java).cancel(idOf(work))
        }

        /** A notification that stays until it is tapped; `open` names what it is about. */
        fun tell(context: Context, title: String, text: String, open: String) {
            val manager = context.getSystemService(NotificationManager::class.java)
            if (title.isEmpty()) {
                manager.cancel(DONE_ID)
                return
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                manager.createNotificationChannel(
                    NotificationChannel(
                        CHANNEL_DONE, "Truyện tải xong", NotificationManager.IMPORTANCE_DEFAULT
                    )
                )
            }
            manager.notify(
                DONE_ID,
                NotificationCompat.Builder(context, CHANNEL_DONE)
                    .setSmallIcon(android.R.drawable.stat_sys_download_done)
                    .setContentTitle(title)
                    .setContentText(text)
                    .setStyle(NotificationCompat.BigTextStyle().bigText(text))
                    .setContentIntent(launch(context, open))
                    .setAutoCancel(true)
                    .setOnlyAlertOnce(true)
                    .build()
            )
        }

        private fun launch(context: Context, open: String): PendingIntent? =
            context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
                if (open.isNotEmpty()) it.putExtra(EXTRA_OPEN, open)
                PendingIntent.getActivity(
                    context, if (open.isEmpty()) 0 else 1, it,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
                )
            }

        private fun build(context: Context, work: String, state: State): Notification {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.getSystemService(NotificationManager::class.java)
                    .createNotificationChannel(
                        NotificationChannel(CHANNEL, "MP3", NotificationManager.IMPORTANCE_LOW)
                    )
            }
            val builder = NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle(state.title)
                .setContentText(state.text)
                .setProgress(100, state.percent, false)
                .setContentIntent(launch(context, ""))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
            if (state.pause.isNotEmpty()) {
                val pause = Intent(context, ExportService::class.java)
                    .setAction(ACTION_PAUSE).putExtra(EXTRA_WORK, work)
                builder.addAction(
                    0, state.pause,
                    PendingIntent.getService(
                        context, idOf(work), pause,
                        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
                    )
                )
            }
            return builder.build()
        }
    }
}
