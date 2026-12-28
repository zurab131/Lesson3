package com.g006.ugadayslovo.dev;

import android.graphics.Color;
import android.os.Build;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Красит полосы под часами и кнопками телефона в цвет выбранного оформления. */
@CapacitorPlugin(name = "Frame")
public class FramePlugin extends Plugin {

    private Integer color;

    @PluginMethod
    public void setColor(PluginCall call) {
        try {
            color = Color.parseColor(call.getString("color", ""));
        } catch (IllegalArgumentException error) {
            call.reject("Bad color");
            return;
        }
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", true));
        getActivity().runOnUiThread(() -> {
            paint();
            rememberSplash(dark);
            call.resolve();
        });
    }

    /** Система запоминает заставку следующего запуска. До Android 12 она всегда тёмная. */
    private void rememberSplash(boolean dark) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
        int theme = dark ? R.style.AppTheme_NoActionBarLaunch : R.style.AppTheme_NoActionBarLaunchLight;
        getActivity().getSplashScreen().setSplashScreenTheme(theme);
    }

    /** Capacitor возвращает исходный цвет при смене настроек телефона, поэтому красим снова. */
    void paint() {
        if (color == null) return;
        getActivity().getWindow().getDecorView().setBackgroundColor(color);
        getBridge().getWebView().setBackgroundColor(color);
    }
}
