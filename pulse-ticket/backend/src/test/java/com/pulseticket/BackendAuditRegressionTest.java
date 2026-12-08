package com.pulseticket;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pulseticket.common.PaymentSignatureUtil;
import com.pulseticket.common.SnowflakeIdGenerator;
import com.pulseticket.common.security.AuthContext;
import com.pulseticket.domain.dto.UpdateSpotPassPoolRequest;
import com.pulseticket.domain.entity.LocalMessage;
import com.pulseticket.domain.entity.PaymentRecord;
import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.entity.TicketSlot;
import com.pulseticket.domain.enums.OrderStatus;
import com.pulseticket.domain.enums.PayStatus;
import com.pulseticket.domain.vo.SpotDetailVO;
import com.pulseticket.infrastructure.cache.InMemoryRateLimiter;
import com.pulseticket.infrastructure.cache.InMemorySeckillStockGate;
import com.pulseticket.infrastructure.cache.SeckillStockGate;
import com.pulseticket.infrastructure.mq.OrderCreateConsumer;
import com.pulseticket.infrastructure.mq.OrderCreateEvent;
import com.pulseticket.infrastructure.mq.OrderCreateProcessor;
import com.pulseticket.mapper.ETicketMapper;
import com.pulseticket.mapper.LocalMessageMapper;
import com.pulseticket.mapper.PaymentRecordMapper;
import com.pulseticket.mapper.TicketOrderMapper;
import com.pulseticket.mapper.TicketSlotMapper;
import com.pulseticket.service.AdminOpsService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:pulseticket_audit_reg_test;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1")
class BackendAuditRegressionTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private InMemoryRateLimiter rateLimiter;

    @Autowired
    private InMemorySeckillStockGate stockGate;

    @Autowired
    private LocalMessageMapper localMessageMapper;

    @Autowired
    private TicketOrderMapper ticketOrderMapper;

    @Autowired
    private TicketSlotMapper ticketSlotMapper;

    @Autowired
    private PaymentRecordMapper paymentRecordMapper;

    @Autowired
    private ETicketMapper eTicketMapper;

    @Autowired
    private OrderCreateConsumer orderCreateConsumer;

    @Autowired
    private AdminOpsService adminOpsService;

    @Autowired
    private SnowflakeIdGenerator snowflakeIdGenerator;

    @Autowired
    private PaymentSignatureUtil signatureUtil;

    @BeforeEach
    void resetState() {
        rateLimiter.clear();
        stockGate.clear();
        AuthContext.clear();
    }

    @Test
    void shouldPreventAuthContextLeakAfter403AndDegradeExpiredTokenOnPublicEndpoints() throws Exception {
        String demoToken = loginAndGetToken("demo", "Pulse@2026");

        // Regular user hitting admin endpoint -> 403 FORBIDDEN, and ThreadLocal must stay clean
        mockMvc.perform(post("/api/v1/admin/slots/1/warmup")
                        .header("Authorization", "Bearer " + demoToken))
                .andExpect(status().isForbidden());
        assertThat(AuthContext.get()).isNull();

        // Stale/invalid Bearer token on public browse endpoints degrades gracefully to anonymous 200
        mockMvc.perform(get("/api/v1/spots")
                        .header("Authorization", "Bearer expired.or.invalid.token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0));

        mockMvc.perform(get("/api/v1/spots/1/comments")
                        .header("Authorization", "Bearer expired.or.invalid.token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0));

        // Protected endpoint still rejects the invalid token with 401
        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer expired.or.invalid.token"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void shouldBlockCrossUserSeckillResultIdorProbing() throws Exception {
        String userAToken = registerAndGetToken("idor_user_a", "Pass1234", "甲同学");
        String userBToken = registerAndGetToken("idor_user_b", "Pass1234", "乙同学");

        MvcResult seckillRes = mockMvc.perform(post("/api/v1/orders/seckill")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"spotId": 1}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("QUEUING"))
                .andReturn();
        long orderNo = objectMapper.readTree(seckillRes.getResponse().getContentAsString())
                .path("data").path("orderNo").asLong();

        // Owner sees QUEUING; other user is blocked with 404 ORDER_NOT_FOUND
        mockMvc.perform(get("/api/v1/orders/" + orderNo + "/result")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("QUEUING"));

        mockMvc.perform(get("/api/v1/orders/" + orderNo + "/result")
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value(40420));

        // After async consumption, owner sees UNPAID (and OD- Outbox persisted), other user still gets 404
        LocalMessage oc = localMessageMapper.selectById("OC-" + orderNo);
        OrderCreateEvent event = objectMapper.readValue(oc.getPayloadJson(), OrderCreateEvent.class);
        assertThat(orderCreateConsumer.processEvent(event)).isEqualTo(OrderCreateProcessor.CreateOutcome.CREATED);
        assertThat(localMessageMapper.selectById("OD-" + orderNo)).isNotNull();

        mockMvc.perform(get("/api/v1/orders/" + orderNo + "/result")
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value(40420));
    }

    @Test
    void shouldKeepActiveBuyerGuardedWhenDuplicateActiveBookingRollsBack() {
        long slotId = 2L;
        String activeIdHash = "d".repeat(64);
        long firstOrderNo = snowflakeIdGenerator.nextId();
        ticketOrderMapper.insert(TicketOrder.builder()
                .orderNo(firstOrderNo)
                .userId(2L)
                .spotId(1L)
                .slotId(slotId)
                .visitorId(2L)
                .visitorName("活跃购票人")
                .idCardHash(activeIdHash)
                .payAmount(new BigDecimal("60.00"))
                .status(OrderStatus.UNPAID.getCode())
                .expireAt(LocalDateTime.now().plusMinutes(15))
                .createdAt(LocalDateTime.now())
                .build());

        // Simulate Redis cold-reset where a second duplicate request slipped through pre-deduct
        stockGate.warmupSlot(slotId, 10, List.of(), Duration.ofHours(1));
        assertThat(stockGate.deduct(slotId, activeIdHash)).isEqualTo(SeckillStockGate.DEDUCT_SUCCESS);
        assertThat(stockGate.getRemainingStock(slotId)).isEqualTo(9);

        long duplicateOrderNo = snowflakeIdGenerator.nextId();
        OrderCreateEvent dupEvent = OrderCreateEvent.builder()
                .orderNo(duplicateOrderNo)
                .userId(2L)
                .spotId(1L)
                .slotId(slotId)
                .visitorId(2L)
                .visitorName("活跃购票人")
                .idCardHash(activeIdHash)
                .payAmount(new BigDecimal("60.00"))
                .expireAt(LocalDateTime.now().plusMinutes(15))
                .createdAt(LocalDateTime.now())
                .build();

        OrderCreateProcessor.CreateOutcome outcome = orderCreateConsumer.processEvent(dupEvent);
        assertThat(outcome).isEqualTo(OrderCreateProcessor.CreateOutcome.DUPLICATE_ACTIVE_BOOKING);
        // Stock restored (+1 -> 10), yet active buyer MUST remain guarded in Redis users set (-3)
        assertThat(stockGate.getRemainingStock(slotId)).isEqualTo(10);
        assertThat(stockGate.deduct(slotId, activeIdHash)).isEqualTo(SeckillStockGate.DEDUCT_DUPLICATE);
    }

    @Test
    void shouldRejectPaymentCallbackForExpiredUnpaidOrderEvenBeforeDlxClosesIt() throws Exception {
        long orderNo = snowflakeIdGenerator.nextId();
        ticketOrderMapper.insert(TicketOrder.builder()
                .orderNo(orderNo)
                .userId(2L)
                .spotId(1L)
                .slotId(1L)
                .visitorId(2L)
                .visitorName("超时测试人")
                .idCardHash("e".repeat(64))
                .payAmount(new BigDecimal("60.00"))
                .status(OrderStatus.UNPAID.getCode())
                .expireAt(LocalDateTime.now().minusMinutes(2))
                .createdAt(LocalDateTime.now().minusMinutes(17))
                .build());

        long payNo = snowflakeIdGenerator.nextId();
        paymentRecordMapper.insert(PaymentRecord.builder()
                .payNo(payNo)
                .orderNo(orderNo)
                .userId(2L)
                .channel("MOCK_ALIPAY")
                .amount(new BigDecimal("60.00"))
                .payStatus(PayStatus.PENDING.getCode())
                .thirdPartyTradeNo("")
                .build());

        String tradeNo = "MOCK_ALIPAY-EXPIRED001";
        String sig = signatureUtil.sign(payNo, orderNo, "MOCK_ALIPAY", tradeNo, "SUCCESS");

        mockMvc.perform(post("/api/v1/payments/mock/notify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "payNo": %d,
                                  "orderNo": %d,
                                  "channel": "MOCK_ALIPAY",
                                  "thirdPartyTradeNo": "%s",
                                  "status": "SUCCESS",
                                  "signature": "%s"
                                }
                                """.formatted(payNo, orderNo, tradeNo, sig)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(40923));

        assertThat(eTicketMapper.selectByOrderNo(orderNo)).isNull();
        assertThat(ticketOrderMapper.selectByOrderNo(orderNo).getStatus()).isEqualTo(OrderStatus.UNPAID.getCode());
    }

    @Test
    void shouldEnforceOptimisticVersionLockOnPassPoolUpdateAndReturnFullSpotFields() {
        UpdateSpotPassPoolRequest req = new UpdateSpotPassPoolRequest();
        req.setTotalStock(260);
        req.setPrice(new BigDecimal("65.00"));
        req.setSaleStatus(1);

        SpotDetailVO updatedVo = adminOpsService.updateSpotPassPool(1L, req);
        assertThat(updatedVo.getTotalStock()).isEqualTo(260);
        assertThat(updatedVo.getAddress()).isNotBlank();
        assertThat(updatedVo.getSummary()).isNotBlank();
        assertThat(updatedVo.getOpenHours()).isNotBlank();

        // Attempting an update with a stale version must match 0 rows
        TicketSlot currentPool = ticketSlotMapper.selectDigitalPassSlotBySpotId(1L);
        TicketSlot stalePool = TicketSlot.builder()
                .id(currentPool.getId())
                .totalStock(999)
                .availableStock(999)
                .price(new BigDecimal("99.00"))
                .saleStartTime(currentPool.getSaleStartTime())
                .saleStatus(1)
                .version(currentPool.getVersion() - 1)
                .build();
        assertThat(ticketSlotMapper.updatePassPool(stalePool)).isEqualTo(0);
    }

    @Test
    void shouldRateLimitAuthRegisterEvenWithRotatingSpoofedXForwardedForHeaders() throws Exception {
        for (int i = 0; i < 15; i++) {
            mockMvc.perform(post("/api/v1/auth/register")
                            .header("X-Forwarded-For", "10.0.0." + (i + 1))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"username": "rl_user_%d", "password": "Pass1234", "nickname": "限流测试"}
                                    """.formatted(i)))
                    .andExpect(status().isOk());
        }

        // 16th attempt from same remoteAddr with a brand-new spoofed X-Forwarded-For must be rejected with 429
        mockMvc.perform(post("/api/v1/auth/register")
                        .header("X-Forwarded-For", "203.0.113.99")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username": "rl_user_blocked", "password": "Pass1234", "nickname": "应被限流"}
                                """))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value(42900));
    }

    @Test
    void shouldMatchBatchSpotStatsAndGroupedDashboardOverview() throws Exception {
        String adminToken = loginAndGetToken("admin", "Pulse@2026");

        MvcResult listRes = mockMvc.perform(get("/api/v1/spots"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode spots = objectMapper.readTree(listRes.getResponse().getContentAsString()).path("data");
        assertThat(spots.size()).isGreaterThan(0);

        JsonNode first = spots.get(0);
        long firstSpotId = first.path("id").asLong();
        MvcResult detailRes = mockMvc.perform(get("/api/v1/spots/" + firstSpotId))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode detail = objectMapper.readTree(detailRes.getResponse().getContentAsString()).path("data");
        assertThat(first.path("commentCount").asLong()).isEqualTo(detail.path("commentCount").asLong());
        assertThat(first.path("likeCount").asLong()).isEqualTo(detail.path("likeCount").asLong());

        MvcResult overviewRes = mockMvc.perform(get("/api/v1/admin/dashboard/overview")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode ov = objectMapper.readTree(overviewRes.getResponse().getContentAsString()).path("data");
        long sumStatuses = ov.path("unpaidOrders").asLong()
                + ov.path("paidOrders").asLong()
                + ov.path("checkedInOrders").asLong()
                + ov.path("refundedOrders").asLong()
                + ov.path("closedOrders").asLong();
        assertThat(ov.path("totalOrders").asLong()).isEqualTo(sumStatuses);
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

    private String registerAndGetToken(String username, String password, String nickname) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username": "%s", "password": "%s", "nickname": "%s"}
                                """.formatted(username, password, nickname)))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString())
                .path("data").path("token").asText();
    }
}
