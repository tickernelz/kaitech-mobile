package io.kaitech.call

import android.app.Activity
import android.content.Context
import android.content.Intent

object RoomIntents {
  fun isOpen(context: Context, intent: Intent?): Boolean =
    intent?.action == RoomService.ACTION_OPEN && intent.hasExtra(RoomService.EXTRA_SLUG) && RoomService.opens(context, intent)

  fun take(activity: Activity?): Map<String, Any?>? {
    val intent = activity?.intent ?: return null
    if (!isOpen(activity, intent)) return null
    val payload = mapOf<String, Any?>(
      "slug" to intent.getStringExtra(RoomService.EXTRA_SLUG).orEmpty(),
      "name" to intent.getStringExtra(RoomService.EXTRA_NAME).orEmpty(),
      "account" to intent.getStringExtra(RoomService.EXTRA_ACCOUNT).orEmpty(),
    )
    intent.action = Intent.ACTION_MAIN
    intent.data = null
    intent.removeExtra(RoomService.EXTRA_SLUG)
    return payload
  }
}
