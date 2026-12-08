package com.wedding.back.dashboard;

import com.wedding.back.account.Account;
import com.wedding.back.account.AccountRepository;
import com.wedding.back.domain.Domain;
import com.wedding.back.domain.DomainService;
import com.wedding.back.domain.DomainView;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * 概览数据：按当前账号可见范围统计，房东额外拿到账号数。
 */
@Service
public class DashboardService {

    private final DomainService domainService;
    private final AccountRepository accountRepository;

    public DashboardService(DomainService domainService, AccountRepository accountRepository) {
        this.domainService = domainService;
        this.accountRepository = accountRepository;
    }

    public DashboardSummary summary(Account account, Long activeDomainId) {
        List<DomainView> visible = domainService.list(account);
        // 当前域的内容单独取，保证租户的轻量域列表不影响概览展示
        DomainView current = activeDomainId == null
                ? null
                : domainService.get(account, activeDomainId, activeDomainId);

        // 只要选定了具体域，概览就收敛为该域视角，不暴露其他域/全局数据
        if (activeDomainId != null && current != null) {
            long active = Domain.STATUS_ACTIVE.equals(current.status()) ? 1 : 0;
            return new DashboardSummary(1, active, null, null, List.of(current), current);
        }

        long activeDomains = visible.stream()
                .filter(domain -> Domain.STATUS_ACTIVE.equals(domain.status()))
                .count();
        Long accountTotal = account.isLandlord() ? accountRepository.countAll() : null;
        Long tenantTotal = account.isLandlord() ? accountRepository.countByRole(Account.ROLE_TENANT) : null;
        List<DomainView> recent = visible.stream().limit(5).toList();
        return new DashboardSummary(visible.size(), activeDomains, accountTotal, tenantTotal, recent, current);
    }
}
