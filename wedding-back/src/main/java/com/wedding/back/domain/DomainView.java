package com.wedding.back.domain;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * 域对外视图。accountCount 为可以进入该域的账号数。
 */
public record DomainView(long id,
                         String domainKey,
                         String name,
                         String groomName,
                         String brideName,
                         LocalDate weddingDate,
                         String venue,
                         String status,
                         String remark,
                         long accountCount,
                         LocalDateTime createdAt,
                         LocalDateTime updatedAt) {

    public static DomainView of(Domain domain, long accountCount) {
        return new DomainView(domain.id(), domain.domainKey(), domain.name(), domain.groomName(),
                domain.brideName(), domain.weddingDate(), domain.venue(), domain.status(), domain.remark(),
                accountCount, domain.createdAt(), domain.updatedAt());
    }

    /**
     * 轻量视图：只给「可切换的域」列表用，隐藏新人/婚期/场地等域内容。
     * 租户拿到多个授权域时，也只能看到名字，具体信息要在切到该域后再取。
     */
    public static DomainView summaryOf(Domain domain) {
        return new DomainView(domain.id(), domain.domainKey(), domain.name(), null, null, null, null,
                domain.status(), null, 0, domain.createdAt(), domain.updatedAt());
    }
}
