package com.g005.morskoyboy.dev;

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

    private static final String LAUNCH = "launch";
    private static final String LIGHT = "light";

    private Integer color;

    /** Знак, пока игра просыпается. Он того же цвета, что системная заставка: до Android 12 она всегда тёмная. */
    static int launchMark(Context context) {
        boolean light = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            && context.getSharedPreferences(LAUNCH, Context.MODE_PRIVATE).getBoolean(LIGHT, false);
        return light ? R.drawable.launch_mark_light : R.drawable.launch_mark_dark;
    }

    /** Первый экран игры нарисован: знак можно убрать. */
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
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
        int theme = dark ? R.style.AppTheme_NoActionBarLaunch : R.style.AppTheme_NoActionBarLaunchLight;
        getActivity().getSplashScreen().setSplashScreenTheme(theme);
        getContext().getSharedPreferences(LAUNCH, Context.MODE_PRIVATE).edit().putBoolean(LIGHT, !dark).apply();
    }

    /** Capacitor возвращает исходный цвет при смене настроек телефона, поэтому красим снова. */
    void paint() {
        if (color == null) return;
        getActivity().getWindow().getDecorView().setBackgroundColor(color);
        getBridge().getWebView().setBackgroundColor(color);
    }
}
