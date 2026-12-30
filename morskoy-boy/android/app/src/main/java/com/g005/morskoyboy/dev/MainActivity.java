package com.g005.morskoyboy.dev;

import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.splashscreen.SplashScreen;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewOutcomeReceiver;
import androidx.webkit.WebViewStartUpConfig;
import androidx.webkit.WebViewStartUpResult;
import androidx.webkit.WebViewStartupException;
import java.util.concurrent.Executors;

/**
 * Лёгкий вход. Сразу рисует знак и принимает касания, а встроенный браузер, самую долгую часть запуска,
 * будит уже после этого и по частям. Раньше всё шло одним куском до первого кадра, и на слабом телефоне
 * Android успевал сказать «приложение не отвечает».
 */
public class MainActivity extends AppCompatActivity {

    /** Если браузер не отозвался, всё равно открываем игру: она разбудит его сама. */
    private static final long WARM_UP_LIMIT_MS = 10_000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean opened;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this).setOnExitAnimationListener(view -> view.remove());
        super.onCreate(savedInstanceState);
        // Игра уже открыта под нами, просто её запустили другим путём. Вторая не нужна.
        if (!isTaskRoot()) {
            opened = true;
            finish();
            return;
        }
        // На тёмном знаке полоса под кнопками телефона иначе мигнёт белым.
        if (FramePlugin.launchMark(this) == R.drawable.launch_mark_dark) {
            SystemBarStyle clear = SystemBarStyle.dark(Color.TRANSPARENT);
            EdgeToEdge.enable(this, clear, clear);
        } else {
            EdgeToEdge.enable(this);
        }
        // На знаке нажимать нечего. Иначе касания копятся, пока браузер просыпается, и Android жалуется на игру.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE);
        View mark = new View(this);
        mark.setBackgroundResource(FramePlugin.launchMark(this));
        setContentView(mark);
        main.postDelayed(this::openGame, WARM_UP_LIMIT_MS);
        // Два шага очереди после появления: сначала кадр и касания, потом работа.
        mark.post(() -> main.post(this::warmUp));
    }

    private void warmUp() {
        if (opened) return;
        WebViewStartUpConfig config = new WebViewStartUpConfig.Builder(Executors.newSingleThreadExecutor()).build();
        WebViewCompat.startUpWebView(
            getApplicationContext(),
            config,
            new WebViewOutcomeReceiver<WebViewStartUpResult, WebViewStartupException>() {
                @Override
                public void onResult(WebViewStartUpResult result) {
                    main.post(() -> openGame());
                }

                @Override
                public void onError(WebViewStartupException error) {
                    main.post(() -> openGame());
                }
            }
        );
    }

    private void openGame() {
        if (opened || isFinishing() || isDestroyed()) return;
        opened = true;
        startActivity(new Intent(this, GameActivity.class).addFlags(Intent.FLAG_ACTIVITY_NO_ANIMATION));
        finish();
        overridePendingTransition(0, 0);
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        super.onDestroy();
    }
}
