package com.wedding.back.auth;

import com.wedding.back.common.ApiException;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * 登录凭证：签名、防篡改、无效输入。
 */
class TokenServiceTest {

    private final TokenService tokenService = new TokenService("test-token-secret-0123456789", 12);

    @Test
    void issueThenVerify() {
        String token = tokenService.issue(42L);

        assertThat(tokenService.verify(token)).isEqualTo(42L);
    }

    @Test
    void tamperedTokenIsRejected() {
        String token = tokenService.issue(42L);
        String tampered = token.substring(0, token.length() - 2) + "xx";

        assertThatThrownBy(() -> tokenService.verify(tampered))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("登录凭证不合法");
    }

    @Test
    void garbageIsRejected() {
        assertThatThrownBy(() -> tokenService.verify("garbage"))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> tokenService.verify(""))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("请先登录");
    }

    @Test
    void secretMustBeLongEnough() {
        assertThatThrownBy(() -> new TokenService("short", 12))
                .isInstanceOf(IllegalStateException.class);
    }
}
