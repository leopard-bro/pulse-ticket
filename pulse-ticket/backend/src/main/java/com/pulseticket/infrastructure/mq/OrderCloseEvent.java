package com.pulseticket.infrastructure.mq;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrderCloseEvent {
    private Long orderNo;
    private Long slotId;
    private String idCardHash;
    private Long userId;
}
