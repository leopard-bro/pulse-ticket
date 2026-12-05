package com.pulseticket.common.security;

import com.pulseticket.common.BizException;
import com.pulseticket.config.PulseTicketProperties;
import com.pulseticket.domain.enums.UserRole;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtTokenProviderTest {

    @Test
    void shouldGenerateAndParseTokenWithRole() {
        PulseTicketProperties props = new PulseTicketProperties();
        JwtTokenProvider provider = new JwtTokenProvider(props);

        AuthUser original = new AuthUser(42L, "admin", UserRole.ADMIN);
        String token = provider.generateToken(original);
        AuthUser parsed = provider.parseToken(token);

        assertThat(parsed.userId()).isEqualTo(42L);
        assertThat(parsed.username()).isEqualTo("admin");
        assertThat(parsed.role()).isEqualTo(UserRole.ADMIN);
    }

    @Test
    void shouldRejectTamperedToken() {
        PulseTicketProperties props = new PulseTicketProperties();
        JwtTokenProvider provider = new JwtTokenProvider(props);

        assertThatThrownBy(() -> provider.parseToken("invalid.jwt.token"))
                .isInstanceOf(BizException.class);
    }
}
