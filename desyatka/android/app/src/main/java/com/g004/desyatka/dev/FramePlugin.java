package com.g004.desyatka.dev;

import android.content.Context;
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

    /** Знак на время запуска в том оформлении, которое игрок выбрал в прошлый раз. */
    static int launchMark(Context context) {
        boolean dark = context.getSharedPreferences("launch", Context.MODE_PRIVATE).getBoolean("dark", true);
        return dark ? R.drawable.launch_mark_dark : R.drawable.launch_mark_light;
    }

    /** Первый экран игры нарисован: знак запуска можно убрать. */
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
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", true));
        getActivity().runOnUiThread(() -> {
            paint();
            rememberSplash(dark);
            call.resolve();
        });
    }

    /** Система запоминает заставку следующего запуска. До Android 12 она всегда тёмная. */
    private void rememberSplash(boolean dark) {
        getContext().getSharedPreferences("launch", Context.MODE_PRIVATE).edit().putBoolean("dark", dark).apply();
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
