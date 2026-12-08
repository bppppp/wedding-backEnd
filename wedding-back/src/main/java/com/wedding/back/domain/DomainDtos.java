package com.wedding.back.domain;

import java.time.LocalDate;

/**
 * 域管理接口的请求体。创建组会时可以顺带开通这对新人的租户账号。
 */
public final class DomainDtos {

    public record Create(String name,
                         String domainKey,
                         String groomName,
                         String brideName,
                         LocalDate weddingDate,
                         String venue,
                         String remark,
                         Boolean openTenantAccount,
                         String tenantUsername,
                         String tenantPassword,
                         String tenantDisplayName) {
    }

    public record Update(String name,
                         String groomName,
                         String brideName,
                         LocalDate weddingDate,
                         String venue,
                         String remark,
                         String status) {
    }

    private DomainDtos() {
    }
}
