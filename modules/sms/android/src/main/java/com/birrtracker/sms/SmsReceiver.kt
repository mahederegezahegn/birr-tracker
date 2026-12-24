package com.birrtracker.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import android.util.Log
import com.facebook.react.HeadlessJsTaskService

/**
 * Receives every incoming SMS and hands messages from watched senders (and bank-looking
 * messages from new senders) to the JS import task.
 * Nothing is persisted here: if starting the task fails, the message is still in the system
 * inbox and the JS reconcile scan imports it the next time the app opens.
 */
class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return

    val parts = try {
      Telephony.Sms.Intents.getMessagesFromIntent(intent)
    } catch (e: Exception) {
      Log.w(TAG, "Could not read SMS PDUs", e)
      return
    } ?: return

    // A long SMS arrives as several PDUs; join them per sender.
    val bySender = parts.filterNotNull().groupBy { it.originatingAddress ?: it.displayOriginatingAddress }
    for ((address, pdus) in bySender) {
      val body = pdus.joinToString("") { it.messageBody ?: "" }
      val watched = SenderStore.isWatched(context, address)
      // Unknown senders are forwarded only when the text looks like a bank/wallet transaction,
      // so a new bank is picked up automatically without the user adding it first.
      // Personal phone numbers are never auto-detected: banks and wallets send from short codes or names.
      val detected = !watched && !isPhoneNumber(address) && looksLikeBankTransaction(body)
      if (!watched && !detected) continue
      val timestamp = pdus.minOf { it.timestampMillis }
      startImport(context, address ?: "", body, timestamp, detected)
    }
  }

  private fun startImport(context: Context, address: String, body: String, timestamp: Long, detected: Boolean) {
    val serviceIntent = Intent(context, SmsHeadlessTaskService::class.java).apply {
      putExtra("address", address)
      putExtra("body", body)
      putExtra("timestamp", timestamp.toDouble())
      putExtra("detected", detected)
    }
    try {
      // The SMS_RECEIVED broadcast puts the app on Android's temporary allowlist,
      // which permits starting this background service.
      context.startService(serviceIntent)
      HeadlessJsTaskService.acquireWakeLockNow(context)
      DebugLog.add(context, "received", address)
    } catch (e: Exception) {
      DebugLog.add(context, "start_failed", address)
      Log.w(TAG, "Could not start import task; reconcile scan will pick it up", e)
    }
  }

  companion object {
    private const val TAG = "BirrSmsReceiver"

    // Same idea as looksLikeBankSender in src/parsing/senders.ts: a currency word plus a money-movement word.
    // "ETB1,250" has no word boundary between B and 1, so only the left edge is checked.
    private val CURRENCY = Regex("""\b(ETB|Birr)(?![A-Za-z])|ብር""", RegexOption.IGNORE_CASE)
    private val MOVEMENT = Regex(
      """debit|credit|transfer|paid|payment|purchase|received|withdraw|deposit|balance|ተቀንሷል|ገቢ|ተላልፏል|ወጪ|ቀሪ ሂሳብ""",
      RegexOption.IGNORE_CASE
    )

    fun looksLikeBankTransaction(body: String): Boolean = CURRENCY.containsMatchIn(body) && MOVEMENT.containsMatchIn(body)

    /** "+251 91 234 5678", "0912345678": 9+ digits. Short codes like "127" and names like "CBE" are not. */
    fun isPhoneNumber(address: String?): Boolean {
      val digits = address.orEmpty().filter { it.isDigit() }
      return digits.length >= 9 && address.orEmpty().none { it.isLetter() }
    }
  }
}
