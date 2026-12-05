package com.pulseticket.common;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface RateLimit {

    /**
     * Logical scope prefix (e.g. "seckill")
     */
    String scope();

    /**
     * Max allowed requests per window per identity (userId if logged in, otherwise client IP)
     */
    int limit() default 10;

    /**
     * Window duration in seconds
     */
    int windowSeconds() default 10;
}
