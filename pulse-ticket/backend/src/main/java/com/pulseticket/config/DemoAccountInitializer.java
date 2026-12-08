package com.pulseticket.config;

import com.pulseticket.common.IdCardCryptoUtil;
import com.pulseticket.domain.entity.SpotComment;
import com.pulseticket.domain.entity.User;
import com.pulseticket.domain.entity.Visitor;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.infrastructure.cache.SpotLikeStore;
import com.pulseticket.mapper.ScenicSpotMapper;
import com.pulseticket.mapper.SpotCommentMapper;
import com.pulseticket.mapper.SpotLikeMapper;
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
    private final ScenicSpotMapper scenicSpotMapper;
    private final SpotCommentMapper spotCommentMapper;
    private final SpotLikeMapper spotLikeMapper;
    private final SpotLikeStore spotLikeStore;
    private final PasswordEncoder passwordEncoder;
    private final IdCardCryptoUtil idCardCryptoUtil;

    @EventListener(ApplicationReadyEvent.class)
    public void seedDemoAccounts() {
        try {
            User admin = ensureUser("admin", "系统管理员", "13800000001", UserRole.ADMIN);
            User gate = ensureUser("gate01", "故宫午门检票员", "13800000002", UserRole.GATE_STAFF);
            User demoUser = ensureUser("demo", "体验游客", "13800000003", UserRole.USER);

            if (demoUser != null && visitorMapper.selectByUserId(demoUser.getId()).isEmpty()) {
                insertVisitor(demoUser.getId(), "林清欢", "110101199805121234", "13800000003", 1);
                insertVisitor(demoUser.getId(), "陈景明", "320102199610084512", "13900000004", 0);
                log.info("Seeded default demo visitors for account 'demo'");
            }

            if (demoUser != null && admin != null && gate != null && spotCommentMapper.countAllActive() == 0) {
                seedInitialSpotInteractions(demoUser, gate, admin);
            }
        } catch (Exception ex) {
            log.warn("Demo account initialization skipped: {}", ex.getMessage());
        }
    }

    private void seedInitialSpotInteractions(User demo, User gate, User admin) {
        if (scenicSpotMapper.selectById(1L) != null) {
            SpotComment c1 = insertSeedComment(1L, demo.getId(), 0L, null, "", 5,
                    "从午门一路漫步到太和殿、保和殿非常震撼！全景鸟瞰和黄昏光影模式很有沉浸感，买完数字通票随时就能进 3D 逛。", 1, 12);
            insertSeedComment(1L, admin.getId(), c1.getId(), demo.getId(), demo.getNickname(), 0,
                    "感谢好评！温馨提示：本场馆 3D 虚拟实景全天候开放，本人账号购票后不限时段随时畅游，推荐体验全景鸟瞰与地标瞬移导览。", 0, 4);
            insertSeedComment(1L, admin.getId(), 0L, null, "", 5,
                    "红墙黄瓦在晴天太出片了，角楼日落和太和殿广场一定要走一圈。", 0, 6);
            spotLikeMapper.insertIgnore(1L, gate.getId());
            spotLikeMapper.insertIgnore(1L, admin.getId());
            spotLikeStore.evict(1L);
        }
        if (scenicSpotMapper.selectById(2L) != null) {
            insertSeedComment(2L, demo.getId(), 0L, null, "", 5,
                    "古代中国基本陈列震撼到失语，后母戊鼎、四羊方尊和孝端皇后凤冠都在地下一层，免费预约性价比天花板！", 1, 9);
            spotLikeMapper.insertIgnore(2L, demo.getId());
            spotLikeStore.evict(2L);
        }
        if (scenicSpotMapper.selectById(3L) != null) {
            insertSeedComment(3L, demo.getId(), 0L, null, "", 5,
                    "民国馆的沉浸式街景和历史馆的竹林七贤砖画太值得看，一院六馆逛一整天都不腻。", 0, 7);
            spotLikeMapper.insertIgnore(3L, gate.getId());
            spotLikeStore.evict(3L);
        }
        if (scenicSpotMapper.selectById(4L) != null) {
            insertSeedComment(4L, demo.getId(), 0L, null, "", 5,
                    "3D 展厅烘焙光影绝美！青铜神树、纵目面具和黄金面具近距离观览太震撼了，点击金色浮标还能查看详细文物讲解。", 0, 15);
            spotLikeMapper.insertIgnore(4L, demo.getId());
            spotLikeMapper.insertIgnore(4L, admin.getId());
            spotLikeStore.evict(4L);
        }
        log.info("Seeded initial scenic spot comments and likes");
    }

    private SpotComment insertSeedComment(Long spotId, Long userId, Long parentId,
                                          Long replyToUserId, String replyToNickname,
                                          int rating, String content, int verifiedVisitor, int likeCount) {
        SpotComment comment = SpotComment.builder()
                .spotId(spotId)
                .userId(userId)
                .parentId(parentId)
                .replyToUserId(replyToUserId)
                .replyToNickname(replyToNickname)
                .rating(rating)
                .content(content)
                .verifiedVisitor(verifiedVisitor)
                .likeCount(likeCount)
                .status(1)
                .build();
        spotCommentMapper.insert(comment);
        return comment;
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
