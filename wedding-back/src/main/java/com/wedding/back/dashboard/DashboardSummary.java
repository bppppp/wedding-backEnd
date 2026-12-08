package com.wedding.back.dashboard;

import com.wedding.back.domain.DomainView;

import java.util.List;

/**
 * 概览：房东看全局，租户只看自己有权访问的域（accountTotal/tenantTotal 为 null）。
 */
public record DashboardSummary(long domainTotal,
                               long activeDomainTotal,
                               Long accountTotal,
                               Long tenantTotal,
                               List<DomainView> recentDomains,
                               DomainView currentDomain) {
}
