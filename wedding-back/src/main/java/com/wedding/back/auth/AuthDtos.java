package com.wedding.back.auth;

import com.wedding.back.account.AccountView;
import com.wedding.back.domain.DomainView;

import java.util.List;

/**
 * 登录相关请求/响应。session 同时用于登录返回和 /api/auth/me。
 */
public final class AuthDtos {

    public record LoginRequest(String username, String password) {
    }

    public record ChangePasswordRequest(String oldPassword, String newPassword) {
    }

    public record SessionView(AccountView account, List<DomainView> domains, Long activeDomainId) {
    }

    public record LoginResult(String token, SessionView session) {
    }

    private AuthDtos() {
    }
}
