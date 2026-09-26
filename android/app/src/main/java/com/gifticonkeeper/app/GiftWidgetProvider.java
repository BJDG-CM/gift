package com.gifticonkeeper.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/** Shows the gifts that expire soonest; data is pushed from the web layer. */
public class GiftWidgetProvider extends AppWidgetProvider {
    static final String PREFS = "gift_widget";
    static final String KEY_ITEMS = "items";
    static final String KEY_SUMMARY = "summary";

    private static final int[] ROWS = { R.id.widget_row_0, R.id.widget_row_1, R.id.widget_row_2 };
    private static final int[] DOTS = { R.id.widget_dot_0, R.id.widget_dot_1, R.id.widget_dot_2 };
    private static final int[] NAMES = { R.id.widget_name_0, R.id.widget_name_1, R.id.widget_name_2 };
    private static final int[] BRANDS = { R.id.widget_brand_0, R.id.widget_brand_1, R.id.widget_brand_2 };
    private static final int[] DDAYS = { R.id.widget_dday_0, R.id.widget_dday_1, R.id.widget_dday_2 };

    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, GiftWidgetProvider.class));
        if (ids.length > 0) render(context, manager, ids);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context, manager, ids);
    }

    private static PendingIntent deepLink(Context context, String path, int requestCode) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("gifticonkeeper://" + path));
        intent.setClass(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    private static int daysUntil(String ymd) {
        try {
            String[] parts = ymd.split("-");
            Calendar target = Calendar.getInstance();
            target.clear();
            target.set(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]) - 1, Integer.parseInt(parts[2]));
            Calendar today = Calendar.getInstance();
            Calendar start = Calendar.getInstance();
            start.clear();
            start.set(today.get(Calendar.YEAR), today.get(Calendar.MONTH), today.get(Calendar.DAY_OF_MONTH));
            long diff = target.getTimeInMillis() - start.getTimeInMillis();
            return (int) Math.round(diff / 86400000.0);
        } catch (Exception error) {
            return Integer.MAX_VALUE;
        }
    }

    private static String ddayLabel(int days) {
        if (days < 0) return "만료";
        if (days == 0) return "D-DAY";
        return "D-" + days;
    }

    private static int urgencyColor(Context context, int days) {
        if (days <= 3) return context.getColor(R.color.widget_urgent);
        if (days <= 14) return context.getColor(R.color.widget_soon);
        return context.getColor(R.color.widget_ok);
    }

    private static void render(Context context, AppWidgetManager manager, int[] ids) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray items;
        try {
            items = new JSONArray(prefs.getString(KEY_ITEMS, "[]"));
        } catch (Exception error) {
            items = new JSONArray();
        }

        // Drop anything that expired since the app last pushed data.
        JSONArray live = new JSONArray();
        for (int index = 0; index < items.length(); index++) {
            JSONObject item = items.optJSONObject(index);
            if (item != null && daysUntil(item.optString("expiry")) >= 0) live.put(item);
        }

        for (int widgetId : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_gifts);
            views.setOnClickPendingIntent(R.id.widget_header, deepLink(context, "soon", 1));
            views.setOnClickPendingIntent(R.id.widget_add, deepLink(context, "add", 2));
            views.setTextViewText(R.id.widget_count, live.length() == 0 ? "" : live.length() + "개");

            boolean empty = live.length() == 0;
            views.setViewVisibility(R.id.widget_empty, empty ? View.VISIBLE : View.GONE);
            views.setOnClickPendingIntent(R.id.widget_empty, deepLink(context, "add", 3));

            for (int row = 0; row < ROWS.length; row++) {
                JSONObject item = row < live.length() ? live.optJSONObject(row) : null;
                if (item == null) {
                    views.setViewVisibility(ROWS[row], View.GONE);
                    continue;
                }
                int days = daysUntil(item.optString("expiry"));
                views.setViewVisibility(ROWS[row], View.VISIBLE);
                views.setTextViewText(NAMES[row], item.optString("name"));
                views.setTextViewText(BRANDS[row], item.optString("brand"));
                views.setTextViewText(DDAYS[row], ddayLabel(days));
                int color = urgencyColor(context, days);
                views.setTextColor(DDAYS[row], color);
                try {
                    int brandColor = Color.parseColor(item.optString("color", "#FF6B4A"));
                    views.setInt(DOTS[row], "setColorFilter", brandColor);
                } catch (IllegalArgumentException ignored) {
                    // Keep the default dot colour.
                }
                views.setOnClickPendingIntent(ROWS[row], deepLink(context, "item/" + item.optString("id"), 100 + row));
            }
            manager.updateAppWidget(widgetId, views);
        }
    }
}
