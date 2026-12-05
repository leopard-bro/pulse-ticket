package com.pulseticket.domain.enums;

import lombok.Getter;

@Getter
public enum TicketStatus {
    UNUSED(0, "待核销"),
    CHECKED_IN(1, "已核销"),
    VOIDED(2, "已作废");

    private final int code;
    private final String label;

    TicketStatus(int code, String label) {
        this.code = code;
        this.label = label;
    }

    public static String labelOf(Integer code) {
        if (code == null) {
            return "未知";
        }
        for (TicketStatus s : values()) {
            if (s.code == code) {
                return s.label;
            }
        }
        return "状态" + code;
    }
}
