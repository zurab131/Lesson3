package com.g009.lastsignal.dev;

import android.graphics.Color;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Красит полосы под часами и кнопками телефона в цвет выбранного оформления. */
@CapacitorPlugin(name = "Frame")
public class FramePlugin extends Plugin {

    private Integer color;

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
        getActivity().runOnUiThread(() -> {
            paint();
            call.resolve();
        });
    }

    /** Повторяет последний выбранный цвет. */
    void paint() {
        if (color == null) return;
        getActivity().getWindow().getDecorView().setBackgroundColor(color);
        getBridge().getWebView().setBackgroundColor(color);
    }
}
