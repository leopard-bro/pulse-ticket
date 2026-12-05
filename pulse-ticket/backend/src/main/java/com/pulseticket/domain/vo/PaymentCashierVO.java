package com.pulseticket.domain.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentCashierVO {
    private String payNo;
    private String orderNo;
    private String channel;
    private BigDecimal amount;
    private LocalDateTime expireAt;
    /**
     * Pre-signed mock gateway fields so the simulated cashier page can invoke /payments/mock/notify
     */
    private String mockThirdPartyTradeNo;
    private String mockCallbackStatus;
    private String mockCallbackSignature;
}
