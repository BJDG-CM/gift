package com.gifticonkeeper.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.TimeZone;

public class ExpiryDatesTest {
    private static Calendar at(String zone, int year, int month, int day, int hour) {
        Calendar calendar = new GregorianCalendar(TimeZone.getTimeZone(zone));
        calendar.clear();
        calendar.set(year, month - 1, day, hour, 59, 59);
        return calendar;
    }

    @Test
    public void countsCalendarDaysWhateverTheTime() {
        assertEquals(0, (int) ExpiryDates.daysUntil("2026-12-31", at("Asia/Seoul", 2026, 12, 31, 23)));
        assertEquals(1, (int) ExpiryDates.daysUntil("2027-01-01", at("Asia/Seoul", 2026, 12, 31, 23)));
        assertEquals(-1, (int) ExpiryDates.daysUntil("2026-12-30", at("Asia/Seoul", 2026, 12, 31, 0)));
        assertEquals(1, (int) ExpiryDates.daysUntil("2028-02-29", at("Asia/Seoul", 2028, 2, 28, 12)));
    }

    @Test
    public void ignoresDaylightSaving() {
        assertEquals(2, (int) ExpiryDates.daysUntil("2026-03-09", at("America/New_York", 2026, 3, 7, 23)));
    }

    @Test
    public void rejectsAnythingElse() {
        assertNull(ExpiryDates.daysUntil("", at("Asia/Seoul", 2026, 1, 1, 0)));
        assertNull(ExpiryDates.daysUntil(null, at("Asia/Seoul", 2026, 1, 1, 0)));
        assertNull(ExpiryDates.daysUntil("31.12.2026", at("Asia/Seoul", 2026, 1, 1, 0)));
    }

    @Test
    public void refreshesRightAfterMidnight() {
        Calendar now = at("Asia/Seoul", 2026, 12, 31, 23);
        assertEquals(6000, ExpiryDates.nextMidnight(now) - now.getTimeInMillis());
    }
}
