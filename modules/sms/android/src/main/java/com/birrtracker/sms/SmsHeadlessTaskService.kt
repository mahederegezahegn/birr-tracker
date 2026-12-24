package com.birrtracker.sms

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/** Runs the JS task registered as "BirrSmsImport" with {address, body, timestamp}. */
class SmsHeadlessTaskService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val extras = intent?.extras ?: return null
    return HeadlessJsTaskConfig(
      TASK_KEY,
      Arguments.fromBundle(extras),
      TIMEOUT_MS,
      true // also run when the app is in the foreground, so there is one import path
    )
  }

  companion object {
    const val TASK_KEY = "BirrSmsImport"
    private const val TIMEOUT_MS = 30_000L
  }
}
