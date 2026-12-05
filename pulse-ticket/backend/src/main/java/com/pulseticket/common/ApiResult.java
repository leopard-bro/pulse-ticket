package com.pulseticket.common;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.slf4j.MDC;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ApiResult<T> {

    private int code;
    private String message;
    private T data;
    private String traceId;
    private long timestamp;

    public static <T> ApiResult<T> ok(T data) {
        return ApiResult.<T>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .data(data)
                .traceId(MDC.get(TraceIdFilter.TRACE_ID_KEY))
                .timestamp(System.currentTimeMillis())
                .build();
    }

    public static ApiResult<Void> ok() {
        return ok(null);
    }

    public static <T> ApiResult<T> fail(ErrorCode errorCode) {
        return fail(errorCode.getCode(), errorCode.getMessage());
    }

    public static <T> ApiResult<T> fail(ErrorCode errorCode, String message) {
        return fail(errorCode.getCode(), message);
    }

    public static <T> ApiResult<T> fail(int code, String message) {
        return ApiResult.<T>builder()
                .code(code)
                .message(message)
                .traceId(MDC.get(TraceIdFilter.TRACE_ID_KEY))
                .timestamp(System.currentTimeMillis())
                .build();
    }
}
