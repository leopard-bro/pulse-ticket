package com.pulseticket.domain.enums;

import lombok.Getter;

@Getter
public enum OrderStatus {
    UNPAID(0, "待支付"),
    PAID(1, "已出票"),
    CLOSED_TIMEOUT(2, "超时关闭"),
    REFUNDED(3, "已退票"),
    CHECKED_IN(4, "已核销");

    private final int code;
    private final String label;

    OrderStatus(int code, String label) {
        this.code = code;
        this.label = label;
    }

    public static String labelOf(Integer code) {
        if (code == null) {
            return "未知";
        }
        for (OrderStatus s : values()) {
            if (s.code == code) {
                return s.label;
            }
        }
        return "状态" + code;
    }
}
