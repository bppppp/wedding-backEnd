package com.wedding.back.account;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 账号对外视图：不暴露密码摘要；domainIds 为该账号的有效域。
 */
public record AccountView(long id,
                          String username,
                          String displayName,
                          String role,
                          String status,
                          LocalDateTime lastLoginAt,
                          LocalDateTime createdAt,
                          List<Long> domainIds) {

    public static AccountView of(Account account, List<Long> domainIds) {
        return new AccountView(account.id(), account.username(), account.displayName(), account.role(),
                account.status(), account.lastLoginAt(), account.createdAt(), domainIds);
    }
}
