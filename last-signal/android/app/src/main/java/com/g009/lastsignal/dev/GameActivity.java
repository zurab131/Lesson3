package com.g009.lastsignal.dev;

import android.content.res.Configuration;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewGroup.LayoutParams;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

/** Сама игра. Открывается из MainActivity, когда встроенный браузер уже готов. */
public class GameActivity extends BridgeActivity {

    /** Если игра почему-то не ответила, знак всё равно уйдёт. */
    private static final long SPLASH_LIMIT_MS = 20_000;

    private View mark;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(FramePlugin.class);
        Extras.register(this);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Знак лежит поверх, пока игра не нарисует такой же на том же месте.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE);
        mark = new View(this);
        mark.setBackgroundResource(R.drawable.launch_mark);
        addContentView(mark, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        mark.postDelayed(this::hideMark, SPLASH_LIMIT_MS);
    }

    /** Первый экран игры нарисован. */
    void hideMark() {
        if (mark == null) return;
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE);
        ((ViewGroup) mark.getParent()).removeView(mark);
        mark = null;
        repaint();
    }

    private FramePlugin frame() {
        PluginHandle handle = getBridge() == null ? null : getBridge().getPlugin("Frame");
        return handle == null ? null : (FramePlugin) handle.getInstance();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        repaint();
    }

    @Override
    public void onResume() {
        super.onResume();
        repaint();
    }

    /** Capacitor возвращает полосам исходный цвет чуть позже, поэтому красим следом за ним. */
    private void repaint() {
        View decor = getWindow().getDecorView();
        Runnable paint = () -> {
            FramePlugin frame = frame();
            if (frame != null) frame.paint();
        };
        decor.post(paint);
        // Android разносит новые настройки по окну не сразу, поэтому красим ещё раз, когда всё улеглось.
        decor.postDelayed(paint, 400);
    }
}
