package com.wedding.back.auth;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 密码摘要：同一密码加盐后结果不同，但都能校验通过。
 */
class PasswordHasherTest {

    @Test
    void hashThenMatch() {
        String hash = PasswordHasher.hash("admin123");

        assertThat(hash).startsWith("pbkdf2$");
        assertThat(PasswordHasher.matches("admin123", hash)).isTrue();
        assertThat(PasswordHasher.matches("admin124", hash)).isFalse();
    }

    @Test
    void samePasswordProducesDifferentHash() {
        String first = PasswordHasher.hash("admin123");
        String second = PasswordHasher.hash("admin123");

        assertThat(first).isNotEqualTo(second);
    }

    @Test
    void malformedHashIsRejected() {
        assertThat(PasswordHasher.matches("admin123", "not-a-hash")).isFalse();
        assertThat(PasswordHasher.matches("admin123", null)).isFalse();
        assertThat(PasswordHasher.matches(null, PasswordHasher.hash("admin123"))).isFalse();
    }
}
