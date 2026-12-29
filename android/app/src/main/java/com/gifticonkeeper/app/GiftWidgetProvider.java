package com.gifticonkeeper.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

/** Shows the gifts that expire soonest; the web layer pushes the data. */
public class GiftWidgetProvider extends AppWidgetProvider {
    static final String PREFS = "gift_widget";
    static final String KEY_ITEMS = "items";
    static final String KEY_LOCKED = "locked";

    private static final String ACTION_NEW_DAY = "com.gifticonkeeper.app.WIDGET_NEW_DAY";
    private static final int HEADER_DP = 56;
    private static final int ROW_DP = 40;
    private static final int MAX_ROWS = 8;

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (ACTION_NEW_DAY.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            refreshAll(context);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context, manager, ids);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        render(context, manager, new int[] { id });
    }

    @Override
    public void onDisabled(Context context) {
        alarms(context).cancel(newDayIntent(context));
    }

    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, GiftWidgetProvider.class));
        if (ids.length > 0) render(context, manager, ids);
    }

    /* ---------------- day changes ---------------- */

    private static AlarmManager alarms(Context context) {
        return (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    }

    private static PendingIntent newDayIntent(Context context) {
        Intent intent = new Intent(context, GiftWidgetProvider.class).setAction(ACTION_NEW_DAY);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /* ---------------- drawing ---------------- */

    private static PendingIntent deepLink(Context context, String path) {
        // The address makes each intent distinct, so they can share a request code.
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("gifticonkeeper://" + path), context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Gifts that can still be used today, soonest first. */
    private static List<JSONObject> usableGifts(SharedPreferences prefs, Calendar now) {
        List<JSONObject> gifts = new ArrayList<>();
        try {
            JSONArray items = new JSONArray(prefs.getString(KEY_ITEMS, "[]"));
            for (int index = 0; index < items.length(); index++) {
                JSONObject item = items.optJSONObject(index);
                Integer days = item == null ? null : ExpiryDates.daysUntil(item.optString("expiry"), now);
                if (days != null && days >= 0) gifts.add(item);
            }
        } catch (JSONException ignored) {
            // Shown as empty until the app pushes the list again.
        }
        return gifts;
    }

    private static String daysLabel(Context context, int days) {
        if (days == 0) return context.getString(R.string.widget_today);
        if (days == 1) return context.getString(R.string.widget_tomorrow);
        return context.getString(R.string.widget_days, days);
    }

    private static int daysColor(Context context, int days) {
        return context.getColor(days <= 3 ? R.color.widget_urgent : days <= 14 ? R.color.widget_soon : R.color.widget_sub);
    }

    private static int parseColor(String value, int fallback) {
        try {
            return Color.parseColor(value);
        } catch (IllegalArgumentException error) {
            return fallback;
        }
    }

    private static RemoteViews row(Context context, JSONObject item, Calendar now) {
        int days = ExpiryDates.daysUntil(item.optString("expiry"), now);
        String mono = item.optString("mono");
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_row);
        row.setInt(R.id.widget_tile, "setColorFilter", parseColor(item.optString("color"), context.getColor(R.color.brand)));
        row.setTextViewText(R.id.widget_mono, mono);
        row.setTextColor(R.id.widget_mono, parseColor(item.optString("ink"), Color.WHITE));
        row.setTextViewText(R.id.widget_name, item.optString("name"));
        row.setTextViewText(R.id.widget_days, daysLabel(context, days));
        row.setTextColor(R.id.widget_days, daysColor(context, days));
        row.setOnClickPendingIntent(R.id.widget_row, deepLink(context, "item/" + Uri.encode(item.optString("id"))));
        return row;
    }

    private static void render(Context context, AppWidgetManager manager, int[] ids) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Calendar now = Calendar.getInstance();
        boolean locked = prefs.getBoolean(KEY_LOCKED, false);
        List<JSONObject> gifts = usableGifts(prefs, now);

        for (int id : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_gifts);
            views.setOnClickPendingIntent(R.id.widget_header, deepLink(context, "soon"));
            views.setOnClickPendingIntent(R.id.widget_add, deepLink(context, "add"));
            views.setTextViewText(R.id.widget_count, gifts.isEmpty() ? "" : context.getString(R.string.widget_count, gifts.size()));
            views.setTextViewText(R.id.widget_message, context.getString(locked ? R.string.widget_locked : R.string.widget_empty));
            views.setOnClickPendingIntent(R.id.widget_message, deepLink(context, locked ? "" : "add"));
            views.setViewVisibility(R.id.widget_message, gifts.isEmpty() ? View.VISIBLE : View.GONE);
            views.setViewVisibility(R.id.widget_rows, gifts.isEmpty() ? View.GONE : View.VISIBLE);

            // Portrait height; launchers that do not report it get the default two cells.
            int height = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
            int rows = height == 0 ? 2 : Math.max(1, Math.min(MAX_ROWS, (height - HEADER_DP) / ROW_DP));
            views.removeAllViews(R.id.widget_rows);
            for (JSONObject gift : gifts.subList(0, Math.min(rows, gifts.size()))) {
                views.addView(R.id.widget_rows, row(context, gift, now));
            }
            manager.updateAppWidget(id, views);
        }

        // Inexact on purpose: the label may change a few minutes late, the battery matters more.
        alarms(context).set(AlarmManager.RTC, ExpiryDates.nextMidnight(now), newDayIntent(context));
    }
}
