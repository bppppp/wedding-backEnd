package com.wedding.back.domain;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 域：一个「组会」对应一个域，域里住着一对新人。
 *
 * <p>创建组会即开域；域的状态决定它是否还能继续配置。租户只能进入被授权的域。
 */
public record Domain(long id,
                     String domainKey,
                     String name,
                     String groomName,
                     String brideName,
                     LocalDate weddingDate,
                     String venue,
                     String status,
                     String remark,
                     LocalDateTime createdAt,
                     LocalDateTime updatedAt) {

    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String STATUS_SUSPENDED = "SUSPENDED";

    public boolean isActive() {
        return STATUS_ACTIVE.equals(status);
    }
}
