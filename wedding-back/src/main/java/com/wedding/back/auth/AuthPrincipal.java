package com.wedding.back.auth;

import com.wedding.back.account.Account;

/**
 * 当前请求的登录主体：账号 + 本次请求选中的域（可能为空）。
 */
public record AuthPrincipal(Account account, Long activeDomainId) {
}
