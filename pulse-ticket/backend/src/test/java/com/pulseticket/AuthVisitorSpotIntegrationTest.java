package com.pulseticket;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthVisitorSpotIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void shouldCompleteRegisterLoginVisitorAndSpotReadFlow() throws Exception {
        // 1. Register new user with bundled real-name visitor
        String registerPayload = """
                {
                  "username": "traveler01",
                  "password": "Password123",
                  "nickname": "阿脉",
                  "phone": "13812345678",
                  "realName": "张三",
                  "idCard": "110101199501011234"
                }
                """;
        MvcResult regResult = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerPayload))
                .andExpect(status().isOk())
                .andExpect(header().exists("X-Trace-Id"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.token").isNotEmpty())
                .andExpect(jsonPath("$.data.user.role").value("USER"))
                .andReturn();

        JsonNode regJson = objectMapper.readTree(regResult.getResponse().getContentAsString());
        String token = regJson.path("data").path("token").asText();

        // 2. Verify /auth/me fails without token and succeeds with Bearer token
        mockMvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/auth/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.username").value("traveler01"))
                .andExpect(jsonPath("$.data.phoneMasked").value("138****5678"));

        // 3. Verify bundled default visitor was created and masked properly
        MvcResult listVisitorsRes = mockMvc.perform(get("/api/v1/visitors")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].realName").value("张三"))
                .andExpect(jsonPath("$.data[0].idCardMasked").value("1101**********1234"))
                .andExpect(jsonPath("$.data[0].default").value(true))
                .andReturn();

        // 3b. Edit visitor realName & phone while keeping masked ID card unchanged
        long visitorId = objectMapper.readTree(listVisitorsRes.getResponse().getContentAsString())
                .path("data").get(0).path("id").asLong();
        String updateVisitorPayload = """
                {
                  "realName": "张三丰",
                  "phone": "13911112222"
                }
                """;
        mockMvc.perform(put("/api/v1/visitors/" + visitorId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateVisitorPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.realName").value("张三丰"))
                .andExpect(jsonPath("$.data.idCardMasked").value("1101**********1234"))
                .andExpect(jsonPath("$.data.phoneMasked").value("139****2222"));

        // 3c. Invalid ID card validation message should not expose raw field prefix
        String badVisitorPayload = """
                {
                  "realName": "李四",
                  "idCard": "12345"
                }
                """;
        mockMvc.perform(post("/api/v1/visitors")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(badVisitorPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("身份证号需为 18 位有效格式"));

        // 4. Duplicate ID card for same user should return 409 Conflict
        String dupVisitorPayload = """
                {
                  "realName": "张三重复",
                  "idCard": "110101199501011234"
                }
                """;
        mockMvc.perform(post("/api/v1/visitors")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(dupVisitorPayload))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(40902));

        // 5. Query active spots, spot detail via multi-level cache, nonexistent spot rejected
        mockMvc.perform(get("/api/v1/spots").param("city", "北京"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2));

        mockMvc.perform(get("/api/v1/spots/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("故宫博物院"));

        mockMvc.perform(get("/api/v1/spots/99999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value(40410));

        // 6. Query ticket slots for spot 1
        MvcResult slotsRes = mockMvc.perform(get("/api/v1/spots/1/slots"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(2))
                .andExpect(jsonPath("$.data[0].bookable").value(true))
                .andReturn();

        assertThat(listVisitorsRes.getResponse().getHeader("X-Trace-Id")).isNotBlank();
        assertThat(slotsRes.getResponse().getStatus()).isEqualTo(200);
    }

    @Test
    void shouldSeedDemoAdminAndUserAccounts() throws Exception {
        String loginAdmin = """
                {
                  "username": "admin",
                  "password": "Pulse@2026"
                }
                """;
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.user.role").value("ADMIN"));
    }
}
