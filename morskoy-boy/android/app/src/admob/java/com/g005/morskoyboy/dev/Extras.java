package com.g005.morskoyboy.dev;

import com.getcapacitor.BridgeActivity;

/** Сборка с Google Mobile Ads. */
final class Extras {

    private Extras() {}

    static void register(BridgeActivity activity) {
        activity.registerPlugin(RewardedAdsPlugin.class);
    }
}
