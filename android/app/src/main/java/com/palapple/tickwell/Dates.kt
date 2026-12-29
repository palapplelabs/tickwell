package com.palapple.tickwell

import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.time.temporal.ChronoUnit
import java.time.temporal.TemporalAdjusters
import java.util.Locale

/** Calendar dates are local "YYYY-MM-DD" strings, matching the web app. */
object Dates {
    private val iso = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSSX", Locale.ROOT).withZone(ZoneOffset.UTC)

    fun today(): String = LocalDate.now().toString()

    fun date(day: String): LocalDate? = runCatching { LocalDate.parse(day) }.getOrNull()

    fun addDays(day: String, count: Int): String = date(day)?.plusDays(count.toLong())?.toString() ?: day

    /** Adds months, clamping to the last day of a shorter month. */
    fun addMonths(day: String, count: Int): String = date(day)?.plusMonths(count.toLong())?.toString() ?: day

    /** 0 is Sunday, as in JavaScript's getDay(). */
    fun weekday(day: String): Int = date(day)?.let { it.dayOfWeek.value % 7 } ?: 0

    fun dayOfMonth(day: String): Int = date(day)?.dayOfMonth ?: 1

    fun nextMonday(day: String): String = date(day)?.with(TemporalAdjusters.next(DayOfWeek.MONDAY))?.toString() ?: day

    fun daysBetween(from: String, to: String): Int {
        val a = date(from) ?: return 0
        val b = date(to) ?: return 0
        return ChronoUnit.DAYS.between(a, b).toInt()
    }

    fun isoString(instant: Instant): String = iso.format(instant)

    fun isoNow(): String = isoString(Instant.now())

    /** Server timestamps are ISO 8601, with or without fractional seconds. */
    fun parseTime(text: String): Instant? = runCatching { OffsetDateTime.parse(text).toInstant() }.getOrNull()

    /** Moves a timestamp by whole calendar days, keeping the time of day. */
    fun shiftTime(text: String, days: Int, zone: ZoneId = ZoneId.systemDefault()): String {
        val moved = parseTime(text)?.atZone(zone)?.plusDays(days.toLong()) ?: return text
        return isoString(moved.toInstant())
    }

    private fun format(date: LocalDate, pattern: String, locale: Locale) = DateTimeFormatter.ofPattern(pattern, locale).format(date)

    /** "Mon 7 Dec", used for the range label in Planned. */
    fun shortDay(day: String, locale: Locale = Locale.getDefault()): String = date(day)?.let { format(it, "EEE d MMM", locale) } ?: day

    /** "Today", "Tomorrow", "Yesterday", otherwise a short date (with the year when it differs). */
    fun formatDay(day: String, today: String, locale: Locale = Locale.getDefault()): String {
        if (day == today) return "Today"
        if (day == addDays(today, 1)) return "Tomorrow"
        if (day == addDays(today, -1)) return "Yesterday"
        val parsed = date(day) ?: return day
        return format(parsed, if (day.take(4) == today.take(4)) "EEE d MMM" else "EEE d MMM yyyy", locale)
    }

    /** "Sunday 20 December", the My Day heading. */
    fun longDay(day: String, locale: Locale = Locale.getDefault()): String = date(day)?.let { format(it, "EEEE d MMMM", locale) } ?: day

    fun formatReminder(text: String, locale: Locale = Locale.getDefault()): String? {
        val at = parseTime(text)?.atZone(ZoneId.systemDefault()) ?: return null
        val time = DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT).withLocale(locale).format(at)
        return "${formatDay(at.toLocalDate().toString(), today(), locale)}, $time"
    }

    fun formatCreated(text: String, locale: Locale = Locale.getDefault()): String? =
        parseTime(text)?.atZone(ZoneId.systemDefault())?.let { format(it.toLocalDate(), "EEE, d MMM yyyy", locale) }
}
