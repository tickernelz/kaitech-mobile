package io.kaitech.call

import android.Manifest
import android.app.Activity
import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioManager
import android.media.AudioRecordingConfiguration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.util.UUID

class RoomService : Service() {
  private var type = 0
  private var watching = false
  private var awake: PowerManager.WakeLock? = null
  private var observing = false
  private val limit = Runnable { end() }
  private val lifecycle = object : Application.ActivityLifecycleCallbacks {
    override fun onActivityStopped(activity: Activity) {
      main.removeCallbacks(limit)
      main.postDelayed(limit, backgroundLimitMs(this@RoomService))
      val decor = activity.window?.decorView ?: return
      for (delay in REVEAL_DELAYS) decor.postDelayed({ reveal(decor) }, delay)
    }
    override fun onActivityCreated(activity: Activity, state: Bundle?) = Unit
    override fun onActivityStarted(activity: Activity) {
      main.removeCallbacks(limit)
    }
    override fun onActivityResumed(activity: Activity) = Unit
    override fun onActivityPaused(activity: Activity) = Unit
    override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) = Unit
    override fun onActivityDestroyed(activity: Activity) = Unit
  }
  private val main = Handler(Looper.getMainLooper())
  private val recordings = object : AudioManager.AudioRecordingCallback() {
    override fun onRecordingConfigChanged(configs: MutableList<AudioRecordingConfiguration>) {
      if (CallBridge.foreground) show()
    }
  }

  data class Room(val slug: String, val name: String, val account: String, val origin: String = "")

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_START -> {
        val slug = intent.getStringExtra(EXTRA_SLUG).orEmpty()
        if (slug.isEmpty()) {
          finish()
          return START_NOT_STICKY
        }
        current = Room(slug, intent.getStringExtra(EXTRA_NAME).orEmpty(), intent.getStringExtra(EXTRA_ACCOUNT).orEmpty(), intent.getStringExtra(EXTRA_ORIGIN).orEmpty())
        watch()
        observe()
        show()
        if (type != 0) keepAwake()
      }
      ACTION_REFRESH -> if (current != null) show() else finish()
      else -> finish()
    }
    return START_NOT_STICKY
  }

  private fun watch() {
    if (watching) return
    getSystemService(AudioManager::class.java)?.registerAudioRecordingCallback(recordings, main)
    watching = true
  }

  private fun observe() {
    if (observing) return
    application.registerActivityLifecycleCallbacks(lifecycle)
    observing = true
  }

  private fun reveal(view: View) {
    val room = current ?: return
    if (view is WebView) {
      if (sameHost(view.url, room.origin)) view.dispatchWindowVisibilityChanged(View.VISIBLE)
      return
    }
    if (view !is ViewGroup) return
    for (index in 0 until view.childCount) reveal(view.getChildAt(index))
  }

  private fun keepAwake() {
    if (awake?.isHeld == true) return
    awake = getSystemService(PowerManager::class.java)?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, WAKE_TAG)?.apply {
      setReferenceCounted(false)
      acquire()
    }
  }

  private fun capturing(): Boolean {
    val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    return granted && getSystemService(AudioManager::class.java)?.activeRecordingConfigurations?.isNotEmpty() == true
  }

  private fun show() {
    val room = current ?: return
    val wanted = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) 0 else roomType(capturing())
    if (type != 0 && !CallBridge.foreground) {
      notify(room)
      return
    }
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(ONGOING_ID, ongoing(this, room, wanted), wanted)
      else startForeground(ONGOING_ID, ongoing(this, room, wanted))
      type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) wanted else -1
    } catch (error: RuntimeException) {
      Log.w(TAG, "room service refused", error)
      if (type == 0) end(notify = false)
    }
  }

  private fun notify(room: Room) {
    if (!canNotify(this)) return
    NotificationManagerCompat.from(this).notify(ONGOING_ID, ongoing(this, room, type))
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    end()
  }

  private fun end(notify: Boolean = true) {
    val room = current
    finish()
    if (room == null) return
    CallBridge.send(mapOf("type" to "room", "action" to "timeout", "slug" to room.slug))
    if (notify) timedOut(this, room)
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    finish()
    super.onTaskRemoved(rootIntent)
  }

  private fun finish() {
    current = null
    main.removeCallbacks(limit)
    if (observing) {
      application.unregisterActivityLifecycleCallbacks(lifecycle)
      observing = false
    }
    awake?.let { if (it.isHeld) it.release() }
    awake = null
    if (watching) {
      getSystemService(AudioManager::class.java)?.unregisterAudioRecordingCallback(recordings)
      watching = false
    }
    if (type != 0) {
      stopForeground(STOP_FOREGROUND_REMOVE)
      type = 0
    }
    NotificationManagerCompat.from(this).cancel(ONGOING_ID)
    stopSelf()
  }

  override fun onDestroy() {
    if (current != null) finish()
    super.onDestroy()
  }

  companion object {
    private const val TAG = "KaitechRoom"
    private const val WAKE_TAG = "kaitech:room"
    const val CHANNEL = "kaitech_room"
    const val ONGOING_ID = 7301
    const val ENDED_ID = 7302
    const val ACTION_START = "io.kaitech.room.START"
    const val ACTION_REFRESH = "io.kaitech.room.REFRESH"
    const val ACTION_LEAVE = "io.kaitech.room.LEAVE"
    const val ACTION_OPEN = "io.kaitech.room.OPEN"
    const val EXTRA_SLUG = "kaitech.room.slug"
    const val EXTRA_NAME = "kaitech.room.name"
    const val EXTRA_ACCOUNT = "kaitech.room.account"
    const val EXTRA_ORIGIN = "kaitech.room.origin"
    private val REVEAL_DELAYS = longArrayOf(300, 1500)
    const val BACKGROUND_LIMIT_MS = 6L * 60 * 60 * 1000
    private const val LIMIT_SETTING = "kaitech_room_background_limit_ms"
    private const val PREFS = "kaitech_room"
    private const val TOKEN = "open_token"
    private const val SCHEME = "kaitech-room"

    fun backgroundLimitMs(context: Context): Long =
      Settings.Global.getLong(context.contentResolver, LIMIT_SETTING, BACKGROUND_LIMIT_MS).coerceIn(1_000L, BACKGROUND_LIMIT_MS)

    fun openToken(context: Context): String {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      prefs.getString(TOKEN, null)?.let { return it }
      val token = UUID.randomUUID().toString()
      prefs.edit().putString(TOKEN, token).apply()
      return token
    }

    fun opens(context: Context, intent: Intent?): Boolean {
      val data = intent?.data ?: return false
      return data.scheme == SCHEME && data.schemeSpecificPart == openToken(context)
    }

    @Volatile
    var current: Room? = null
      private set

    fun sameHost(url: String?, origin: String): Boolean {
      if (url.isNullOrEmpty() || origin.isEmpty()) return false
      val host = Uri.parse(origin).host ?: return false
      return Uri.parse(url).host.equals(host, ignoreCase = true)
    }

    fun roomType(capturing: Boolean): Int =
      if (capturing) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC

    fun start(context: Context, room: Room) {
      val intent = Intent(context, RoomService::class.java)
        .setAction(ACTION_START)
        .putExtra(EXTRA_SLUG, room.slug)
        .putExtra(EXTRA_NAME, room.name)
        .putExtra(EXTRA_ACCOUNT, room.account)
        .putExtra(EXTRA_ORIGIN, room.origin)
      NotificationManagerCompat.from(context).cancel(ENDED_ID)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent) else context.startService(intent)
    }

    fun refresh(context: Context) {
      if (current == null) return
      context.startService(Intent(context, RoomService::class.java).setAction(ACTION_REFRESH))
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, RoomService::class.java))
      NotificationManagerCompat.from(context).cancel(ONGOING_ID)
    }

    fun stop(context: Context, slug: String) {
      if (current?.slug != slug) return
      stop(context)
    }

    fun ensureChannel(context: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val manager = context.getSystemService(NotificationManager::class.java) ?: return
      val text = MessageNotifications.localized(context)
      val channel = NotificationChannel(CHANNEL, text.getString(R.string.kaitech_room_channel), NotificationManager.IMPORTANCE_LOW).apply {
        description = text.getString(R.string.kaitech_room_channel_description)
        setSound(null, null)
        enableVibration(false)
      }
      manager.createNotificationChannel(channel)
    }

    private fun canNotify(context: Context): Boolean =
      Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    private fun flags(): Int = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

    fun openIntent(context: Context, room: Room): Intent {
      val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
      intent.action = ACTION_OPEN
      intent.data = Uri.fromParts(SCHEME, openToken(context), null)
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      intent.putExtra(EXTRA_SLUG, room.slug).putExtra(EXTRA_NAME, room.name).putExtra(EXTRA_ACCOUNT, room.account)
      return intent
    }

    private fun title(context: Context, room: Room, id: Int): String {
      val text = MessageNotifications.localized(context)
      return text.getString(id, room.name.ifBlank { "KaiSpace" })
    }

    fun ongoing(context: Context, room: Room, type: Int): Notification {
      ensureChannel(context)
      val text = MessageNotifications.localized(context)
      val open = PendingIntent.getActivity(context, ONGOING_ID, openIntent(context, room), flags())
      val leave = PendingIntent.getBroadcast(context, ONGOING_ID + 1, Intent(context, CallActionReceiver::class.java).setAction(ACTION_LEAVE), flags())
      val body = if (type == ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) R.string.kaitech_room_body_mic else R.string.kaitech_room_body
      return NotificationCompat.Builder(context, CHANNEL)
        .setSmallIcon(CallNotifications.smallIcon(context))
        .setContentTitle(title(context, room, R.string.kaitech_room_title))
        .setContentText(text.getString(body))
        .setCategory(NotificationCompat.CATEGORY_SERVICE)
        .setPriority(NotificationCompat.PRIORITY_LOW)
        .setOngoing(true)
        .setSilent(true)
        .setContentIntent(open)
        .addAction(0, text.getString(R.string.kaitech_room_leave), leave)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        .build()
    }

    fun timedOut(context: Context, room: Room) {
      if (!canNotify(context)) return
      ensureChannel(context)
      val text = MessageNotifications.localized(context)
      val open = PendingIntent.getActivity(context, ENDED_ID, openIntent(context, room), flags())
      val notification = NotificationCompat.Builder(context, CHANNEL)
        .setSmallIcon(CallNotifications.smallIcon(context))
        .setContentTitle(title(context, room, R.string.kaitech_room_ended_title))
        .setContentText(text.getString(R.string.kaitech_room_ended_body))
        .setStyle(NotificationCompat.BigTextStyle().bigText(text.getString(R.string.kaitech_room_ended_body)))
        .setCategory(NotificationCompat.CATEGORY_STATUS)
        .setAutoCancel(true)
        .setContentIntent(open)
        .build()
      NotificationManagerCompat.from(context).notify(ENDED_ID, notification)
    }
  }
}
