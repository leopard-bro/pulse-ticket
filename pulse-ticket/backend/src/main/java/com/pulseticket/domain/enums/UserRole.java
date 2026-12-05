package com.pulseticket.domain.enums;

public enum UserRole {
    USER,
    GATE_STAFF,
    ADMIN;

    public static UserRole fromString(String value) {
        if (value == null) {
            return USER;
        }
        return UserRole.valueOf(value.trim().toUpperCase());
    }
}
