package com.pulseticket;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pulseticket.domain.entity.ETicket;
import com.pulseticket.domain.entity.ScenicSpot;
import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.enums.TicketStatus;
import com.pulseticket.infrastructure.cache.MultiLevelSpotCacheService;
import com.pulseticket.mapper.ETicketMapper;
import com.pulseticket.mapper.ScenicSpotMapper;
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
import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:pulseticket_vr_test;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1")
class VirtualTourAccessIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TicketOrderMapper ticketOrderMapper;

    @Autowired
    private ETicketMapper eTicketMapper;

    @Autowired
    private ScenicSpotMapper scenicSpotMapper;

    @Autowired
    private MultiLevelSpotCacheService spotCacheService;

    @Test
    void shouldEnforceTicketGatedAccessAndPreserveTicketLifecycle() throws Exception {
        // 1. Unauthenticated request -> 401
        mockMvc.perform(get("/api/v1/spots/1/virtual-tour/access"))
                .andExpect(status().isUnauthorized());

        // Register a fresh normal user
        String registerBody = """
                {
                  "username": "vr_tourist_01",
                  "password": "Password123",
                  "nickname": "紫禁城游客"
                }
                """;
        MvcResult regRes = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerBody))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode authData = objectMapper.readTree(regRes.getResponse().getContentAsString()).path("data");
        String userToken = authData.path("token").asText();
        long userId = authData.path("user").path("id").asLong();

        // 2. Spot detail shows virtualTourEnabled=true & hasValidTicket=false before buying
        mockMvc.perform(get("/api/v1/spots/1")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.virtualTourEnabled").value(true))
                .andExpect(jsonPath("$.data.hasValidTicket").value(false));

        // 3. Authenticated user without a ticket -> 403 (40350)
        mockMvc.perform(get("/api/v1/spots/1/virtual-tour/access")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(40350));

        // 4. Spot without 3D scene yet (NANJING_MUSEUM) -> 404 (40450)
        ScenicSpot njm = ScenicSpot.builder()
                .code("NANJING_MUSEUM")
                .name("南京博物院")
                .city("南京")
                .address("江苏省南京市玄武区中山东路321号")
                .coverUrl("")
                .summary("中国三大博物馆之一")
                .openHours("09:00-17:00")
                .closedDays("1")
                .basePrice(BigDecimal.ZERO)
                .refundDeadlineHours(1)
                .status(1)
                .build();
        scenicSpotMapper.insert(njm);
        spotCacheService.registerSpotId(njm.getId());

        mockMvc.perform(get("/api/v1/spots/" + njm.getId() + "/virtual-tour/access")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value(40450));

        // 4b. National Museum of China (spot 2 = NATIONAL_MUSEUM) is now enabled -> 403 for user without ticket
        mockMvc.perform(get("/api/v1/spots/2/virtual-tour/access")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(40350));

        // 5. Issue a valid UNUSED e-ticket for Palace Museum (spot 1)
        long orderNo = 88000001L;
        String ticketCode = "PTVR2026PALACE01";
        ticketOrderMapper.insert(TicketOrder.builder()
                .orderNo(orderNo)
                .userId(userId)
                .spotId(1L)
                .slotId(1L)
                .visitorId(1L)
                .visitorName("林清欢")
                .idCardHash("vr_test_hash_01")
                .payAmount(new BigDecimal("60.00"))
                .status(1)
                .expireAt(LocalDateTime.now().plusMinutes(15))
                .createdAt(LocalDateTime.now())
                .paidAt(LocalDateTime.now())
                .build());
        eTicketMapper.insert(ETicket.builder()
                .ticketCode(ticketCode)
                .orderNo(orderNo)
                .userId(userId)
                .spotId(1L)
                .slotId(1L)
                .visitorName("林清欢")
                .idCardMasked("1101**********1234")
                .playDate(LocalDate.now().plusDays(1))
                .timeSlot(1)
                .ticketStatus(TicketStatus.UNUSED.getCode())
                .build());

        // Spot detail now reflects hasValidTicket=true
        mockMvc.perform(get("/api/v1/spots/1")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.hasValidTicket").value(true));

        // 6. Access granted via TICKET_HOLDER and ticket status stays UNUSED (not auto checked-in)
        mockMvc.perform(get("/api/v1/spots/1/virtual-tour/access")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessMode").value("TICKET_HOLDER"))
                .andExpect(jsonPath("$.data.sceneCode").value("PALACE_MUSEUM"))
                .andExpect(jsonPath("$.data.ticketCode").value(ticketCode))
                .andExpect(jsonPath("$.data.visitorName").value("林清欢"))
                .andExpect(jsonPath("$.data.hotspots.length()").value(7));

        assertThat(eTicketMapper.selectByTicketCode(ticketCode).getTicketStatus())
                .isEqualTo(TicketStatus.UNUSED.getCode());

        // 7. After gate check-in (status=1), user can still enter 3D virtual tour
        eTicketMapper.casCheckIn(ticketCode, LocalDateTime.now(), "gate01");
        mockMvc.perform(get("/api/v1/spots/1/virtual-tour/access")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessMode").value("TICKET_HOLDER"));

        // 8. Voided/refunded ticket (another user) must be blocked with 403
        String voidUserBody = """
                {
                  "username": "vr_refunded_02",
                  "password": "Password123",
                  "nickname": "已退票游客"
                }
                """;
        MvcResult voidRegRes = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(voidUserBody))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode voidAuth = objectMapper.readTree(voidRegRes.getResponse().getContentAsString()).path("data");
        String voidUserToken = voidAuth.path("token").asText();
        long voidUserId = voidAuth.path("user").path("id").asLong();

        eTicketMapper.insert(ETicket.builder()
                .ticketCode("PTVR2026VOID0002")
                .orderNo(88000002L)
                .userId(voidUserId)
                .spotId(1L)
                .slotId(1L)
                .visitorName("陈景明")
                .idCardMasked("3201**********4512")
                .playDate(LocalDate.now().plusDays(1))
                .timeSlot(1)
                .ticketStatus(TicketStatus.VOIDED.getCode())
                .build());

        mockMvc.perform(get("/api/v1/spots/1/virtual-tour/access")
                        .header("Authorization", "Bearer " + voidUserToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(40350));

        // 9. ADMIN without ticket -> 200 ADMIN_PREVIEW
        String adminLogin = """
                {
                  "username": "admin",
                  "password": "Pulse@2026"
                }
                """;
        MvcResult adminRes = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(adminLogin))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = objectMapper.readTree(adminRes.getResponse().getContentAsString())
                .path("data").path("token").asText();

        mockMvc.perform(get("/api/v1/spots/1/virtual-tour/access")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessMode").value("ADMIN_PREVIEW"))
                .andExpect(jsonPath("$.data.sceneCode").value("PALACE_MUSEUM"));

        // 9b. ADMIN preview on National Museum of China (spot 2) -> 200 with 6 cultural hotspots
        mockMvc.perform(get("/api/v1/spots/2/virtual-tour/access")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessMode").value("ADMIN_PREVIEW"))
                .andExpect(jsonPath("$.data.sceneCode").value("NATIONAL_MUSEUM"))
                .andExpect(jsonPath("$.data.hotspots.length()").value(6));

        // 10. Sanxingdui Museum (SANXINGDUI_MUSEUM) is also enabled with 6 cultural hotspots
        ScenicSpot sxd = ScenicSpot.builder()
                .code("SANXINGDUI_MUSEUM")
                .name("三星堆博物馆")
                .city("成都")
                .address("四川省德阳市广汉市西安路133号")
                .coverUrl("")
                .summary("古蜀文明专题博物馆")
                .openHours("08:30-18:00")
                .closedDays("")
                .basePrice(new BigDecimal("72.00"))
                .refundDeadlineHours(2)
                .status(1)
                .build();
        scenicSpotMapper.insert(sxd);
        spotCacheService.registerSpotId(sxd.getId());

        mockMvc.perform(get("/api/v1/spots/" + sxd.getId() + "/virtual-tour/access")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(40350));

        mockMvc.perform(get("/api/v1/spots/" + sxd.getId() + "/virtual-tour/access")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessMode").value("ADMIN_PREVIEW"))
                .andExpect(jsonPath("$.data.sceneCode").value("SANXINGDUI_MUSEUM"))
                .andExpect(jsonPath("$.data.hotspots.length()").value(6));
    }
}
