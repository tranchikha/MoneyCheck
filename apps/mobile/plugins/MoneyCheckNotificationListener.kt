package com.moneycheck.app

import android.app.Notification
import android.content.Intent
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Captures incoming banking/e-wallet notifications 100% locally on-device
 * and emits an app-scoped local broadcast for MoneyCheck's JS draft parser.
 * Raw notification content is never transmitted over the network.
 */
class MoneyCheckNotificationListener : NotificationListenerService() {

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null || sbn.isOngoing) return
    val srcPkg = sbn.packageName ?: return
    if (srcPkg == applicationContext.packageName) return

    val extras = sbn.notification?.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)
      ?.toString()
      ?.trim()
      .orEmpty()
    val body = (
      extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
        ?: extras.getCharSequence(Notification.EXTRA_TEXT)
      )
      ?.toString()
      ?.trim()
      .orEmpty()

    if (body.isBlank()) return

    val intent = Intent(ACTION_BANK_NOTIFICATION).apply {
      setPackage(applicationContext.packageName)
      putExtra(EXTRA_PACKAGE_NAME, srcPkg)
      putExtra(EXTRA_TITLE, title)
      putExtra(EXTRA_TEXT, body)
      putExtra(EXTRA_POSTED_AT, sbn.postTime)
    }
    sendBroadcast(intent)
  }

  companion object {
    const val ACTION_BANK_NOTIFICATION = "com.moneycheck.app.BANK_NOTIFICATION"
    const val EXTRA_PACKAGE_NAME = "packageName"
    const val EXTRA_TITLE = "title"
    const val EXTRA_TEXT = "text"
    const val EXTRA_POSTED_AT = "postedAt"
    const val EXTRA_LOCAL_ONLY = true
  }
}
