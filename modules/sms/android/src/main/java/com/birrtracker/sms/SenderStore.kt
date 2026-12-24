package com.birrtracker.sms

import android.content.Context

/**
 * Keeps the list of senders the user chose, so the SMS receiver can filter
 * messages without starting JS. Only sender IDs are stored here, never message bodies.
 */
object SenderStore {
  private const val PREFS = "birr_sms_senders"
  private const val KEY = "watched"

  /** "CBE", "cbe ", "C-B-E" -> "cbe"; "+251 912 345 678" and "0912345678" -> "912345678". */
  fun normalize(address: String?): String {
    val cleaned = address.orEmpty().lowercase().filter { it.isLetterOrDigit() }
    return if (cleaned.length >= 9 && cleaned.all { it.isDigit() }) cleaned.takeLast(9) else cleaned
  }

  fun set(context: Context, addresses: List<String>) {
    val normalized = addresses.map(::normalize).filter { it.isNotEmpty() }.toSet()
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putStringSet(KEY, normalized).apply()
  }

  fun get(context: Context): Set<String> =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getStringSet(KEY, emptySet()) ?: emptySet()

  fun isWatched(context: Context, address: String?): Boolean = normalize(address) in get(context)
}
