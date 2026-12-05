package com.pulseticket.domain.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class MockPayNotifyRequest {

    @NotNull(message = "支付单号不能为空")
    private Long payNo;

    @NotNull(message = "订单号不能为空")
    private Long orderNo;

    @NotBlank(message = "支付渠道不能为空")
    private String channel;

    @NotBlank(message = "第三方交易号不能为空")
    private String thirdPartyTradeNo;

    @NotBlank(message = "回调状态不能为空")
    private String status;

    @NotBlank(message = "签名不能为空")
    private String signature;
}
