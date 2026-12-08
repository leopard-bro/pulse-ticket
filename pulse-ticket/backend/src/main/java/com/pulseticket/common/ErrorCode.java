package com.pulseticket.common;

import lombok.Getter;

@Getter
public enum ErrorCode {
    SUCCESS(0, "OK"),
    BAD_REQUEST(40000, "请求参数不合法"),
    UNAUTHORIZED(40100, "未登录或登录已过期"),
    FORBIDDEN(40300, "无权访问该资源"),
    NOT_FOUND(40400, "请求的资源不存在"),
    CONFLICT(40900, "资源冲突"),
    TOO_MANY_REQUESTS(42900, "请求过于频繁，请稍后重试"),

    // Auth & Visitor
    USERNAME_EXISTS(40901, "用户名已存在"),
    INVALID_CREDENTIALS(40101, "用户名或密码错误"),
    ACCOUNT_DISABLED(40301, "账号已被禁用"),
    VISITOR_ALREADY_EXISTS(40902, "该实名证件号已在常用出行人列表中"),
    VISITOR_NOT_FOUND(40402, "出行人不存在"),

    // Spot & Slot
    SPOT_NOT_FOUND(40410, "景区不存在或已下架"),
    SLOT_NOT_FOUND(40411, "门票票池不存在"),
    SLOT_NOT_ON_SALE(40910, "该景区门票暂未开售或已停售"),

    // Seckill & Order (M2/M3 ready)
    STOCK_NOT_WARMED_UP(40920, "票池尚未就绪，请稍后重试"),
    STOCK_SOLD_OUT(40921, "当前景区门票余量已售罄"),
    DUPLICATE_BOOKING(40922, "您当前账号已持有或存在待支付的该景点门票，每账号限购一张"),
    ORDER_NOT_FOUND(40420, "订单不存在"),
    ORDER_STATE_INVALID(40923, "当前订单状态不允许此操作"),
    TICKET_NOT_FOUND(40430, "电子门票不存在"),
    TICKET_STATE_INVALID(40930, "电子门票状态异常，无法核销"),
    PAYMENT_SIGNATURE_INVALID(40130, "支付回调签名校验失败"),

    // Spot Likes & Comments
    COMMENT_NOT_FOUND(40440, "评论不存在或已删除"),
    COMMENT_DELETE_FORBIDDEN(40340, "仅评论作者或管理员可删除该评论"),

    // Virtual 3D Tour
    VIRTUAL_TOUR_ACCESS_DENIED(40350, "需先购买该景区有效电子门票后方可进入 3D 虚拟景点"),
    VIRTUAL_TOUR_NOT_READY(40450, "该景区的 3D 虚拟建模场景正在筹备中"),

    INTERNAL_ERROR(50000, "系统繁忙，请稍后重试");

    private final int code;
    private final String message;

    ErrorCode(int code, String message) {
        this.code = code;
        this.message = message;
    }
}
