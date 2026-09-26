package com.gifticonkeeper.app;

import android.graphics.Bitmap;
import android.graphics.Rect;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.barcode.BarcodeScanner;
import com.google.mlkit.vision.barcode.BarcodeScanning;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.korean.KoreanTextRecognizerOptions;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "GiftOcr")
public class GiftOcrPlugin extends Plugin {
    private static final int MAX_BITMAP_DIMENSION = 1600;
    private final ExecutorService imageExecutor = Executors.newSingleThreadExecutor();

    /** Reads text and barcodes from a gift card image in one pass. */
    @PluginMethod
    public void analyze(PluginCall call) {
        String dataUrl = call.getString("dataUrl");
        if (dataUrl == null || dataUrl.isEmpty()) {
            call.reject("이미지 데이터가 필요해요.");
            return;
        }
        imageExecutor.execute(() -> analyzeInBackground(call, dataUrl));
    }

    /** Kept for callers built against the 1.x plugin surface. */
    @PluginMethod
    public void recognize(PluginCall call) {
        analyze(call);
    }

    private void analyzeInBackground(PluginCall call, String dataUrl) {
        final Bitmap bitmap;
        try {
            bitmap = ImageUtils.decodeDataUrl(dataUrl, MAX_BITMAP_DIMENSION);
        } catch (OutOfMemoryError error) {
            call.reject("사진이 너무 커서 자동으로 읽을 수 없어요.", new Exception(error));
            return;
        } catch (IllegalArgumentException error) {
            call.reject("지원하지 않는 이미지 형식이에요.", error);
            return;
        }
        if (bitmap == null) {
            call.reject("이미지를 읽을 수 없어요.");
            return;
        }

        InputImage image = InputImage.fromBitmap(bitmap, 0);
        TextRecognizer recognizer = TextRecognition.getClient(new KoreanTextRecognizerOptions.Builder().build());
        BarcodeScanner scanner = BarcodeScanning.getClient();
        Task<Text> textTask = recognizer.process(image);
        Task<List<Barcode>> barcodeTask = scanner.process(image);

        Tasks.whenAllComplete(textTask, barcodeTask).addOnCompleteListener(done -> {
            try {
                JSObject response = new JSObject();
                JSArray barcodes = new JSArray();
                if (barcodeTask.isSuccessful() && barcodeTask.getResult() != null) {
                    for (Barcode barcode : barcodeTask.getResult()) {
                        String value = barcode.getRawValue();
                        if (value == null || value.isEmpty()) continue;
                        JSObject entry = new JSObject();
                        entry.put("value", value);
                        entry.put("format", formatName(barcode.getFormat()));
                        Rect box = barcode.getBoundingBox();
                        entry.put("area", box == null ? 0 : box.width() * box.height());
                        barcodes.put(entry);
                    }
                }
                response.put("barcodes", barcodes);

                if (textTask.isSuccessful() && textTask.getResult() != null) {
                    response.put("text", textTask.getResult().getText());
                } else {
                    response.put("text", "");
                    Exception error = textTask.getException();
                    String reason = error == null ? "" : String.valueOf(error.getMessage());
                    response.put("textError", reason.contains("optional module") ? "OCR_MODEL_DOWNLOADING" : "OCR_FAILED");
                }

                if (!textTask.isSuccessful() && barcodes.length() == 0) {
                    String code = response.getString("textError");
                    if ("OCR_MODEL_DOWNLOADING".equals(code)) {
                        call.reject("OCR 모델을 준비 중이에요. 인터넷에 연결한 상태에서 잠시 후 다시 시도해 주세요.", code);
                    } else {
                        call.reject("사진에서 글자를 읽지 못했어요.", code);
                    }
                    return;
                }
                call.resolve(response);
            } finally {
                recognizer.close();
                scanner.close();
                bitmap.recycle();
            }
        });
    }

    private static String formatName(int format) {
        switch (format) {
            case Barcode.FORMAT_CODE_128: return "CODE128";
            case Barcode.FORMAT_CODE_39: return "CODE39";
            case Barcode.FORMAT_CODE_93: return "CODE93";
            case Barcode.FORMAT_CODABAR: return "codabar";
            case Barcode.FORMAT_EAN_13: return "EAN13";
            case Barcode.FORMAT_EAN_8: return "EAN8";
            case Barcode.FORMAT_ITF: return "ITF";
            case Barcode.FORMAT_UPC_A: return "UPC";
            case Barcode.FORMAT_UPC_E: return "UPCE";
            case Barcode.FORMAT_QR_CODE: return "QR";
            case Barcode.FORMAT_DATA_MATRIX: return "DATAMATRIX";
            case Barcode.FORMAT_PDF417: return "PDF417";
            case Barcode.FORMAT_AZTEC: return "AZTEC";
            default: return "UNKNOWN";
        }
    }

    @Override
    protected void handleOnDestroy() {
        imageExecutor.shutdownNow();
    }
}
