package com.pulseticket.common;

import com.pulseticket.config.PulseTicketProperties;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

/**
 * HMAC-SHA256 signer and constant-time verifier for mock payment gateway callbacks.
 */
@Component
public class PaymentSignatureUtil {

    private static final String HMAC_SHA256 = "HmacSHA256";
    private final byte[] secretBytes;

    public PaymentSignatureUtil(PulseTicketProperties properties) {
        this.secretBytes = properties.getSecurity().getPaymentCallbackSecret().getBytes(StandardCharsets.UTF_8);
    }

    public String sign(Long payNo, Long orderNo, String channel, String thirdPartyTradeNo, String status) {
        String canonical = payNo + "|" + orderNo + "|" + channel + "|" + thirdPartyTradeNo + "|" + status;
        try {
            Mac mac = Mac.getInstance(HMAC_SHA256);
            mac.init(new SecretKeySpec(secretBytes, HMAC_SHA256));
            byte[] raw = mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(raw);
        } catch (Exception ex) {
            throw new IllegalStateException("HMAC-SHA256 signing failed", ex);
        }
    }

    public boolean verify(Long payNo, Long orderNo, String channel, String thirdPartyTradeNo, String status, String signature) {
        if (signature == null || signature.isBlank()) {
            return false;
        }
        String expected = sign(payNo, orderNo, channel, thirdPartyTradeNo, status);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                signature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }
}
