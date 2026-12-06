package com.pulseticket;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.mapper.TicketOrderMapper;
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
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:pulseticket_cursor_test;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1")
class OrderCursorPaginationIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TicketOrderMapper ticketOrderMapper;

    @Test
    void shouldPaginateUserOrdersWithoutDuplicatesOrMissingRowsUsingCursor() throws Exception {
        String registerBody = """
                {
                  "username": "cursor_user_01",
                  "password": "Password123",
                  "nickname": "游标分页测试用户"
                }
                """;
        MvcResult registerRes = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerBody))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode authData = objectMapper.readTree(registerRes.getResponse().getContentAsString()).path("data");
        String token = authData.path("token").asText();
        long userId = authData.path("user").path("id").asLong();

        LocalDateTime baseTime = LocalDateTime.now().minusMinutes(30);
        List<Long> expectedDescOrderNos = new ArrayList<>();
        for (int i = 1; i <= 5; i++) {
            long orderNo = 99000000L + i;
            long spotId = (i % 2 == 0) ? 2L : 1L;
            long slotId = (i % 2 == 0) ? 2L : 1L;
            int status = (i <= 2) ? 1 : 2;
            ticketOrderMapper.insert(TicketOrder.builder()
                    .orderNo(orderNo)
                    .userId(userId)
                    .spotId(spotId)
                    .slotId(slotId)
                    .visitorId(1L)
                    .visitorName("测试出行人" + i)
                    .idCardHash(String.format("cursor_hash_%02d", i))
                    .payAmount(new BigDecimal("60.00"))
                    .status(status)
                    .expireAt(baseTime.plusMinutes(i + 15L))
                    .createdAt(baseTime.plusMinutes(i))
                    .build());
            expectedDescOrderNos.add(0, orderNo);
        }

        // Page 1 (size=2, no cursor)
        MvcResult page1Res = mockMvc.perform(get("/api/v1/orders/my?size=2")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(5))
                .andExpect(jsonPath("$.data.hasMore").value(true))
                .andExpect(jsonPath("$.data.records.length()").value(2))
                .andReturn();
        JsonNode page1 = objectMapper.readTree(page1Res.getResponse().getContentAsString()).path("data");
        String cursor1 = page1.path("nextCursor").asText();
        assertThat(cursor1).isNotBlank();

        // Page 2 (cursor=cursor1, size=2)
        MvcResult page2Res = mockMvc.perform(get("/api/v1/orders/my?size=2&cursor=" + cursor1)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hasMore").value(true))
                .andExpect(jsonPath("$.data.records.length()").value(2))
                .andReturn();
        JsonNode page2 = objectMapper.readTree(page2Res.getResponse().getContentAsString()).path("data");
        String cursor2 = page2.path("nextCursor").asText();
        assertThat(cursor2).isNotBlank();

        // Page 3 (cursor=cursor2, size=2)
        MvcResult page3Res = mockMvc.perform(get("/api/v1/orders/my?size=2&cursor=" + cursor2)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hasMore").value(false))
                .andExpect(jsonPath("$.data.records.length()").value(1))
                .andReturn();
        JsonNode page3 = objectMapper.readTree(page3Res.getResponse().getContentAsString()).path("data");
        assertThat(page3.path("nextCursor").isNull()).isTrue();

        List<Long> actualOrderNos = new ArrayList<>();
        page1.path("records").forEach(n -> actualOrderNos.add(n.path("orderNo").asLong()));
        page2.path("records").forEach(n -> actualOrderNos.add(n.path("orderNo").asLong()));
        page3.path("records").forEach(n -> actualOrderNos.add(n.path("orderNo").asLong()));

        assertThat(actualOrderNos).containsExactlyElementsOf(expectedDescOrderNos);
        assertThat(page1.path("records").get(0).path("spotName").asText()).isNotBlank();
        assertThat(page1.path("records").get(0).path("playDate").asText()).isNotBlank();

        // Filtered by status=1 (orders 1 and 2)
        mockMvc.perform(get("/api/v1/orders/my?status=1&size=10")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(2))
                .andExpect(jsonPath("$.data.hasMore").value(false))
                .andExpect(jsonPath("$.data.records.length()").value(2))
                .andExpect(jsonPath("$.data.records[0].orderNo").value("99000002"))
                .andExpect(jsonPath("$.data.records[1].orderNo").value("99000001"));
    }
}
