package com.wedding.back.account;

import java.time.LocalDateTime;

/**
 * 账号：房东（超级账号）或租户（一对新人）。
 *
 * <p>role = LANDLORD 时为超级账号，天然拥有所有域；role = TENANT 时只能访问 t_account_domain 中授权的域。
 */
public record Account(long id,
                      String username,
                      String passwordHash,
                      String displayName,
                      String role,
                      String status,
                      LocalDateTime lastLoginAt,
                      LocalDateTime createdAt) {

    public static final String ROLE_LANDLORD = "LANDLORD";
    public static final String ROLE_TENANT = "TENANT";

    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String STATUS_DISABLED = "DISABLED";

    public boolean isLandlord() {
        return ROLE_LANDLORD.equals(role);
    }

    public boolean isActive() {
        return STATUS_ACTIVE.equals(status);
    }
}
