package com.pulseticket.domain.enums;

import lombok.Getter;

@Getter
public enum PayStatus {
    PENDING(0, "待支付"),
    SUCCESS(1, "支付成功"),
    FAILED(2, "支付失败"),
    REFUNDED(3, "已退款");

    private final int code;
    private final String label;

    PayStatus(int code, String label) {
        this.code = code;
        this.label = label;
    }

    public static String labelOf(Integer code) {
        if (code == null) {
            return "未知";
        }
        for (PayStatus s : values()) {
            if (s.code == code) {
                return s.label;
            }
        }
        return "状态" + code;
    }
}
