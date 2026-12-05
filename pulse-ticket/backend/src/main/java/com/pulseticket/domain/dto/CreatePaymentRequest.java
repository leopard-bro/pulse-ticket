package com.pulseticket.domain.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

@Data
public class CreatePaymentRequest {

    @NotNull(message = "订单号不能为空")
    private Long orderNo;

    @NotBlank(message = "支付渠道不能为空")
    @Pattern(regexp = "^(MOCK_ALIPAY|MOCK_WECHAT)$", message = "支付渠道仅支持 MOCK_ALIPAY 或 MOCK_WECHAT")
    private String channel;
}
