package com.birrtracker.sms

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.provider.Telephony
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class SmsPermissionException : CodedException("ERR_SMS_PERMISSION", "READ_SMS permission is not granted", null)

class SmsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("SmsModule")

    Function("hasReadPermission") {
      ContextCompat.checkSelfPermission(context, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED
    }

    Function("setWatchedSenders") { addresses: List<String> ->
      SenderStore.set(context, addresses)
    }

    Function("getWatchedSenders") {
      SenderStore.get(context).toList()
    }

    Function("normalizeSender") { address: String ->
      SenderStore.normalize(address)
    }

    Function("debugLogAdd") { stage: String, address: String ->
      DebugLog.add(context, stage, address)
    }

    Function("debugLogGet") {
      DebugLog.get(context)
    }

    Function("debugLogClear") {
      DebugLog.clear(context)
    }

    // Groups the newest `scanLimit` inbox messages by sender, most frequent first.
    AsyncFunction("listSenders") { scanLimit: Int ->
      ensurePermission()
      data class Agg(var address: String, var count: Int, var lastDate: Long, var lastBody: String)
      val groups = LinkedHashMap<String, Agg>()

      context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.DATE, Telephony.Sms.BODY),
        null, null,
        "${Telephony.Sms.DATE} DESC"
      )?.use { c ->
        val iAddr = c.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
        val iDate = c.getColumnIndexOrThrow(Telephony.Sms.DATE)
        val iBody = c.getColumnIndexOrThrow(Telephony.Sms.BODY)
        var n = 0
        while (c.moveToNext() && n < scanLimit) {
          n++
          val address = c.getString(iAddr) ?: continue
          val key = SenderStore.normalize(address)
          if (key.isEmpty()) continue
          val agg = groups[key]
          if (agg == null) {
            // Rows are newest-first, so the first row seen is the latest message.
            groups[key] = Agg(address, 1, c.getLong(iDate), c.getString(iBody) ?: "")
          } else {
            agg.count++
          }
        }
      }

      groups.entries
        .sortedByDescending { it.value.count }
        .map { (key, a) ->
          mapOf(
            "key" to key,
            "address" to a.address,
            "count" to a.count,
            "lastDate" to a.lastDate.toDouble(),
            "lastBody" to a.lastBody.take(160)
          )
        }
    }

    // Messages from the given senders received after `since` (ms), oldest first.
    AsyncFunction("readInbox") { addresses: List<String>, since: Double, limit: Int ->
      ensurePermission()
      val wanted = addresses.map(SenderStore::normalize).toSet()
      val out = ArrayList<Map<String, Any>>()

      if (wanted.isNotEmpty()) context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        arrayOf(Telephony.Sms._ID, Telephony.Sms.ADDRESS, Telephony.Sms.DATE, Telephony.Sms.BODY),
        "${Telephony.Sms.DATE} > ?",
        arrayOf(since.toLong().toString()),
        "${Telephony.Sms.DATE} ASC"
      )?.use { c ->
        val iId = c.getColumnIndexOrThrow(Telephony.Sms._ID)
        val iAddr = c.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
        val iDate = c.getColumnIndexOrThrow(Telephony.Sms.DATE)
        val iBody = c.getColumnIndexOrThrow(Telephony.Sms.BODY)
        while (c.moveToNext() && out.size < limit) {
          val address = c.getString(iAddr) ?: continue
          if (SenderStore.normalize(address) !in wanted) continue
          out.add(
            mapOf(
              "id" to c.getLong(iId).toString(),
              "address" to address,
              "body" to (c.getString(iBody) ?: ""),
              "timestamp" to c.getLong(iDate).toDouble()
            )
          )
        }
      }
      out
    }
  }

  private fun ensurePermission() {
    if (ContextCompat.checkSelfPermission(context, Manifest.permission.READ_SMS) != PackageManager.PERMISSION_GRANTED) {
      throw SmsPermissionException()
    }
  }
}
