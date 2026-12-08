package com.pulseticket.common;

import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Runs cache/Redis/MQ side-effects strictly AFTER the surrounding DB transaction commits,
 * preventing Redis-MySQL divergence when a transaction rolls back.
 */
public final class TransactionCommitHelper {

    private TransactionCommitHelper() {
    }

    public static void afterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()
                && TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }
}
