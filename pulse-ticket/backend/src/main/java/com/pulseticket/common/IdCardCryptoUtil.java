package com.pulseticket.common;

import com.pulseticket.config.PulseTicketProperties;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

@Component
public class IdCardCryptoUtil {

    private final String salt;

    public IdCardCryptoUtil(PulseTicketProperties properties) {
        this.salt = properties.getSecurity().getIdCardSalt();
    }

    public String hashIdCard(String rawIdCard) {
        String normalized = rawIdCard.trim().toUpperCase();
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest((salt + ":" + normalized).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashed);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", e);
        }
    }

    /**
     * Deterministic 64-char SHA-256 buyer key bound directly to the authenticated user account
     * (enforces one active digital pass per account per scenic spot in Redis Lua & MySQL unique index).
     */
    public String hashAccountBuyer(Long userId) {
        return hashIdCard("USER:" + userId);
    }

    public String maskIdCard(String rawIdCard) {
        String normalized = rawIdCard.trim().toUpperCase();
        if (normalized.length() <= 8) {
            return "****";
        }
        return normalized.substring(0, 4) + "**********" + normalized.substring(normalized.length() - 4);
    }

    public String maskPhone(String rawPhone) {
        if (!StringUtils.hasText(rawPhone)) {
            return "";
        }
        String p = rawPhone.trim();
        if (p.length() < 7) {
            return p;
        }
        return p.substring(0, 3) + "****" + p.substring(p.length() - 4);
    }
}
