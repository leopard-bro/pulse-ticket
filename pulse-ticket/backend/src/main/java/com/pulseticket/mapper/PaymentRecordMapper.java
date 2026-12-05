package com.pulseticket.mapper;

import com.pulseticket.domain.entity.PaymentRecord;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface PaymentRecordMapper {

    int insert(PaymentRecord record);

    PaymentRecord selectByPayNo(@Param("payNo") Long payNo);

    PaymentRecord selectLatestByOrderNo(@Param("orderNo") Long orderNo);

    List<PaymentRecord> selectByOrderNo(@Param("orderNo") Long orderNo);

    int casMarkSuccess(@Param("payNo") Long payNo,
                       @Param("thirdPartyTradeNo") String thirdPartyTradeNo,
                       @Param("callbackPayload") String callbackPayload,
                       @Param("paidAt") LocalDateTime paidAt);

    int casMarkRefundedByOrderNo(@Param("orderNo") Long orderNo,
                                 @Param("refundedAt") LocalDateTime refundedAt);
}
