package com.g009.lastsignal.dev;

import static org.junit.Assert.assertEquals;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.junit.Test;

public class AdAnswerTest {

    private final List<String> got = new ArrayList<>();
    private final AdAnswer ad = new AdAnswer(got::add);

    @Test
    public void rewardTwiceAndDismissTwiceGiveOneHint() {
        ad.earn();
        ad.earn();
        ad.dismissed();
        ad.dismissed();
        ad.failed();
        assertEquals(Collections.singletonList("rewarded"), got);
    }

    @Test
    public void closedEarlyGivesNothingEvenIfRewardComesLater() {
        ad.dismissed();
        ad.earn();
        ad.dismissed();
        assertEquals(Collections.singletonList("closed"), got);
    }

    @Test
    public void failedShowIsNeverRewarded() {
        ad.earn();
        ad.failed();
        ad.dismissed();
        assertEquals(Collections.singletonList("failed"), got);
    }
}
