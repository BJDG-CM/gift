package com.gifticonkeeper.app;

import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.TimeZone;

/** Calendar-day arithmetic for the widget. */
final class ExpiryDates {
    private static final long DAY_MS = 86_400_000L;

    private ExpiryDates() {}

    /** Days from {@code now} until {@code ymd} (yyyy-MM-dd), or null if it is not a date. */
    static Integer daysUntil(String ymd, Calendar now) {
        if (ymd == null || !ymd.matches("\\d{4}-\\d{2}-\\d{2}")) return null;
        long target = epochDay(Integer.parseInt(ymd.substring(0, 4)), Integer.parseInt(ymd.substring(5, 7)) - 1, Integer.parseInt(ymd.substring(8)));
        long today = epochDay(now.get(Calendar.YEAR), now.get(Calendar.MONTH), now.get(Calendar.DAY_OF_MONTH));
        return (int) (target - today);
    }

    /** Counting in UTC keeps daylight saving changes out of the result. */
    private static long epochDay(int year, int month, int day) {
        Calendar calendar = new GregorianCalendar(TimeZone.getTimeZone("UTC"));
        calendar.clear();
        calendar.set(year, month, day);
        return Math.floorDiv(calendar.getTimeInMillis(), DAY_MS);
    }

    /** Just after the next local midnight. */
    static long nextMidnight(Calendar now) {
        Calendar next = (Calendar) now.clone();
        next.add(Calendar.DAY_OF_MONTH, 1);
        next.set(Calendar.HOUR_OF_DAY, 0);
        next.set(Calendar.MINUTE, 0);
        next.set(Calendar.SECOND, 5);
        next.set(Calendar.MILLISECOND, 0);
        return next.getTimeInMillis();
    }
}
