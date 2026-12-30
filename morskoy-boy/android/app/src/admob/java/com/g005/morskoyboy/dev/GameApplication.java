package com.g005.morskoyboy.dev;

import android.app.Application;
import androidx.annotation.NonNull;
import androidx.work.Configuration;

/**
 * WorkManager приходит вместе с рекламой Google и сам запускается вместе с игрой, хотя нужен только рекламе.
 * В манифесте этот запуск выключен: библиотека поднимется здесь, когда её впервые спросят.
 */
public class GameApplication extends Application implements Configuration.Provider {

    @NonNull
    @Override
    public Configuration getWorkManagerConfiguration() {
        return new Configuration.Builder().build();
    }
}
