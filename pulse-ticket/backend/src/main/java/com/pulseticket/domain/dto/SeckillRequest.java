package com.pulseticket.domain.dto;

import lombok.Data;

@Data
public class SeckillRequest {

    /**
     * Preferred for 3D virtual attraction digital pass purchase (no date/time slot required).
     */
    private Long spotId;

    /**
     * Optional explicit pool/slot ID (kept for backward compatibility & benchmarks).
     */
    private Long slotId;

    /**
     * Optional legacy visitor ID. When omitted, purchase is bound directly to the authenticated user account.
     */
    private Long visitorId;
}
