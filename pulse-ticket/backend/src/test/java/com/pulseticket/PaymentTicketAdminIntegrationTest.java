package com.pulseticket;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pulseticket.domain.dto.CreatePaymentRequest;
import com.pulseticket.domain.dto.MockPayNotifyRequest;
import com.pulseticket.domain.entity.ETicket;
import com.pulseticket.domain.entity.LocalMessage;
import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.enums.OrderStatus;
import com.pulseticket.domain.enums.TicketStatus;
import com.pulseticket.domain.vo.PaymentCashierVO;
import com.pulseticket.infrastructure.cache.InMemoryRateLimiter;
import com.pulseticket.infrastructure.cache.InMemorySeckillStockGate;
import com.pulseticket.infrastructure.mq.OrderCloseEvent;
import com.pulseticket.infrastructure.mq.OrderCloseProcessor;
import com.pulseticket.infrastructure.mq.OrderCreateConsumer;
import com.pulseticket.infrastructure.mq.OrderCreateEvent;
import com.pulseticket.mapper.ETicketMapper;
import com.pulseticket.mapper.LocalMessageMapper;
import com.pulseticket.mapper.TicketOrderMapper;
import com.pulseticket.mapper.TicketSlotMapper;
import com.pulseticket.service.PaymentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PaymentTicketAdminIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private InMemorySeckillStockGate stockGate;

    @Autowired
    private InMemoryRateLimiter rateLimiter;

    @Autowired
    private LocalMessageMapper localMessageMapper;

    @Autowired
    private TicketOrderMapper ticketOrderMapper;

    @Autowired
    private TicketSlotMapper ticketSlotMapper;

    @Autowired
    private ETicketMapper eTicketMapper;

    @Autowired
    private OrderCreateConsumer orderCreateConsumer;

    @Autowired
    private OrderCloseProcessor orderCloseProcessor;

    @Autowired
    private PaymentService paymentService;

    @BeforeEach
    void resetRateLimit() {
        rateLimiter.clear();
    }

    @Test
    void shouldVerifyPaymentCallbackCheckInRefundReconcileAndTripWeaverFlow() throws Exception {
        String adminToken = loginAndGetToken("admin", "Pulse@2026");
        String gateToken = loginAndGetToken("gate01", "Pulse@2026");
        String userToken = loginAndGetToken("demo", "Pulse@2026");

        // Warmup slot 2
        mockMvc.perform(post("/api/v1/admin/slots/2/warmup")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        // Fetch demo user's 2 seeded visitors
        MvcResult visitorsRes = mockMvc.perform(get("/api/v1/visitors")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode visitors = objectMapper.readTree(visitorsRes.getResponse().getContentAsString()).path("data");
        long visitor1Id = visitors.get(0).path("id").asLong();
        long visitor2Id = visitors.get(1).path("id").asLong();

        // === FLOW A: Book -> Pay (HMAC verified + idempotent replay) -> Gate Check-In -> Block Refund ===
        long order1 = bookAndCreateOrder(userToken, 2L, visitor1Id);

        MvcResult payCreateRes = mockMvc.perform(post("/api/v1/payments/create")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"orderNo": %d, "channel": "MOCK_ALIPAY"}
                                """.formatted(order1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mockCallbackSignature").isNotEmpty())
                .andReturn();
        JsonNode cashier = objectMapper.readTree(payCreateRes.getResponse().getContentAsString()).path("data");
        long payNo = cashier.path("payNo").asLong();
        String tradeNo = cashier.path("mockThirdPartyTradeNo").asText();
        String signature = cashier.path("mockCallbackSignature").asText();

        // Tampered HMAC signature must fail with 401
        mockMvc.perform(post("/api/v1/payments/mock/notify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "payNo": %d,
                                  "orderNo": %d,
                                  "channel": "MOCK_ALIPAY",
                                  "thirdPartyTradeNo": "%s",
                                  "status": "SUCCESS",
                                  "signature": "tampered-invalid-signature"
                                }
                                """.formatted(payNo, order1, tradeNo)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value(40130));

        // Valid HMAC callback issues e-ticket
        String validNotifyBody = """
                {
                  "payNo": %d,
                  "orderNo": %d,
                  "channel": "MOCK_ALIPAY",
                  "thirdPartyTradeNo": "%s",
                  "status": "SUCCESS",
                  "signature": "%s"
                }
                """.formatted(payNo, order1, tradeNo, signature);

        MvcResult notifyRes1 = mockMvc.perform(post("/api/v1/payments/mock/notify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validNotifyBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.ticketCode").isNotEmpty())
                .andExpect(jsonPath("$.data.ticketStatus").value(TicketStatus.UNUSED.getCode()))
                .andReturn();
        String ticketCode = objectMapper.readTree(notifyRes1.getResponse().getContentAsString())
                .path("data").path("ticketCode").asText();

        // Idempotent replay of same callback returns identical ticketCode
        mockMvc.perform(post("/api/v1/payments/mock/notify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validNotifyBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.ticketCode").value(ticketCode));

        // Regular USER is forbidden from gate check-in
        mockMvc.perform(post("/api/v1/admin/tickets/" + ticketCode + "/check-in")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());

        // GATE_STAFF inspects & checks in ticket
        mockMvc.perform(get("/api/v1/admin/tickets/" + ticketCode)
                        .header("Authorization", "Bearer " + gateToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.ticketStatus").value(TicketStatus.UNUSED.getCode()));

        mockMvc.perform(post("/api/v1/admin/tickets/" + ticketCode + "/check-in")
                        .header("Authorization", "Bearer " + gateToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.ticketStatus").value(TicketStatus.CHECKED_IN.getCode()))
                .andExpect(jsonPath("$.data.checkedInBy").value("gate01"));

        // Duplicate check-in must fail
        mockMvc.perform(post("/api/v1/admin/tickets/" + ticketCode + "/check-in")
                        .header("Authorization", "Bearer " + gateToken))
                .andExpect(status().isConflict());

        // Refund after check-in must be rejected!
        mockMvc.perform(post("/api/v1/orders/" + order1 + "/cancel")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(40923));

        // === FLOW B: Book -> Pay -> Refund -> Ticket Voided + Stock Restored + Visitor Can Rebook ===
        int stockBeforeOrder2 = ticketSlotMapper.selectById(2L).getAvailableStock();
        long order2 = bookAndCreateOrder(userToken, 2L, visitor2Id);
        payOrderViaApi(userToken, order2);

        assertThat(ticketSlotMapper.selectById(2L).getAvailableStock()).isEqualTo(stockBeforeOrder2 - 1);
        assertThat(stockGate.getRemainingStock(2L)).isEqualTo(stockBeforeOrder2 - 1);

        // Refund order2
        mockMvc.perform(post("/api/v1/orders/" + order2 + "/cancel")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk());

        assertThat(ticketOrderMapper.selectByOrderNo(order2).getStatus()).isEqualTo(OrderStatus.REFUNDED.getCode());
        assertThat(eTicketMapper.selectByOrderNo(order2).getTicketStatus()).isEqualTo(TicketStatus.VOIDED.getCode());
        assertThat(ticketSlotMapper.selectById(2L).getAvailableStock()).isEqualTo(stockBeforeOrder2);
        assertThat(stockGate.getRemainingStock(2L)).isEqualTo(stockBeforeOrder2);

        // Visitor 2 can immediately rebook slot 2 after refund!
        long order2Rebook = bookAndCreateOrder(userToken, 2L, visitor2Id);
        assertThat(order2Rebook).isPositive();

        // === FLOW C: Admin Reconcile, Dashboard Overview, Batch Scheduling, TripWeaver Availability ===
        mockMvc.perform(post("/api/v1/admin/reconcile/slots/2")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.consistent").value(1));

        mockMvc.perform(get("/api/v1/admin/dashboard/overview")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.checkedInOrders").value(1))
                .andExpect(jsonPath("$.data.refundedOrders").value(1));

        // Batch schedule 7 days for spot 1 (Monday closed_days='1' should skip Mondays -> 6 days * 2 = 12 slots)
        LocalDate futureStart = LocalDate.now().plusDays(10);
        LocalDate futureEnd = futureStart.plusDays(6);
        mockMvc.perform(post("/api/v1/admin/slots/batch")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "spotId": 1,
                                  "startDate": "%s",
                                  "endDate": "%s",
                                  "totalStock": 150,
                                  "autoWarmup": true
                                }
                                """.formatted(futureStart, futureEnd)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.createdCount").value(12));

        // TripWeaver internal availability endpoint
        mockMvc.perform(get("/api/v1/internal/availability").param("city", "北京"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2))
                .andExpect(jsonPath("$.data[0].closedDays").value("1"));
    }

    @Test
    void shouldGuaranteeStrictMutualExclusionBetweenConcurrentPayAndTimeoutClose() throws Exception {
        String adminToken = loginAndGetToken("admin", "Pulse@2026");
        String userToken = loginAndGetToken("demo", "Pulse@2026");

        // Warmup slot 2 and create a fresh visitor so this test is isolated
        mockMvc.perform(post("/api/v1/admin/slots/2/warmup")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        MvcResult newVisitorRes = mockMvc.perform(post("/api/v1/visitors")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "realName": "竞态测试员",
                                  "idCard": "440101199912319999",
                                  "phone": "13911112222"
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn();
        long raceVisitorId = objectMapper.readTree(newVisitorRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        int stockBefore = ticketSlotMapper.selectById(2L).getAvailableStock();
        long orderNo = bookAndCreateOrder(userToken, 2L, raceVisitorId);
        TicketOrder created = ticketOrderMapper.selectByOrderNo(orderNo);

        CreatePaymentRequest createPayReq = new CreatePaymentRequest();
        createPayReq.setOrderNo(orderNo);
        createPayReq.setChannel("MOCK_WECHAT");
        PaymentCashierVO cashier = paymentService.createPayment(created.getUserId(), createPayReq);

        MockPayNotifyRequest notifyReq = new MockPayNotifyRequest();
        notifyReq.setPayNo(Long.valueOf(cashier.getPayNo()));
        notifyReq.setOrderNo(orderNo);
        notifyReq.setChannel("MOCK_WECHAT");
        notifyReq.setThirdPartyTradeNo(cashier.getMockThirdPartyTradeNo());
        notifyReq.setStatus(cashier.getMockCallbackStatus());
        notifyReq.setSignature(cashier.getMockCallbackSignature());

        OrderCloseEvent closeEvent = OrderCloseEvent.builder()
                .orderNo(orderNo)
                .slotId(2L)
                .idCardHash(created.getIdCardHash())
                .build();

        // Race payment callback against DLX timeout-close on the exact same UNPAID order!
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CyclicBarrier barrier = new CyclicBarrier(2);
        AtomicBoolean payWon = new AtomicBoolean(false);
        AtomicBoolean closeWon = new AtomicBoolean(false);

        Future<?> payFuture = pool.submit(() -> {
            try {
                barrier.await(5, TimeUnit.SECONDS);
                paymentService.handleMockNotify(notifyReq);
                payWon.set(true);
            } catch (Exception ignored) {
                // Expected if timeout-close won the CAS race first
            }
        });

        Future<?> closeFuture = pool.submit(() -> {
            try {
                barrier.await(5, TimeUnit.SECONDS);
                closeWon.set(orderCloseProcessor.closeIfUnpaid(closeEvent));
            } catch (Exception ignored) {
                // Ignored
            }
        });

        payFuture.get(10, TimeUnit.SECONDS);
        closeFuture.get(10, TimeUnit.SECONDS);
        pool.shutdownNow();

        // Strictly ONE of the two operations must succeed!
        assertThat(payWon.get() ^ closeWon.get()).isTrue();

        TicketOrder finalOrder = ticketOrderMapper.selectByOrderNo(orderNo);
        ETicket ticket = eTicketMapper.selectByOrderNo(orderNo);
        int finalDbStock = ticketSlotMapper.selectById(2L).getAvailableStock();
        int finalRedisStock = stockGate.getRemainingStock(2L);

        if (payWon.get()) {
            assertThat(finalOrder.getStatus()).isEqualTo(OrderStatus.PAID.getCode());
            assertThat(ticket).isNotNull();
            assertThat(finalDbStock).isEqualTo(stockBefore - 1);
            assertThat(finalRedisStock).isEqualTo(stockBefore - 1);
        } else {
            assertThat(finalOrder.getStatus()).isEqualTo(OrderStatus.CLOSED_TIMEOUT.getCode());
            assertThat(ticket).isNull();
            assertThat(finalDbStock).isEqualTo(stockBefore);
            assertThat(finalRedisStock).isEqualTo(stockBefore);
        }
    }

    private long bookAndCreateOrder(String userToken, Long slotId, Long visitorId) throws Exception {
        MvcResult seckillRes = mockMvc.perform(post("/api/v1/orders/seckill")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"slotId": %d, "visitorId": %d}
                                """.formatted(slotId, visitorId)))
                .andExpect(status().isOk())
                .andReturn();
        long orderNo = objectMapper.readTree(seckillRes.getResponse().getContentAsString())
                .path("data").path("orderNo").asLong();
        LocalMessage msg = localMessageMapper.selectById("OC-" + orderNo);
        OrderCreateEvent event = objectMapper.readValue(msg.getPayloadJson(), OrderCreateEvent.class);
        orderCreateConsumer.processEvent(event);
        return orderNo;
    }

    private void payOrderViaApi(String userToken, long orderNo) throws Exception {
        MvcResult payRes = mockMvc.perform(post("/api/v1/payments/create")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"orderNo": %d, "channel": "MOCK_WECHAT"}
                                """.formatted(orderNo)))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode c = objectMapper.readTree(payRes.getResponse().getContentAsString()).path("data");
        mockMvc.perform(post("/api/v1/payments/mock/notify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "payNo": %s,
                                  "orderNo": %d,
                                  "channel": "MOCK_WECHAT",
                                  "thirdPartyTradeNo": "%s",
                                  "status": "SUCCESS",
                                  "signature": "%s"
                                }
                                """.formatted(c.path("payNo").asText(), orderNo,
                                c.path("mockThirdPartyTradeNo").asText(),
                                c.path("mockCallbackSignature").asText())))
                .andExpect(status().isOk());
    }

    private String loginAndGetToken(String username, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username": "%s", "password": "%s"}
                                """.formatted(username, password)))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString())
                .path("data").path("token").asText();
    }
}
