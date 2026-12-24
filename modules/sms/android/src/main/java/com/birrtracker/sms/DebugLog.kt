package com.birrtracker.sms

import android.content.Context

/**
 * Development-only trail of import events (sender + time + stage, never message text),
 * used by the SMS spike screen to prove the receiver and the headless task both ran.
 */
object DebugLog {
  private const val PREFS = "birr_sms_debug"
  private const val KEY = "log"
  private const val MAX = 50

  @Synchronized
  fun add(context: Context, stage: String, address: String?) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val line = "${System.currentTimeMillis()}|$stage|${address.orEmpty()}"
    val lines = (prefs.getString(KEY, "") ?: "").split('\n').filter { it.isNotBlank() }
    val next = (lines + line).takeLast(MAX).joinToString("\n")
    prefs.edit().putString(KEY, next).apply()
  }

  fun get(context: Context): List<String> =
    (context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "") ?: "")
      .split('\n').filter { it.isNotBlank() }

  fun clear(context: Context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(KEY).apply()
  }
}
