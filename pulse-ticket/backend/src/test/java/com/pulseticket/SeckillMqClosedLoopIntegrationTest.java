package com.pulseticket;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pulseticket.domain.entity.LocalMessage;
import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.entity.TicketSlot;
import com.pulseticket.domain.enums.OrderStatus;
import com.pulseticket.infrastructure.cache.InMemoryRateLimiter;
import com.pulseticket.infrastructure.cache.InMemorySeckillStockGate;
import com.pulseticket.infrastructure.mq.OrderCloseEvent;
import com.pulseticket.infrastructure.mq.OrderCloseProcessor;
import com.pulseticket.infrastructure.mq.OrderCreateConsumer;
import com.pulseticket.infrastructure.mq.OrderCreateEvent;
import com.pulseticket.infrastructure.mq.OrderCreateProcessor;
import com.pulseticket.mapper.LocalMessageMapper;
import com.pulseticket.mapper.TicketOrderMapper;
import com.pulseticket.mapper.TicketSlotMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SeckillMqClosedLoopIntegrationTest {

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
    private OrderCreateConsumer orderCreateConsumer;

    @Autowired
    private OrderCloseProcessor orderCloseProcessor;

    @BeforeEach
    void resetInMemoryInfra() {
        stockGate.clear();
        rateLimiter.clear();
    }

    @Test
    void shouldCompleteSeckillOutboxAsyncCreateTimeoutCloseAndRebookFlow() throws Exception {
        String adminToken = loginAndGetToken("admin", "Pulse@2026");
        String userToken = loginAndGetToken("demo", "Pulse@2026");

        // Regular user must be forbidden from admin warmup
        mockMvc.perform(post("/api/v1/admin/slots/1/warmup")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());

        // Fetch demo user's first visitor
        MvcResult visitorsRes = mockMvc.perform(get("/api/v1/visitors")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andReturn();
        long visitorId = objectMapper.readTree(visitorsRes.getResponse().getContentAsString())
                .path("data").get(0).path("id").asLong();

        // Warmup slot 1 as admin
        TicketSlot slotBefore = ticketSlotMapper.selectById(1L);
        int initialStock = slotBefore.getAvailableStock();
        mockMvc.perform(post("/api/v1/admin/slots/1/warmup")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.warmedStock").value(initialStock));

        // 1. User submits seckill request -> Lua deducts stock + Outbox persisted + returns QUEUING
        String seckillBody = """
                {
                  "slotId": 1,
                  "visitorId": %d
                }
                """.formatted(visitorId);

        MvcResult seckillRes = mockMvc.perform(post("/api/v1/orders/seckill")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(seckillBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("QUEUING"))
                .andReturn();

        long orderNo = objectMapper.readTree(seckillRes.getResponse().getContentAsString())
                .path("data").path("orderNo").asLong();
        assertThat(stockGate.getRemainingStock(1L)).isEqualTo(initialStock - 1);

        // Verify Outbox record exists
        LocalMessage outboxMsg = localMessageMapper.selectById("OC-" + orderNo);
        assertThat(outboxMsg).isNotNull();
        assertThat(outboxMsg.getBizType()).isEqualTo("ORDER_CREATE");

        // 2. Duplicate seckill with same visitor ID card must be blocked by Lua (-3)
        mockMvc.perform(post("/api/v1/orders/seckill")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(seckillBody))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(40922));

        // 3. Consume OrderCreateEvent asynchronously -> creates DB order + deducts DB stock + schedules delay-close
        OrderCreateEvent createEvent = objectMapper.readValue(outboxMsg.getPayloadJson(), OrderCreateEvent.class);
        OrderCreateProcessor.CreateOutcome outcome1 = orderCreateConsumer.processEvent(createEvent);
        assertThat(outcome1).isEqualTo(OrderCreateProcessor.CreateOutcome.CREATED);

        TicketOrder createdOrder = ticketOrderMapper.selectByOrderNo(orderNo);
        assertThat(createdOrder).isNotNull();
        assertThat(createdOrder.getStatus()).isEqualTo(OrderStatus.UNPAID.getCode());
        assertThat(ticketSlotMapper.selectById(1L).getAvailableStock()).isEqualTo(initialStock - 1);
        assertThat(localMessageMapper.selectById("OD-" + orderNo)).isNotNull();

        // 4. Duplicate MQ delivery must be idempotent (DB stock stays initialStock - 1)
        OrderCreateProcessor.CreateOutcome outcome2 = orderCreateConsumer.processEvent(createEvent);
        assertThat(outcome2).isEqualTo(OrderCreateProcessor.CreateOutcome.ALREADY_EXISTS);
        assertThat(ticketSlotMapper.selectById(1L).getAvailableStock()).isEqualTo(initialStock - 1);

        // Verify order polling & my-orders API
        mockMvc.perform(get("/api/v1/orders/" + orderNo + "/result")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("UNPAID"));

        // 5. Simulate DLX timeout close -> CAS 0->2 + restores both DB and Redis stock
        OrderCloseEvent closeEvent = OrderCloseEvent.builder()
                .orderNo(orderNo)
                .slotId(1L)
                .idCardHash(createdOrder.getIdCardHash())
                .build();
        assertThat(orderCloseProcessor.closeIfUnpaid(closeEvent)).isTrue();
        assertThat(ticketOrderMapper.selectByOrderNo(orderNo).getStatus()).isEqualTo(OrderStatus.CLOSED_TIMEOUT.getCode());
        assertThat(ticketSlotMapper.selectById(1L).getAvailableStock()).isEqualTo(initialStock);
        assertThat(stockGate.getRemainingStock(1L)).isEqualTo(initialStock);

        // 6. Duplicate timeout close must be a strict no-op (stock stays initialStock, never +2)
        assertThat(orderCloseProcessor.closeIfUnpaid(closeEvent)).isFalse();
        assertThat(ticketSlotMapper.selectById(1L).getAvailableStock()).isEqualTo(initialStock);
        assertThat(stockGate.getRemainingStock(1L)).isEqualTo(initialStock);

        // 7. After timeout close, same visitor can rebook the same slot!
        MvcResult rebookRes = mockMvc.perform(post("/api/v1/orders/seckill")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(seckillBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("QUEUING"))
                .andReturn();
        long rebookOrderNo = objectMapper.readTree(rebookRes.getResponse().getContentAsString())
                .path("data").path("orderNo").asLong();

        // Create second order, mark it PAID via CAS, and verify late DLX close NEVER corrupts PAID order or stock
        LocalMessage rebookOutbox = localMessageMapper.selectById("OC-" + rebookOrderNo);
        OrderCreateEvent rebookEvent = objectMapper.readValue(rebookOutbox.getPayloadJson(), OrderCreateEvent.class);
        assertThat(orderCreateConsumer.processEvent(rebookEvent)).isEqualTo(OrderCreateProcessor.CreateOutcome.CREATED);

        int paidRows = ticketOrderMapper.casMarkPaid(rebookOrderNo, LocalDateTime.now());
        assertThat(paidRows).isEqualTo(1);

        OrderCloseEvent lateCloseEvent = OrderCloseEvent.builder()
                .orderNo(rebookOrderNo)
                .slotId(1L)
                .idCardHash(rebookEvent.getIdCardHash())
                .build();
        assertThat(orderCloseProcessor.closeIfUnpaid(lateCloseEvent)).isFalse();
        assertThat(ticketOrderMapper.selectByOrderNo(rebookOrderNo).getStatus()).isEqualTo(OrderStatus.PAID.getCode());
        assertThat(ticketSlotMapper.selectById(1L).getAvailableStock()).isEqualTo(initialStock - 1);
        assertThat(stockGate.getRemainingStock(1L)).isEqualTo(initialStock - 1);
    }

    private String loginAndGetToken(String username, String password) throws Exception {
        String body = """
                {
                  "username": "%s",
                  "password": "%s"
                }
                """.formatted(username, password);
        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
        return json.path("data").path("token").asText();
    }
}
