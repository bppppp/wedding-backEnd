package com.wedding.back.account;

import java.util.List;

/**
 * 账号管理接口的请求体。role：LANDLORD 房东（超级账号）/ TENANT 租户（新人）。
 */
public final class AccountDtos {

    public record Create(String username,
                         String password,
                         String displayName,
                         String role,
                         String status,
                         List<Long> domainIds) {
    }

    public record Update(String displayName,
                         String role,
                         String status,
                         List<Long> domainIds) {
    }

    public record ResetPassword(String password) {
    }

    public record StatusUpdate(String status) {
    }

    private AccountDtos() {
    }
}
