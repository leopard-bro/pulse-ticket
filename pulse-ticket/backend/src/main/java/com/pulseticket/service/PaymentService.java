package com.pulseticket.service;

import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;
import com.pulseticket.common.PaymentSignatureUtil;
import com.pulseticket.common.SnowflakeIdGenerator;
import com.pulseticket.domain.dto.CreatePaymentRequest;
import com.pulseticket.domain.dto.MockPayNotifyRequest;
import com.pulseticket.domain.entity.*;
import com.pulseticket.domain.enums.OrderStatus;
import com.pulseticket.domain.enums.PayStatus;
import com.pulseticket.domain.enums.TicketStatus;
import com.pulseticket.domain.enums.TimeSlot;
import com.pulseticket.domain.vo.ETicketVO;
import com.pulseticket.domain.vo.PaymentCashierVO;
import com.pulseticket.infrastructure.cache.SeckillStockGate;
import com.pulseticket.mapper.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService {

    private final TicketOrderMapper ticketOrderMapper;
    private final TicketSlotMapper ticketSlotMapper;
    private final ScenicSpotMapper scenicSpotMapper;
    private final VisitorMapper visitorMapper;
    private final UserMapper userMapper;
    private final PaymentRecordMapper paymentRecordMapper;
    private final ETicketMapper eTicketMapper;
    private final ETicketService eTicketService;
    private final SeckillStockGate seckillStockGate;
    private final SnowflakeIdGenerator snowflakeIdGenerator;
    private final PaymentSignatureUtil signatureUtil;

    @Transactional(rollbackFor = Exception.class)
    public PaymentCashierVO createPayment(Long userId, CreatePaymentRequest req) {
        TicketOrder order = ticketOrderMapper.selectByOrderNoAndUserId(req.getOrderNo(), userId);
        if (order == null) {
            throw new BizException(ErrorCode.ORDER_NOT_FOUND);
        }
        if (!Integer.valueOf(OrderStatus.UNPAID.getCode()).equals(order.getStatus())) {
            throw new BizException(ErrorCode.ORDER_STATE_INVALID,
                    "当前订单状态为【" + OrderStatus.labelOf(order.getStatus()) + "】，无法发起支付");
        }
        if (order.getExpireAt() != null && LocalDateTime.now().isAfter(order.getExpireAt())) {
            throw new BizException(ErrorCode.ORDER_STATE_INVALID, "订单已超过支付截止时间，系统即将自动关闭");
        }

        long payNo = snowflakeIdGenerator.nextId();
        PaymentRecord record = PaymentRecord.builder()
                .payNo(payNo)
                .orderNo(order.getOrderNo())
                .userId(userId)
                .channel(req.getChannel())
                .amount(order.getPayAmount())
                .payStatus(PayStatus.PENDING.getCode())
                .thirdPartyTradeNo("")
                .build();
        paymentRecordMapper.insert(record);

        String mockTradeNo = req.getChannel() + "-" + UUID.randomUUID().toString().replace("-", "").substring(0, 14).toUpperCase();
        String mockStatus = "SUCCESS";
        String signature = signatureUtil.sign(payNo, order.getOrderNo(), req.getChannel(), mockTradeNo, mockStatus);

        return PaymentCashierVO.builder()
                .payNo(String.valueOf(payNo))
                .orderNo(String.valueOf(order.getOrderNo()))
                .channel(req.getChannel())
                .amount(order.getPayAmount())
                .expireAt(order.getExpireAt())
                .mockThirdPartyTradeNo(mockTradeNo)
                .mockCallbackStatus(mockStatus)
                .mockCallbackSignature(signature)
                .build();
    }

    /**
     * Handles simulated third-party payment async notification:
     * 1. Verifies HMAC-SHA256 signature.
     * 2. Idempotently returns existing e-ticket if already processed.
     * 3. Uses CAS (UPDATE WHERE status = 0) to guarantee strict mutual exclusion against DLX timeout-close.
     * 4. Issues unique E-Ticket within the same DB transaction.
     */
    @Transactional(rollbackFor = Exception.class)
    public ETicketVO handleMockNotify(MockPayNotifyRequest req) {
        boolean valid = signatureUtil.verify(
                req.getPayNo(), req.getOrderNo(), req.getChannel(),
                req.getThirdPartyTradeNo(), req.getStatus(), req.getSignature()
        );
        if (!valid) {
            throw new BizException(ErrorCode.PAYMENT_SIGNATURE_INVALID);
        }

        PaymentRecord record = paymentRecordMapper.selectByPayNo(req.getPayNo());
        if (record == null || !record.getOrderNo().equals(req.getOrderNo())) {
            throw new BizException(ErrorCode.NOT_FOUND, "支付流水与订单不匹配");
        }

        // Idempotent replay handling
        if (Integer.valueOf(PayStatus.SUCCESS.getCode()).equals(record.getPayStatus())) {
            ETicket existingTicket = eTicketMapper.selectByOrderNo(req.getOrderNo());
            if (existingTicket != null) {
                ScenicSpot spot = scenicSpotMapper.selectById(existingTicket.getSpotId());
                return eTicketService.toVO(existingTicket, spot);
            }
        }

        if (!"SUCCESS".equalsIgnoreCase(req.getStatus())) {
            throw new BizException(ErrorCode.BAD_REQUEST, "模拟回调状态非 SUCCESS");
        }

        LocalDateTime now = LocalDateTime.now();
        // CAS transition: UNPAID (0) -> PAID (1). Fails safely if DLX timeout-close won the race.
        int orderUpdated = ticketOrderMapper.casMarkPaid(req.getOrderNo(), now);
        if (orderUpdated == 0) {
            TicketOrder current = ticketOrderMapper.selectByOrderNo(req.getOrderNo());
            if (current != null && Integer.valueOf(OrderStatus.PAID.getCode()).equals(current.getStatus())) {
                ETicket existing = eTicketMapper.selectByOrderNo(req.getOrderNo());
                if (existing != null) {
                    return eTicketService.toVO(existing, scenicSpotMapper.selectById(existing.getSpotId()));
                }
            }
            throw new BizException(ErrorCode.ORDER_STATE_INVALID, "订单已超时关闭，无法出票（资金将原路退回）");
        }

        String callbackSummary = "channel=" + req.getChannel() + ",tradeNo=" + req.getThirdPartyTradeNo() + ",status=" + req.getStatus();
        paymentRecordMapper.casMarkSuccess(req.getPayNo(), req.getThirdPartyTradeNo(), callbackSummary, now);

        TicketOrder order = ticketOrderMapper.selectByOrderNo(req.getOrderNo());
        TicketSlot slot = ticketSlotMapper.selectById(order.getSlotId());
        ScenicSpot spot = scenicSpotMapper.selectById(order.getSpotId());
        String holderBadge;
        if (slot != null && Integer.valueOf(TimeSlot.DIGITAL_PASS.getCode()).equals(slot.getTimeSlot())) {
            User account = userMapper.selectById(order.getUserId());
            holderBadge = account != null ? "@" + account.getUsername() : "";
        } else {
            Visitor visitor = visitorMapper.selectByIdAndUserId(order.getVisitorId(), order.getUserId());
            if (visitor != null) {
                holderBadge = visitor.getIdCardMasked();
            } else {
                User account = userMapper.selectById(order.getUserId());
                holderBadge = account != null ? "@" + account.getUsername() : "";
            }
        }

        String ticketCode = generateTicketCode();
        ETicket ticket = ETicket.builder()
                .ticketCode(ticketCode)
                .orderNo(order.getOrderNo())
                .userId(order.getUserId())
                .spotId(order.getSpotId())
                .slotId(order.getSlotId())
                .visitorName(order.getVisitorName())
                .idCardMasked(holderBadge)
                .playDate(slot.getPlayDate())
                .timeSlot(slot.getTimeSlot())
                .ticketStatus(TicketStatus.UNUSED.getCode())
                .build();
        eTicketMapper.insert(ticket);

        seckillStockGate.saveSeckillResult(order.getOrderNo(), "PAID");
        log.info("Payment callback succeeded & e-ticket issued: orderNo={}, payNo={}, ticketCode={}",
                order.getOrderNo(), req.getPayNo(), ticketCode);
        return eTicketService.toVO(ticket, spot);
    }

    /**
     * Cancels an UNPAID order or refunds a PAID (un-checked-in) order, restoring both DB and Redis stock.
     */
    @Transactional(rollbackFor = Exception.class)
    public void cancelOrRefund(Long userId, Long orderNo) {
        TicketOrder order = ticketOrderMapper.selectByOrderNoAndUserId(orderNo, userId);
        if (order == null) {
            throw new BizException(ErrorCode.ORDER_NOT_FOUND);
        }

        LocalDateTime now = LocalDateTime.now();
        if (Integer.valueOf(OrderStatus.UNPAID.getCode()).equals(order.getStatus())) {
            int closed = ticketOrderMapper.casCloseTimeout(orderNo, now);
            if (closed == 0) {
                throw new BizException(ErrorCode.ORDER_STATE_INVALID, "订单状态已变更，请刷新后重试");
            }
            ticketSlotMapper.restoreStock(order.getSlotId());
            seckillStockGate.rollback(order.getSlotId(), order.getIdCardHash(), orderNo);
            seckillStockGate.saveSeckillResult(orderNo, "CLOSED_TIMEOUT");
            log.info("User cancelled UNPAID orderNo={}, stock restored", orderNo);
            return;
        }

        if (Integer.valueOf(OrderStatus.PAID.getCode()).equals(order.getStatus())) {
            validateRefundDeadline(order);

            int refunded = ticketOrderMapper.casMarkRefunded(orderNo, now);
            if (refunded == 0) {
                throw new BizException(ErrorCode.ORDER_STATE_INVALID, "订单已核销或已退票，无法重复退票");
            }
            eTicketMapper.casVoidByOrderNo(orderNo);
            paymentRecordMapper.casMarkRefundedByOrderNo(orderNo, now);
            ticketSlotMapper.restoreStock(order.getSlotId());
            seckillStockGate.rollback(order.getSlotId(), order.getIdCardHash(), orderNo);
            seckillStockGate.saveSeckillResult(orderNo, "REFUNDED");
            log.info("User refunded PAID orderNo={}, e-ticket voided and stock restored", orderNo);
            return;
        }

        throw new BizException(ErrorCode.ORDER_STATE_INVALID,
                "当前订单状态为【" + OrderStatus.labelOf(order.getStatus()) + "】，不支持取消或退票");
    }

    private void validateRefundDeadline(TicketOrder order) {
        ScenicSpot spot = scenicSpotMapper.selectById(order.getSpotId());
        TicketSlot slot = ticketSlotMapper.selectById(order.getSlotId());
        if (spot == null || slot == null || spot.getRefundDeadlineHours() == null || spot.getRefundDeadlineHours() <= 0) {
            return;
        }
        // Unlimited-time 3D digital passes can be refunded anytime
        if (Integer.valueOf(TimeSlot.DIGITAL_PASS.getCode()).equals(slot.getTimeSlot())) {
            return;
        }
        int startHour = Integer.valueOf(2).equals(slot.getTimeSlot()) ? 12 : 8;
        LocalDateTime slotStart = slot.getPlayDate().atTime(startHour, 30);
        LocalDateTime deadline = slotStart.minusHours(spot.getRefundDeadlineHours());
        if (LocalDateTime.now().isAfter(deadline)) {
            throw new BizException(ErrorCode.ORDER_STATE_INVALID,
                    "已超过开场前 " + spot.getRefundDeadlineHours() + " 小时退票截止时间");
        }
    }

    private String generateTicketCode() {
        return "PT" + UUID.randomUUID().toString().replace("-", "").substring(0, 14).toUpperCase();
    }
}
