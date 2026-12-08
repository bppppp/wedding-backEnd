package com.wedding.back.domain;

import com.wedding.back.account.Account;
import com.wedding.back.account.AccountDtos;
import com.wedding.back.account.AccountRepository;
import com.wedding.back.account.AccountService;
import com.wedding.back.common.ApiException;
import com.wedding.back.common.Texts;
import com.wedding.back.guest.GuestRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 域（组会）：房东创建组会即开域，并可为这对新人开通租户账号；
 * 租户进入自己的域做婚礼配置，房东可以查看和修改所有域。
 */
@Service
public class DomainService {

    private static final Pattern KEY_PATTERN = Pattern.compile("^[a-z0-9][a-z0-9-]{1,63}$");
    private static final String KEY_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final DomainRepository domainRepository;
    private final AccountRepository accountRepository;
    private final DomainAccessService domainAccessService;
    private final AccountService accountService;
    private final GuestRepository guestRepository;

    public DomainService(DomainRepository domainRepository,
                         AccountRepository accountRepository,
                         DomainAccessService domainAccessService,
                         AccountService accountService,
                         GuestRepository guestRepository) {
        this.domainRepository = domainRepository;
        this.accountRepository = accountRepository;
        this.domainAccessService = domainAccessService;
        this.accountService = accountService;
        this.guestRepository = guestRepository;
    }

    public List<DomainView> list(Account account) {
        List<Domain> domains = domainAccessService.visibleDomains(account);
        if (!account.isLandlord()) {
            // 租户只拿到切换列表需要的轻量信息，域内容必须切到该域后单独取
            return domains.stream().map(DomainView::summaryOf).toList();
        }
        Map<Long, Long> counts = domainRepository.accountCounts(domains.stream().map(Domain::id).toList());
        return domains.stream()
                .map(domain -> DomainView.of(domain, counts.getOrDefault(domain.id(), 0L)))
                .toList();
    }

    public DomainView get(Account account, Long activeDomainId, long id) {
        Domain domain = resolveForContent(account, activeDomainId, id);
        return DomainView.of(domain, domainRepository.accountCount(id));
    }

    @Transactional
    public DomainView create(Account operator, DomainDtos.Create request) {
        domainAccessService.requireLandlordScope(operator);
        String name = Texts.require(request.name(), "组会名称", 128);
        String domainKey = Texts.trimToNull(request.domainKey());
        domainKey = domainKey == null ? generateKey() : normalizeKey(domainKey);
        if (domainRepository.existsKey(domainKey)) {
            throw ApiException.conflict("域标识 " + domainKey + " 已被使用");
        }

        String groomName = Texts.trimToNull(request.groomName());
        String brideName = Texts.trimToNull(request.brideName());
        String venue = Texts.trimToNull(request.venue());
        String remark = Texts.trimToNull(request.remark());
        LocalDate weddingDate = request.weddingDate();

        long domainId = domainRepository.insert(domainKey, name, groomName, brideName,
                weddingDate, venue, remark, Domain.STATUS_ACTIVE);

        if (Boolean.TRUE.equals(request.openTenantAccount())) {
            String tenantUsername = Texts.require(request.tenantUsername(), "新人登录名", 64);
            String tenantPassword = Texts.require(request.tenantPassword(), "新人密码", 64);
            String displayName = Texts.trimToNull(request.tenantDisplayName());
            if (displayName == null) {
                displayName = coupleName(groomName, brideName, name);
            }
            accountService.create(operator, new AccountDtos.Create(
                    tenantUsername, tenantPassword, displayName,
                    Account.ROLE_TENANT, Account.STATUS_ACTIVE, List.of(domainId)));
        }
        return get(operator, null, domainId);
    }

    @Transactional
    public DomainView update(Account operator, Long activeDomainId, long id, DomainDtos.Update request) {
        Domain domain = resolveForContent(operator, activeDomainId, id);
        if (!operator.isLandlord() && !domain.isActive()) {
            throw ApiException.forbidden("该域已被房东停用，暂时无法修改配置");
        }
        String name = request.name() == null ? domain.name() : Texts.require(request.name(), "组会名称", 128);
        String groomName = request.groomName() == null ? domain.groomName() : Texts.trimToNull(request.groomName());
        String brideName = request.brideName() == null ? domain.brideName() : Texts.trimToNull(request.brideName());
        LocalDate weddingDate = request.weddingDate() == null ? domain.weddingDate() : request.weddingDate();
        String venue = request.venue() == null ? domain.venue() : Texts.trimToNull(request.venue());
        String remark = request.remark() == null ? domain.remark() : Texts.trimToNull(request.remark());

        String status = domain.status();
        if (request.status() != null && !request.status().isBlank()) {
            if (!operator.isLandlord()) {
                throw ApiException.forbidden("只有房东可以修改域状态");
            }
            status = normalizeStatus(request.status());
        }

        domainRepository.update(id, name, groomName, brideName, weddingDate, venue, remark, status);
        return get(operator, activeDomainId, id);
    }

    @Transactional
    public void delete(Account operator, long id) {
        domainAccessService.requireLandlordScope(operator);
        domainAccessService.requireDomain(id);
        accountRepository.deleteGrantsByDomain(id);
        guestRepository.deleteByDomain(id);
        domainRepository.delete(id);
    }

    /**
     * 域内容接口的统一入口：当前域必须匹配，避免拿着另一个已授权域的 id 直接读取。
     *
     * <p>房东域（没有当前域）下只允许房东做管理类读取/编辑；租户必须带当前域。
     */
    private Domain resolveForContent(Account account, Long activeDomainId, long domainId) {
        if (activeDomainId != null && activeDomainId.longValue() != domainId) {
            throw ApiException.forbidden("只能访问当前域的数据，请先切换到该域");
        }
        if (activeDomainId == null && !account.isLandlord()) {
            throw ApiException.forbidden("请先切换到要访问的域");
        }
        return domainAccessService.requireAccessible(account, domainId);
    }

    private static String normalizeStatus(String status) {        String normalized = status.trim().toUpperCase();
        if (!Domain.STATUS_ACTIVE.equals(normalized) && !Domain.STATUS_SUSPENDED.equals(normalized)) {
            throw ApiException.badRequest("域状态只能是 ACTIVE 或 SUSPENDED");
        }
        return normalized;
    }

    private static String normalizeKey(String domainKey) {
        String normalized = domainKey.trim().toLowerCase();
        if (!KEY_PATTERN.matcher(normalized).matches()) {
            throw ApiException.badRequest("域标识只能包含小写字母、数字和短横线，长度 2-64，且以字母或数字开头");
        }
        return normalized;
    }

    private String generateKey() {
        for (int attempt = 0; attempt < 10; attempt++) {
            StringBuilder sb = new StringBuilder("wedding-");
            for (int i = 0; i < 6; i++) {
                sb.append(KEY_ALPHABET.charAt(RANDOM.nextInt(KEY_ALPHABET.length())));
            }
            String candidate = sb.toString();
            if (!domainRepository.existsKey(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("生成域标识失败，请手动填写");
    }

    private static String coupleName(String groomName, String brideName, String fallback) {
        if (groomName != null && brideName != null) {
            return groomName + " & " + brideName;
        }
        return fallback;
    }
}
