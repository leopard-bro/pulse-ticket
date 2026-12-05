package com.pulseticket;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"test", "bench"})
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:pulseticket_bench_test;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1")
class BenchExperimentIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void shouldRunSyncBaselineAndDeepPaginationComparisonsUnderBenchProfile() throws Exception {
        String adminToken = loginAndGetToken("admin", "Pulse@2026");
        String userToken = loginAndGetToken("demo", "Pulse@2026");

        // 1. Add a dedicated visitor for sync baseline test
        MvcResult visRes = mockMvc.perform(post("/api/v1/visitors")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "realName": "压测基线游客",
                                  "idCard": "510101199202028888",
                                  "phone": "13700008888"
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn();
        long visitorId = objectMapper.readTree(visRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        // Sync baseline booking succeeds once and blocks duplicate booking
        String body = """
                {"slotId": 1, "visitorId": %d}
                """.formatted(visitorId);
        mockMvc.perform(post("/api/bench/orders/seckill-sync")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("UNPAID"));

        mockMvc.perform(post("/api/bench/orders/seckill-sync")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(40922));

        // 2. Seed 300 historical rows cleanly via JDBC batchUpdate
        mockMvc.perform(post("/api/bench/orders/seed")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("spotId", "1")
                        .param("slotId", "1")
                        .param("count", "300")
                        .param("batchSize", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.insertedRows").value(300));

        // 3. Compare Legacy OFFSET vs Deferred Join vs Cursor Seek -> must return identical page IDs
        MvcResult legacyRes = mockMvc.perform(get("/api/bench/orders/scan-legacy")
                        .param("slotId", "1")
                        .param("offset", "200")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.count").value(20))
                .andReturn();

        MvcResult deferredRes = mockMvc.perform(get("/api/bench/orders/scan-deferred")
                        .param("slotId", "1")
                        .param("offset", "200")
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.count").value(20))
                .andReturn();

        JsonNode legacyData = objectMapper.readTree(legacyRes.getResponse().getContentAsString()).path("data");
        JsonNode deferredData = objectMapper.readTree(deferredRes.getResponse().getContentAsString()).path("data");
        long firstId = legacyData.path("firstId").asLong();
        long lastReturnedId = legacyData.path("lastReturnedId").asLong();

        assertThat(deferredData.path("firstId").asLong()).isEqualTo(firstId);
        assertThat(deferredData.path("lastReturnedId").asLong()).isEqualTo(lastReturnedId);

        // Cursor seek starting right before firstId returns exact same slice
        MvcResult cursorRes = mockMvc.perform(get("/api/bench/orders/scan-cursor")
                        .param("slotId", "1")
                        .param("lastId", String.valueOf(firstId - 1))
                        .param("limit", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.count").value(20))
                .andReturn();

        JsonNode cursorData = objectMapper.readTree(cursorRes.getResponse().getContentAsString()).path("data");
        assertThat(cursorData.path("firstId").asLong()).isEqualTo(firstId);
        assertThat(cursorData.path("lastReturnedId").asLong()).isEqualTo(lastReturnedId);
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
