package com.pulseticket.service;

import com.pulseticket.common.BizException;
import com.pulseticket.common.ErrorCode;
import com.pulseticket.common.IdCardCryptoUtil;
import com.pulseticket.common.security.AuthUser;
import com.pulseticket.common.security.JwtTokenProvider;
import com.pulseticket.domain.dto.CreateVisitorRequest;
import com.pulseticket.domain.dto.LoginRequest;
import com.pulseticket.domain.dto.RegisterRequest;
import com.pulseticket.domain.entity.User;
import com.pulseticket.domain.enums.UserRole;
import com.pulseticket.domain.vo.AuthTokenVO;
import com.pulseticket.domain.vo.UserProfileVO;
import com.pulseticket.mapper.UserMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserMapper userMapper;
    private final VisitorService visitorService;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final IdCardCryptoUtil idCardCryptoUtil;

    @Transactional(rollbackFor = Exception.class)
    public AuthTokenVO register(RegisterRequest req) {
        String username = req.getUsername().trim();
        if (userMapper.selectByUsername(username) != null) {
            throw new BizException(ErrorCode.USERNAME_EXISTS);
        }

        User user = User.builder()
                .username(username)
                .phone(req.getPhone() == null ? "" : req.getPhone().trim())
                .passwordHash(passwordEncoder.encode(req.getPassword()))
                .nickname(StringUtils.hasText(req.getNickname()) ? req.getNickname().trim() : username)
                .role(UserRole.USER.name())
                .status(1)
                .build();
        userMapper.insert(user);

        // If user provided real-name identity during registration, create default visitor automatically
        if (StringUtils.hasText(req.getRealName()) && StringUtils.hasText(req.getIdCard())) {
            CreateVisitorRequest visitorReq = new CreateVisitorRequest();
            visitorReq.setRealName(req.getRealName().trim());
            visitorReq.setIdCard(req.getIdCard().trim());
            visitorReq.setPhone(req.getPhone());
            visitorReq.setIsDefault(true);
            visitorService.createVisitor(user.getId(), visitorReq);
        }

        return issueToken(user);
    }

    public AuthTokenVO login(LoginRequest req) {
        User user = userMapper.selectByUsername(req.getUsername().trim());
        if (user == null || !passwordEncoder.matches(req.getPassword(), user.getPasswordHash())) {
            throw new BizException(ErrorCode.INVALID_CREDENTIALS);
        }
        if (!Integer.valueOf(1).equals(user.getStatus())) {
            throw new BizException(ErrorCode.ACCOUNT_DISABLED);
        }
        return issueToken(user);
    }

    public UserProfileVO getProfile(Long userId) {
        User user = userMapper.selectById(userId);
        if (user == null) {
            throw new BizException(ErrorCode.UNAUTHORIZED);
        }
        return toProfile(user);
    }

    private AuthTokenVO issueToken(User user) {
        AuthUser authUser = new AuthUser(user.getId(), user.getUsername(), UserRole.fromString(user.getRole()));
        String token = jwtTokenProvider.generateToken(authUser);
        return AuthTokenVO.builder()
                .token(token)
                .expiresIn(jwtTokenProvider.getExpirationSeconds())
                .user(toProfile(user))
                .build();
    }

    private UserProfileVO toProfile(User user) {
        return UserProfileVO.builder()
                .id(user.getId())
                .username(user.getUsername())
                .nickname(user.getNickname())
                .phoneMasked(idCardCryptoUtil.maskPhone(user.getPhone()))
                .role(user.getRole())
                .build();
    }
}
