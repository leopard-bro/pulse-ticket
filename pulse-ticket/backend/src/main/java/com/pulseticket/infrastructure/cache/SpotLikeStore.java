package com.pulseticket.infrastructure.cache;

import java.util.Collection;
import java.util.function.Supplier;

public interface SpotLikeStore {

    record ToggleResult(boolean liked, long likeCount) {
    }

    ToggleResult toggleLike(Long spotId, Long userId, Supplier<Collection<Long>> dbUserIdsLoader);

    long countLikes(Long spotId, Supplier<Collection<Long>> dbUserIdsLoader);

    boolean isLikedBy(Long spotId, Long userId, Supplier<Collection<Long>> dbUserIdsLoader);

    void evict(Long spotId);
}
