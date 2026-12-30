package com.g009.lastsignal.dev;

import android.graphics.Color;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Красит полосы под часами и кнопками телефона в цвет выбранного оформления. */
@CapacitorPlugin(name = "Frame")
public class FramePlugin extends Plugin {

    private Integer color;
    private boolean dark;

    /** Первый экран игры нарисован: заставку можно убрать. */
    @PluginMethod
    public void ready(PluginCall call) {
        getActivity().runOnUiThread(((GameActivity) getActivity())::hideMark);
        call.resolve();
    }

    @PluginMethod
    public void setColor(PluginCall call) {
        try {
            color = Color.parseColor(call.getString("color", ""));
        } catch (IllegalArgumentException error) {
            call.reject("Bad color");
            return;
        }
        dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        getActivity().runOnUiThread(() -> {
            paint();
            call.resolve();
        });
    }

    /** Повторяет последний выбранный цвет и цвет часов: после смены настроек телефона Android возвращает свои. */
    void paint() {
        if (color == null) return;
        getActivity().getWindow().getDecorView().setBackgroundColor(color);
        getBridge().getWebView().setBackgroundColor(color);
        Window window = getActivity().getWindow();
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
        bars.setAppearanceLightStatusBars(!dark);
        bars.setAppearanceLightNavigationBars(!dark);
    }
}
