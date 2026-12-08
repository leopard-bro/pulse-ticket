package com.pulseticket.domain.enums;

import lombok.Getter;

@Getter
public enum TimeSlot {
    DIGITAL_PASS(0, "3D 虚拟参观通票（不限时段）"),
    MORNING(1, "上午场 (08:30-12:00)"),
    AFTERNOON(2, "下午场 (12:30-16:30)");

    private final int code;
    private final String label;

    TimeSlot(int code, String label) {
        this.code = code;
        this.label = label;
    }

    public static String labelOf(Integer code) {
        if (code == null) {
            return "未知时段";
        }
        for (TimeSlot ts : values()) {
            if (ts.code == code) {
                return ts.label;
            }
        }
        return "时段" + code;
    }
}
