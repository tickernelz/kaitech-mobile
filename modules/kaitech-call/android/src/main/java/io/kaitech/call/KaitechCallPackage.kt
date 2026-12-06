package io.kaitech.call

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.core.app.OnPictureInPictureModeChangedProvider
import androidx.core.app.PictureInPictureModeChangedInfo
import androidx.core.util.Consumer
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.ReactApplication
import com.facebook.react.modules.core.DefaultHardwareBackBtnHandler
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.lang.ref.WeakReference

class KaitechCallPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context?): List<ReactActivityLifecycleListener> {
    return listOf(CallActivityListener(activityContext as? Activity))
  }
}

class CallActivityListener(activity: Activity?) : ReactActivityLifecycleListener {
  private var owner = WeakReference(activity)
  private var leftPip = false
  private val pipWatcher = Consumer<PictureInPictureModeChangedInfo> { info ->
    owner.get()?.let { held -> held.window.decorView.post { keepRendering(held, info.isInPictureInPictureMode) } }
    if (!info.isInPictureInPictureMode) leftPip = true
    CallBridge.setPictureInPicture(info.isInPictureInPictureMode)
  }

  override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
    owner = WeakReference(activity)
    CallKeyguard.apply(activity)
    (activity as? OnPictureInPictureModeChangedProvider)?.addOnPictureInPictureModeChangedListener(pipWatcher)
    CallPip.apply(activity)
  }

  override fun onDestroy(activity: Activity) {
    (activity as? OnPictureInPictureModeChangedProvider)?.removeOnPictureInPictureModeChangedListener(pipWatcher)
  }

  override fun onNewIntent(intent: Intent): Boolean {
    val holder = owner.get()
    if (holder != null && RoomIntents.isOpen(holder, intent)) {
      holder.intent = intent
      CallBridge.send(mapOf("type" to "room", "action" to "open"))
      return false
    }
    if (MessageIntents.isOpen(intent)) {
      owner.get()?.intent = intent
      CallBridge.module?.dispatchMessageOpen()
      return false
    }
    if (!CallIntents.isCall(intent)) return false
    val activity = owner.get() ?: return false
    activity.intent = intent
    CallKeyguard.apply(activity)
    return false
  }

  override fun onUserLeaveHint(activity: Activity) {
    CallPip.onLeaving(activity)
  }

  override fun onResume(activity: Activity) {
    CallKeyguard.apply(activity)
    if (!leftPip) return
    leftPip = false
    activity.window.decorView.post { CallBridge.module?.dispatch(mapOf("type" to "pip", "active" to false)) }
  }

  override fun onPause(activity: Activity) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    activity.window.decorView.post { if (activity.isInPictureInPictureMode) keepRendering(activity, true) }
  }

  private fun keepRendering(activity: Activity, pinned: Boolean) {
    val reactHost = (activity.application as? ReactApplication)?.reactHost ?: return
    val resumed = (activity as? LifecycleOwner)?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.RESUMED) ?: true
    if (resumed || activity.isFinishing) return
    if (pinned) reactHost.onHostResume(activity, activity as? DefaultHardwareBackBtnHandler) else reactHost.onHostPause(activity)
  }
}

object CallKeyguard {
  fun apply(activity: Activity) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O_MR1) return
    val show = CallIntents.isCall(activity.intent) || CallBridge.callSurface
    activity.setShowWhenLocked(show)
    activity.setTurnScreenOn(show)
  }
}
