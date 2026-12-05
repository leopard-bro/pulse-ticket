package com.pulseticket;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Verifies that benchmark & SQL-tuning endpoints are NOT exposed when the 'bench' profile is inactive.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BenchProfileIsolationTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void benchEndpointsShouldNotExistWithoutBenchProfile() throws Exception {
        mockMvc.perform(get("/api/bench/orders/scan-legacy"))
                .andExpect(status().isNotFound());
    }
}
