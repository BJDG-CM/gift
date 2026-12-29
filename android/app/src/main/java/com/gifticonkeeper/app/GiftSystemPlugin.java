package com.gifticonkeeper.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Parcelable;
import android.provider.Settings;
import android.view.Window;
import android.view.WindowManager;

import androidx.activity.result.ActivityResult;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "GiftSystem")
public class GiftSystemPlugin extends Plugin {
    private static final int SHARED_IMAGE_MAX = 1600;
    private static final int SHARED_IMAGE_LIMIT = 30;
    private static final String PREFS = "gift_system";
    private static final String KEY_SECURE = "secure";

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final List<String> sharedImages = new ArrayList<>();
    private int skippedImages = 0;

    @Override
    public void load() {
        Activity activity = getActivity();
        if (activity != null) receiveShareIntent(activity.getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        receiveShareIntent(intent);
    }

    /* ---------------- shared images ---------------- */

    private void receiveShareIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (type == null || !type.startsWith("image/")) return;
        List<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Parcelable extra = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (extra instanceof Uri) uris.add((Uri) extra);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Parcelable> extras = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (extras != null) {
                for (Parcelable extra : extras) {
                    if (extra instanceof Uri) uris.add((Uri) extra);
                }
            }
        }
        if (uris.isEmpty()) return;
        // Consume the intent so a configuration change does not import twice.
        intent.setAction(Intent.ACTION_MAIN);
        intent.removeExtra(Intent.EXTRA_STREAM);

        final Context context = getContext();
        worker.execute(() -> {
            int added = 0;
            for (Uri uri : uris) {
                String image = added < SHARED_IMAGE_LIMIT ? readSharedImage(context, uri) : null;
                synchronized (sharedImages) {
                    if (image == null) skippedImages += 1;
                    else sharedImages.add(image);
                }
                if (image != null) added += 1;
            }
            // Retained until the web layer is listening.
            notifyListeners("sharedImages", new JSObject(), true);
        });
    }

    /** Returns null for anything that is not a readable image from another app. */
    private static String readSharedImage(Context context, Uri uri) {
        // Another app must not be able to point us at our own private files.
        if (!ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) return null;
        if ((context.getPackageName() + ".fileprovider").equals(uri.getAuthority())) return null;
        try {
            Bitmap bitmap = ImageUtils.decodeUri(context.getContentResolver(), uri, SHARED_IMAGE_MAX);
            if (bitmap == null) return null;
            String dataUrl = ImageUtils.toJpegDataUrl(bitmap, 90);
            bitmap.recycle();
            return dataUrl;
        } catch (Exception | OutOfMemoryError error) {
            return null;
        }
    }

    @PluginMethod
    public void consumeSharedImages(PluginCall call) {
        JSObject result = new JSObject();
        JSArray images = new JSArray();
        synchronized (sharedImages) {
            for (String image : sharedImages) images.put(image);
            result.put("skipped", skippedImages);
            sharedImages.clear();
            skippedImages = 0;
        }
        result.put("images", images);
        call.resolve(result);
    }

    /* ---------------- present mode ---------------- */

    @PluginMethod
    public void setPresentMode(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            WindowManager.LayoutParams params = window.getAttributes();
            params.screenBrightness = enabled ? WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_FULL : WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
            window.setAttributes(params);
            if (enabled) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    /* ---------------- save to a user-chosen location ---------------- */

    @PluginMethod
    public void saveDocument(PluginCall call) {
        String path = call.getString("path");
        String fileName = call.getString("fileName", "export");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        if (path == null) {
            call.reject("저장할 파일이 없어요.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType);
        intent.putExtra(Intent.EXTRA_TITLE, fileName);
        try {
            startActivityForResult(call, intent, "onDocumentCreated");
        } catch (ActivityNotFoundException error) {
            call.reject("파일 저장 화면을 열 수 없어요.", error);
        }
    }

    @ActivityCallback
    private void onDocumentCreated(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject response = new JSObject();
            response.put("saved", false);
            call.resolve(response);
            return;
        }
        Uri target = result.getData().getData();
        String path = call.getString("path");
        worker.execute(() -> {
            try {
                File source = fileFromPath(path);
                try (InputStream input = new FileInputStream(source);
                     OutputStream output = getContext().getContentResolver().openOutputStream(target, "wt")) {
                    if (output == null) throw new IllegalStateException("No output stream");
                    byte[] buffer = new byte[64 * 1024];
                    int read;
                    while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
                }
                JSObject response = new JSObject();
                response.put("saved", true);
                call.resolve(response);
            } catch (Exception error) {
                call.reject("파일을 저장하지 못했어요.", error);
            }
        });
    }

    private File fileFromPath(String path) {
        if (path.startsWith("file://")) return new File(Uri.parse(path).getPath());
        return new File(path);
    }

    /* ---------------- home screen widget ---------------- */

    @PluginMethod
    public void updateWidget(PluginCall call) {
        JSArray items = call.getArray("items", new JSArray());
        boolean locked = Boolean.TRUE.equals(call.getBoolean("locked", false));
        SharedPreferences prefs = getContext().getSharedPreferences(GiftWidgetProvider.PREFS, Context.MODE_PRIVATE);
        prefs.edit()
            .putString(GiftWidgetProvider.KEY_ITEMS, items.toString())
            .putBoolean(GiftWidgetProvider.KEY_LOCKED, locked)
            .apply();
        GiftWidgetProvider.refreshAll(getContext());
        call.resolve();
    }

    /* ---------------- biometrics ---------------- */

    private static final int AUTHENTICATORS = BiometricManager.Authenticators.BIOMETRIC_WEAK;

    @PluginMethod
    public void biometricStatus(PluginCall call) {
        int status = BiometricManager.from(getContext()).canAuthenticate(AUTHENTICATORS);
        JSObject result = new JSObject();
        result.put("available", status == BiometricManager.BIOMETRIC_SUCCESS);
        call.resolve(result);
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        String title = call.getString("title", "잠금 해제");
        String subtitle = call.getString("subtitle", "");
        String cancel = call.getString("cancel", "PIN 입력");
        getActivity().runOnUiThread(() -> {
            FragmentActivity activity = (FragmentActivity) getActivity();
            BiometricPrompt prompt = new BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    JSObject response = new JSObject();
                    response.put("success", true);
                    call.resolve(response);
                }

                @Override
                public void onAuthenticationError(int errorCode, CharSequence errString) {
                    JSObject response = new JSObject();
                    response.put("success", false);
                    call.resolve(response);
                }
            });
            BiometricPrompt.PromptInfo.Builder info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setNegativeButtonText(cancel)
                .setAllowedAuthenticators(AUTHENTICATORS);
            if (!subtitle.isEmpty()) info.setSubtitle(subtitle);
            prompt.authenticate(info.build());
        });
    }

    /* ---------------- system settings ---------------- */

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Intent intent;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        } else {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException error) {
            call.reject("설정 화면을 열 수 없어요.", error);
        }
    }

    /** Whether screenshots and the recents preview were blocked last time. */
    static boolean isSecure(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_SECURE, false);
    }

    @PluginMethod
    public void setSecure(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_SECURE, enabled).apply();
        getActivity().runOnUiThread(() -> {
            if (enabled) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            call.resolve();
        });
    }

    /** Lets the launch screen go once there is something to show. */
    @PluginMethod
    public void contentReady(PluginCall call) {
        getActivity().runOnUiThread(() -> ((MainActivity) getActivity()).onContentReady());
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        worker.shutdown();
    }
}
