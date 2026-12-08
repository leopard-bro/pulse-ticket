package com.pulseticket.infrastructure.cache;

import java.util.Collection;
import java.util.function.Supplier;

public interface SpotLikeStore {

    record ToggleResult(boolean liked, long likeCount) {
    }

    ToggleResult toggleLike(Long spotId, Long userId, Supplier<Collection<Long>> dbUserIdsLoader);

    /**
     * Synchronizes an already-hydrated cache entry after a DB transaction commits.
     * No-op when the cache entry is cold (next read will hydrate directly from DB).
     */
    void syncLike(Long spotId, Long userId, boolean liked);

    long countLikes(Long spotId, Supplier<Collection<Long>> dbUserIdsLoader);

    boolean isLikedBy(Long spotId, Long userId, Supplier<Collection<Long>> dbUserIdsLoader);

    void evict(Long spotId);
}
