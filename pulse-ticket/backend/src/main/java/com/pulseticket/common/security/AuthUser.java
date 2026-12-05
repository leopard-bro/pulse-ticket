package com.pulseticket.common.security;

import com.pulseticket.domain.enums.UserRole;

public record AuthUser(Long userId, String username, UserRole role) {
}
