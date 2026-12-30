package com.g005.morskoyboy.dev;

import java.util.function.Consumer;

/** Итог одного показа рекламы. Google может ответить дважды или не по порядку, игра получает ровно один ответ. */
final class AdAnswer {

    private final Consumer<String> send;
    private boolean earned;
    private boolean answered;

    AdAnswer(Consumer<String> send) {
        this.send = send;
    }

    synchronized void earn() {
        earned = true;
    }

    void dismissed() {
        answer(false);
    }

    void failed() {
        answer(true);
    }

    private void answer(boolean failed) {
        String result;
        synchronized (this) {
            if (answered) return;
            answered = true;
            result = failed ? "failed" : earned ? "rewarded" : "closed";
        }
        send.accept(result);
    }
}
