package com.pulseticket;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pulseticket.common.SnowflakeIdGenerator;
import com.pulseticket.domain.entity.TicketOrder;
import com.pulseticket.domain.enums.OrderStatus;
import com.pulseticket.infrastructure.cache.InMemoryRateLimiter;
import com.pulseticket.infrastructure.cache.InMemorySpotLikeStore;
import com.pulseticket.mapper.TicketOrderMapper;
import com.pulseticket.service.SpotInteractionService;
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
import java.time.LocalDateTime;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "spring.datasource.url=jdbc:h2:mem:pulseticket_social_test;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1")
class SpotLikeCommentIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private InMemoryRateLimiter rateLimiter;

    @Autowired
    private InMemorySpotLikeStore spotLikeStore;

    @Autowired
    private SpotInteractionService spotInteractionService;

    @Autowired
    private TicketOrderMapper ticketOrderMapper;

    @Autowired
    private SnowflakeIdGenerator snowflakeIdGenerator;

    @BeforeEach
    void resetRateLimiter() {
        rateLimiter.clear();
    }

    @Test
    void shouldSupportSpotLikeToggleCommentsRepliesHotSortVerifiedBadgeAndDeleteRbac() throws Exception {
        String demoToken = loginAndGetToken("demo", "Pulse@2026");
        String adminToken = loginAndGetToken("admin", "Pulse@2026");
        String otherToken = registerAndGetToken("reviewer_other", "Pass1234", "路人甲");

        // 1. Anonymous user cannot like or comment, but can browse comments
        mockMvc.perform(post("/api/v1/spots/1/like"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/v1/spots/1/comments"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").isNumber());

        // 2. Spot like toggle & persistence on spot detail
        MvcResult detailBefore = mockMvc.perform(get("/api/v1/spots/1")
                        .header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.likedByMe").value(false))
                .andReturn();
        long initialLikes = objectMapper.readTree(detailBefore.getResponse().getContentAsString())
                .path("data").path("likeCount").asLong();

        mockMvc.perform(post("/api/v1/spots/1/like")
                        .header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.liked").value(true))
                .andExpect(jsonPath("$.data.likeCount").value(initialLikes + 1));

        mockMvc.perform(get("/api/v1/spots/1")
                        .header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.likedByMe").value(true))
                .andExpect(jsonPath("$.data.likeCount").value(initialLikes + 1));

        // Toggle again -> unlikes back to initialLikes
        mockMvc.perform(post("/api/v1/spots/1/like")
                        .header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.liked").value(false))
                .andExpect(jsonPath("$.data.likeCount").value(initialLikes));

        // 3. Verified visitor badge check on spot 2:
        // First review by otherToken (no paid order on spot 2) -> verifiedVisitor = false
        MvcResult unverifiedRes = mockMvc.perform(post("/api/v1/spots/2/comments")
                        .header("Authorization", "Bearer " + otherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"rating": 4, "content": "准备下周预约去看看国博古代中国展！"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.verifiedVisitor").value(false))
                .andExpect(jsonPath("$.data.rating").value(4))
                .andReturn();
        long commentId1 = objectMapper.readTree(unverifiedRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();
        long otherUserId = objectMapper.readTree(unverifiedRes.getResponse().getContentAsString())
                .path("data").path("userId").asLong();

        // Insert a PAID order for otherUserId on spot 2 -> next review automatically gets verifiedVisitor = true
        ticketOrderMapper.insert(TicketOrder.builder()
                .orderNo(snowflakeIdGenerator.nextId())
                .userId(otherUserId)
                .spotId(2L)
                .slotId(1L)
                .visitorId(1L)
                .visitorName("路人甲")
                .idCardHash("a".repeat(64))
                .payAmount(BigDecimal.ZERO)
                .status(OrderStatus.PAID.getCode())
                .expireAt(LocalDateTime.now().plusMinutes(15))
                .createdAt(LocalDateTime.now())
                .paidAt(LocalDateTime.now())
                .build());

        MvcResult verifiedRes = mockMvc.perform(post("/api/v1/spots/2/comments")
                        .header("Authorization", "Bearer " + otherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"rating": 5, "content": "刚买票参观完出来，镇馆之宝太震撼了！"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.verifiedVisitor").value(true))
                .andReturn();
        long commentId2 = objectMapper.readTree(verifiedRes.getResponse().getContentAsString())
                .path("data").path("id").asLong();

        // 4. Reply to commentId1 by demo user
        mockMvc.perform(post("/api/v1/spots/2/comments")
                        .header("Authorization", "Bearer " + demoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"parentId": %d, "content": "记得带好身份证和充电宝哦"}
                                """.formatted(commentId1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.parentId").value(commentId1))
                .andExpect(jsonPath("$.data.replyToNickname").value("路人甲"));

        // 5. Like commentId1 by demo & admin -> hot sort puts commentId1 ahead of newer 0-like commentId2
        mockMvc.perform(post("/api/v1/spots/2/comments/" + commentId1 + "/like")
                        .header("Authorization", "Bearer " + demoToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.liked").value(true))
                .andExpect(jsonPath("$.data.likeCount").value(1));

        mockMvc.perform(post("/api/v1/spots/2/comments/" + commentId1 + "/like")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.liked").value(true))
                .andExpect(jsonPath("$.data.likeCount").value(2));

        MvcResult hotRes = mockMvc.perform(get("/api/v1/spots/2/comments")
                        .param("sort", "hot")
                        .header("Authorization", "Bearer " + demoToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode hotRecords = objectMapper.readTree(hotRes.getResponse().getContentAsString())
                .path("data").path("records");
        int idx1 = findIndexById(hotRecords, commentId1);
        int idx2 = findIndexById(hotRecords, commentId2);
        assertThat(idx1).isGreaterThanOrEqualTo(0);
        assertThat(idx2).isGreaterThan(idx1);
        assertThat(hotRecords.get(idx1).path("replies").size()).isEqualTo(1);
        assertThat(hotRecords.get(idx1).path("likedByMe").asBoolean()).isTrue();

        // 6. Delete RBAC: demo cannot delete otherToken's comment -> 403; admin can delete -> 200
        mockMvc.perform(delete("/api/v1/spots/2/comments/" + commentId2)
                        .header("Authorization", "Bearer " + demoToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(40340));

        mockMvc.perform(delete("/api/v1/spots/2/comments/" + commentId2)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        // Deleted comment no longer appears in listing
        MvcResult afterDel = mockMvc.perform(get("/api/v1/spots/2/comments"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode afterRecords = objectMapper.readTree(afterDel.getResponse().getContentAsString())
                .path("data").path("records");
        assertThat(findIndexById(afterRecords, commentId2)).isEqualTo(-1);
    }

    @Test
    void shouldHandle20ConcurrentDistinctUserLikesAccurately() throws Exception {
        spotLikeStore.clear();
        long before = spotInteractionService.getSpotStats(1L, null).likeCount();

        int threads = 20;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(threads);

        for (int i = 0; i < threads; i++) {
            final long fakeUserId = 90000L + i;
            pool.submit(() -> {
                try {
                    start.await();
                    spotInteractionService.toggleSpotLike(1L, fakeUserId);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                } finally {
                    done.countDown();
                }
            });
        }

        start.countDown();
        assertThat(done.await(10, TimeUnit.SECONDS)).isTrue();
        pool.shutdownNow();

        long after = spotInteractionService.getSpotStats(1L, null).likeCount();
        assertThat(after).isEqualTo(before + threads);
    }

    private int findIndexById(JsonNode records, long id) {
        for (int i = 0; i < records.size(); i++) {
            if (records.get(i).path("id").asLong() == id) {
                return i;
            }
        }
        return -1;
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
