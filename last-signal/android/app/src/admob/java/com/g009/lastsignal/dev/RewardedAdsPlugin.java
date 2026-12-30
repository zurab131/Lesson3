package com.g009.lastsignal.dev;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

/** Добровольная реклама за награду: Google Mobile Ads и вопрос о согласии UMP. */
@CapacitorPlugin(name = "RewardedAds")
public class RewardedAdsPlugin extends Plugin {

    /** Реклама играет тише обычного: игра задумана спокойной. */
    private static final float AD_VOLUME = 0.3f;
    /** Загруженный ролик Google считает годным около часа. */
    private static final long AD_LIFE_MS = 55 * 60 * 1000L;

    private interface Done {
        void run(boolean ok);
    }

    private boolean adsReady;
    private RewardedAd ad;
    private long adLoadedAt;

    private void onUiThread(Runnable action) {
        getActivity().runOnUiThread(action);
    }

    private static void answer(PluginCall call, String event) {
        call.resolve(new JSObject().put("event", event));
    }

    @PluginMethod
    public void load(PluginCall call) {
        onUiThread(() -> {
            if (ad != null && System.currentTimeMillis() - adLoadedAt < AD_LIFE_MS) {
                answerLoad(call, true);
                return;
            }
            ad = null;
            askConsent(allowed -> {
                if (!allowed) {
                    answerLoad(call, false);
                    return;
                }
                prepareAds(() -> requestAd(call));
            });
        });
    }

    /** Там, где закон требует согласия на рекламу, Google сам показывает вопрос. */
    private void askConsent(Done done) {
        ConsentInformation consent = UserMessagingPlatform.getConsentInformation(getContext());
        consent.requestConsentInfoUpdate(
            getActivity(),
            new ConsentRequestParameters.Builder().build(),
            () -> {
                if (consent.getConsentStatus() != ConsentInformation.ConsentStatus.REQUIRED) {
                    done.run(consent.canRequestAds());
                    return;
                }
                UserMessagingPlatform.loadConsentForm(
                    getContext(),
                    form -> {
                        tellConsent(true);
                        form.show(getActivity(), error -> {
                            tellConsent(false);
                            done.run(consent.canRequestAds());
                        });
                    },
                    error -> done.run(consent.canRequestAds())
                );
            },
            error -> done.run(consent.canRequestAds())
        );
    }

    /** Пока игрок читает вопрос о согласии, время ожидания рекламы не идёт. */
    private void tellConsent(boolean open) {
        notifyListeners("consent", new JSObject().put("open", open));
    }

    private void prepareAds(Runnable next) {
        if (adsReady) {
            next.run();
            return;
        }
        MobileAds.setRequestConfiguration(
            new RequestConfiguration.Builder()
                .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_G)
                .build()
        );
        // Google просит запускать свою часть не в главном потоке.
        new Thread(() -> MobileAds.initialize(getContext(), status -> onUiThread(() -> {
            adsReady = true;
            MobileAds.setAppVolume(AD_VOLUME);
            next.run();
        }))).start();
    }

    private void requestAd(PluginCall call) {
        String unit = getContext().getString(R.string.admob_rewarded_id);
        RewardedAd.load(getContext(), unit, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override
            public void onAdLoaded(RewardedAd loaded) {
                ad = loaded;
                adLoadedAt = System.currentTimeMillis();
                answerLoad(call, true);
            }

            @Override
            public void onAdFailedToLoad(LoadAdError error) {
                answerLoad(call, false);
            }
        });
    }

    private static void answerLoad(PluginCall call, boolean loaded) {
        call.resolve(new JSObject().put("loaded", loaded));
    }

    @PluginMethod
    public void show(PluginCall call) {
        onUiThread(() -> {
            RewardedAd current = ad;
            ad = null;
            if (current == null) {
                answer(call, "failed");
                return;
            }
            AdAnswer result = new AdAnswer(text -> answer(call, text));
            current.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    result.dismissed();
                }

                @Override
                public void onAdFailedToShowFullScreenContent(AdError error) {
                    result.failed();
                }
            });
            current.show(getActivity(), reward -> {
                result.earn();
                // Сразу, не дожидаясь закрытия ролика: игру могут остановить раньше.
                notifyListeners("reward", new JSObject());
            });
        });
    }

    @PluginMethod
    public void privacyOptions(PluginCall call) {
        onUiThread(() -> UserMessagingPlatform.showPrivacyOptionsForm(getActivity(), error -> call.resolve()));
    }
}
