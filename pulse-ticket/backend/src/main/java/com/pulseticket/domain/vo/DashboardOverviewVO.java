package com.pulseticket.domain.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DashboardOverviewVO {
    private int activeSpotCount;
    private long totalOrders;
    private long unpaidOrders;
    private long paidOrders;
    private long checkedInOrders;
    private long refundedOrders;
    private long closedOrders;
    private long outboxPending;
    private long outboxConfirmed;
    private long outboxFailed;
}
