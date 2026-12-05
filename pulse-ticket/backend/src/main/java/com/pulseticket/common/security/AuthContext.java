package com.pulseticket.common.security;

import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;

public final class AuthContext {

    private static final ThreadLocal<AuthUser> CURRENT = new ThreadLocal<>();

    private AuthContext() {
    }

    public static void set(AuthUser user) {
        CURRENT.set(user);
    }

    public static AuthUser get() {
        return CURRENT.get();
    }

    public static AuthUser require() {
        AuthUser user = CURRENT.get();
        if (user == null) {
            throw new BizException(ErrorCode.UNAUTHORIZED);
        }
        return user;
    }

    public static void clear() {
        CURRENT.remove();
    }
}
