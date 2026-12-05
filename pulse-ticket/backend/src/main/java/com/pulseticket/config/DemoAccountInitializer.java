package com.pulseticket.config;

import com.pulseticket.common.IdCardCryptoUtil;
import com.pulseticket.domain.entity.User;
import com.pulseticket.domain.entity.Visitor;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.mapper.UserMapper;
import com.pulseticket.mapper.VisitorMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@ConditionalOnProperty(prefix = "pulseticket", name = "seed-demo-accounts", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
public class DemoAccountInitializer {

    private static final String DEFAULT_DEMO_PASSWORD = "Pulse@2026";

    private final UserMapper userMapper;
    private final VisitorMapper visitorMapper;
    private final PasswordEncoder passwordEncoder;
    private final IdCardCryptoUtil idCardCryptoUtil;

    @EventListener(ApplicationReadyEvent.class)
    public void seedDemoAccounts() {
        try {
            ensureUser("admin", "系统管理员", "13800000001", UserRole.ADMIN);
            ensureUser("gate01", "故宫午门检票员", "13800000002", UserRole.GATE_STAFF);
            User demoUser = ensureUser("demo", "体验游客", "13800000003", UserRole.USER);

            if (demoUser != null && visitorMapper.selectByUserId(demoUser.getId()).isEmpty()) {
                insertVisitor(demoUser.getId(), "林清欢", "110101199805121234", "13800000003", 1);
                insertVisitor(demoUser.getId(), "陈景明", "320102199610084512", "13900000004", 0);
                log.info("Seeded default demo visitors for account 'demo'");
            }
        } catch (Exception ex) {
            log.warn("Demo account initialization skipped: {}", ex.getMessage());
        }
    }

    private User ensureUser(String username, String nickname, String phone, UserRole role) {
        User existing = userMapper.selectByUsername(username);
        if (existing != null) {
            return existing;
        }
        User user = User.builder()
                .username(username)
                .nickname(nickname)
                .phone(phone)
                .passwordHash(passwordEncoder.encode(DEFAULT_DEMO_PASSWORD))
                .role(role.name())
                .status(1)
                .build();
        userMapper.insert(user);
        log.info("Seeded demo account '{}' with role {}", username, role);
        return user;
    }

    private void insertVisitor(Long userId, String realName, String rawIdCard, String phone, int isDefault) {
        Visitor visitor = Visitor.builder()
                .userId(userId)
                .realName(realName)
                .idCardMasked(idCardCryptoUtil.maskIdCard(rawIdCard))
                .idCardHash(idCardCryptoUtil.hashIdCard(rawIdCard))
                .phoneMasked(idCardCryptoUtil.maskPhone(phone))
                .isDefault(isDefault)
                .build();
        visitorMapper.insert(visitor);
    }
}
