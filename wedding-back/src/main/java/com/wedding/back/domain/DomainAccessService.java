package com.wedding.back.domain;

import com.wedding.back.account.Account;
import com.wedding.back.account.AccountRepository;
import com.wedding.back.auth.AuthContext;
import com.wedding.back.common.ApiException;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * 域的可见性与访问校验：房东 = 超级账号，拥有所有域；租户只能访问被授权的域。
 */
@Component
public class DomainAccessService {

    private final DomainRepository domainRepository;
    private final AccountRepository accountRepository;

    public DomainAccessService(DomainRepository domainRepository, AccountRepository accountRepository) {
        this.domainRepository = domainRepository;
        this.accountRepository = accountRepository;
    }

    /** 账号可见的域：房东全部，租户为授权域（按创建时间倒序）。 */
    public List<Domain> visibleDomains(Account account) {
        if (account.isLandlord()) {
            return domainRepository.findAll();
        }
        List<Long> granted = accountRepository.domainIds(account.id());
        return granted.isEmpty() ? List.of() : domainRepository.findByIds(granted);
    }

    public boolean canAccess(Account account, long domainId) {
        return account.isLandlord() || accountRepository.hasGrant(account.id(), domainId);
    }

    public Domain requireDomain(long domainId) {
        return domainRepository.findById(domainId)
                .orElseThrow(() -> ApiException.notFound("域不存在"));
    }

    public Domain requireAccessible(Account account, long domainId) {
        Domain domain = requireDomain(domainId);
        if (!canAccess(account, domainId)) {
            throw ApiException.forbidden("当前账号没有该域的权限");
        }
        return domain;
    }

    public Domain requireCurrentDomain(Account account, Long activeDomainId, long domainId) {
        if (activeDomainId == null || activeDomainId.longValue() != domainId) {
            throw ApiException.forbidden("只能访问当前域的数据，请先切换到该域");
        }
        return requireAccessible(account, domainId);
    }

    public void requireLandlord(Account account) {
        if (!account.isLandlord()) {
            throw ApiException.forbidden("只有房东账号可以执行该操作");
        }
    }

    /**
     * 管理类操作只属于房东域：房东在某个租户域里时不能建域/删域/管账号。
     *
     * <p>没有当前域（X-Domain-Id 为空）即处于房东域。
     */
    public void requireLandlordScope(Account account) {
        requireLandlord(account);
        if (AuthContext.activeDomainId() != null) {
            throw ApiException.forbidden("请先切回房东域再执行该操作");
        }
    }
}
