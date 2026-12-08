package com.wedding.back.auth;

import com.wedding.back.account.Account;
import com.wedding.back.common.ApiException;

/**
 * 当前请求上下文。由 AuthInterceptor 写入，请求结束时清理。
 */
public final class AuthContext {

    private static final ThreadLocal<AuthPrincipal> HOLDER = new ThreadLocal<>();

    private AuthContext() {
    }

    public static void set(AuthPrincipal principal) {
        HOLDER.set(principal);
    }

    public static AuthPrincipal requirePrincipal() {
        AuthPrincipal principal = HOLDER.get();
        if (principal == null) {
            throw ApiException.unauthorized("请先登录");
        }
        return principal;
    }

    public static Account requireAccount() {
        return requirePrincipal().account();
    }

    public static Long activeDomainId() {
        AuthPrincipal principal = HOLDER.get();
        return principal == null ? null : principal.activeDomainId();
    }

    public static void clear() {
        HOLDER.remove();
    }
}
