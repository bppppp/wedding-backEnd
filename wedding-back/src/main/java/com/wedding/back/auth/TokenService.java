package com.wedding.back.auth;

import com.wedding.back.common.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;

/**
 * 无状态登录凭证：{@code base64url(v1|accountId|expSeconds|nonce) + "." + base64url(HMAC-SHA256)}。
 *
 * <p>服务端只需校验签名与过期时间，不落库；账号被停用或删除时由拦截器每次查库拦住。
 */
@Component
public class TokenService {

    private static final String HMAC_ALGORITHM = "HmacSHA256";
    private static final String VERSION = "v1";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DECODER = Base64.getUrlDecoder();

    private final byte[] secret;
    private final long ttlSeconds;

    public TokenService(@Value("${app.security.token-secret}") String tokenSecret,
                        @Value("${app.security.token-ttl-hours:12}") long tokenTtlHours) {
        if (tokenSecret == null || tokenSecret.length() < 16) {
            throw new IllegalStateException("app.security.token-secret 至少需要 16 个字符");
        }
        this.secret = tokenSecret.getBytes(StandardCharsets.UTF_8);
        this.ttlSeconds = Math.max(1, tokenTtlHours) * 3600;
    }

    public String issue(long accountId) {
        long expiresAt = Instant.now().getEpochSecond() + ttlSeconds;
        String payload = VERSION + "|" + accountId + "|" + expiresAt + "|" + nonce();
        String encodedPayload = ENCODER.encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        return encodedPayload + "." + ENCODER.encodeToString(sign(encodedPayload));
    }

    public long verify(String token) {
        if (token == null || token.isBlank()) {
            throw ApiException.unauthorized("请先登录");
        }
        int separator = token.lastIndexOf('.');
        if (separator <= 0 || separator == token.length() - 1) {
            throw ApiException.unauthorized("登录凭证不合法");
        }
        String encodedPayload = token.substring(0, separator);
        String encodedSignature = token.substring(separator + 1);
        try {
            byte[] signature = DECODER.decode(encodedSignature);
            if (!MessageDigest.isEqual(sign(encodedPayload), signature)) {
                throw ApiException.unauthorized("登录凭证不合法");
            }
            String payload = new String(DECODER.decode(encodedPayload), StandardCharsets.UTF_8);
            String[] parts = payload.split("\\|");
            if (parts.length != 4 || !VERSION.equals(parts[0])) {
                throw ApiException.unauthorized("登录凭证不合法");
            }
            long expiresAt = Long.parseLong(parts[2]);
            if (Instant.now().getEpochSecond() > expiresAt) {
                throw ApiException.unauthorized("登录已过期，请重新登录");
            }
            return Long.parseLong(parts[1]);
        } catch (IllegalArgumentException ex) {
            throw ApiException.unauthorized("登录凭证不合法");
        }
    }

    private byte[] sign(String encodedPayload) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            mac.init(new SecretKeySpec(secret, HMAC_ALGORITHM));
            return mac.doFinal(encodedPayload.getBytes(StandardCharsets.UTF_8));
        } catch (Exception ex) {
            throw new IllegalStateException("签发登录凭证失败", ex);
        }
    }

    private static String nonce() {
        byte[] bytes = new byte[8];
        RANDOM.nextBytes(bytes);
        return ENCODER.encodeToString(bytes);
    }
}
