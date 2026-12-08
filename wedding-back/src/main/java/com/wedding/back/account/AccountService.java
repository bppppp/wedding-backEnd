package com.wedding.back.account;

import com.wedding.back.auth.PasswordHasher;
import com.wedding.back.common.ApiException;
import com.wedding.back.common.PageResult;
import com.wedding.back.common.Texts;
import com.wedding.back.domain.Domain;
import com.wedding.back.domain.DomainAccessService;
import com.wedding.back.domain.DomainRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * 账号管理：房东维护所有账号，并给每个账号配置「有效域」。
 *
 * <p>租户账号至少需要一个有效域；房东（超级账号）不需要授权，天然拥有所有域。
 */
@Service
public class AccountService {

    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9_.@-]{2,63}$");
    private static final int MIN_PASSWORD_LENGTH = 6;
    private static final int MAX_PASSWORD_LENGTH = 64;

    private final AccountRepository accountRepository;
    private final DomainRepository domainRepository;
    private final DomainAccessService domainAccessService;

    public AccountService(AccountRepository accountRepository,
                          DomainRepository domainRepository,
                          DomainAccessService domainAccessService) {
        this.accountRepository = accountRepository;
        this.domainRepository = domainRepository;
        this.domainAccessService = domainAccessService;
    }

    public PageResult<AccountView> search(Account operator, String keyword, String role, String status,
                                          int page, int size) {
        domainAccessService.requireLandlordScope(operator);
        int safePage = Math.max(1, page);
        int safeSize = Math.min(100, Math.max(1, size));
        String roleFilter = normalizeRoleOrNull(role);
        String statusFilter = normalizeStatusOrNull(status);

        List<Account> accounts = accountRepository.search(keyword, roleFilter, statusFilter,
                (safePage - 1) * safeSize, safeSize);
        long total = accountRepository.count(keyword, roleFilter, statusFilter);
        Map<Long, List<Long>> grants = accountRepository.domainIds(
                accounts.stream().map(Account::id).toList());

        List<AccountView> views = accounts.stream()
                .map(account -> AccountView.of(account, grants.getOrDefault(account.id(), List.of())))
                .toList();
        return PageResult.of(views, total, safePage, safeSize);
    }

    public AccountView get(Account operator, long id) {
        domainAccessService.requireLandlordScope(operator);
        return view(requireAccount(id));
    }

    @Transactional
    public AccountView create(Account operator, AccountDtos.Create request) {
        domainAccessService.requireLandlordScope(operator);
        String username = Texts.require(request.username(), "登录名", 64);
        validateUsername(username);
        if (accountRepository.findByUsername(username).isPresent()) {
            throw ApiException.conflict("登录名 " + username + " 已被占用");
        }
        String password = validatePassword(request.password());
        String role = normalizeRoleOrDefault(request.role());
        String status = normalizeStatusOrDefault(request.status());
        String displayName = Texts.trimToNull(request.displayName());
        if (displayName == null) {
            displayName = username;
        }

        List<Long> domainIds = Account.ROLE_LANDLORD.equals(role) ? List.of() : validateDomains(request.domainIds());
        if (Account.ROLE_TENANT.equals(role) && domainIds.isEmpty()) {
            throw ApiException.badRequest("租户账号至少需要选择一个有效域");
        }

        long id = accountRepository.insert(username, PasswordHasher.hash(password), displayName, role, status);
        if (!domainIds.isEmpty()) {
            accountRepository.replaceDomains(id, domainIds);
        }
        return view(requireAccount(id));
    }

    @Transactional
    public AccountView update(Account operator, long id, AccountDtos.Update request) {
        domainAccessService.requireLandlordScope(operator);
        Account target = requireAccount(id);

        String role = request.role() == null ? target.role() : normalizeRoleOrDefault(request.role());
        String status = request.status() == null ? target.status() : normalizeStatusOrDefault(request.status());
        String displayName = request.displayName() == null
                ? target.displayName()
                : Texts.trimToNull(request.displayName());
        if (target.id() == operator.id()) {
            if (!target.role().equals(role)) {
                throw ApiException.badRequest("不能修改自己的角色");
            }
            if (!Account.STATUS_ACTIVE.equals(status)) {
                throw ApiException.badRequest("不能停用当前登录的账号");
            }
        }

        List<Long> domainIds;
        if (Account.ROLE_LANDLORD.equals(role)) {
            domainIds = List.of();
        } else if (request.domainIds() == null) {
            domainIds = validateDomains(accountRepository.domainIds(id));
        } else {
            domainIds = validateDomains(request.domainIds());
        }
        if (Account.ROLE_TENANT.equals(role) && domainIds.isEmpty()) {
            throw ApiException.badRequest("租户账号至少需要选择一个有效域");
        }

        accountRepository.updateProfile(id, displayName, role, status);
        accountRepository.replaceDomains(id, domainIds);
        return view(requireAccount(id));
    }

    @Transactional
    public void resetPassword(Account operator, long id, String password) {
        domainAccessService.requireLandlordScope(operator);
        requireAccount(id);
        accountRepository.updatePassword(id, PasswordHasher.hash(validatePassword(password)));
    }

    @Transactional
    public void updateStatus(Account operator, long id, String status) {
        domainAccessService.requireLandlordScope(operator);
        Account target = requireAccount(id);
        String normalized = normalizeStatusOrDefault(status);
        if (target.id() == operator.id() && !Account.STATUS_ACTIVE.equals(normalized)) {
            throw ApiException.badRequest("不能停用当前登录的账号");
        }
        if (target.isLandlord() && !Account.STATUS_ACTIVE.equals(normalized)) {
            ensureNotLastActiveLandlord(target);
        }
        accountRepository.updateProfile(id, target.displayName(), target.role(), normalized);
    }

    @Transactional
    public void delete(Account operator, long id) {
        domainAccessService.requireLandlordScope(operator);
        Account target = requireAccount(id);
        if (target.id() == operator.id()) {
            throw ApiException.badRequest("不能删除当前登录的账号");
        }
        if (target.isLandlord()) {
            ensureNotLastActiveLandlord(target);
        }
        accountRepository.deleteGrantsByAccount(id);
        accountRepository.delete(id);
    }

    /** 修改自己的密码。 */
    @Transactional
    public void changeOwnPassword(Account account, String oldPassword, String newPassword) {
        Account current = requireAccount(account.id());
        if (!PasswordHasher.matches(oldPassword == null ? "" : oldPassword, current.passwordHash())) {
            throw ApiException.badRequest("原密码不正确");
        }
        accountRepository.updatePassword(current.id(), PasswordHasher.hash(validatePassword(newPassword)));
    }

    private AccountView view(Account account) {
        List<Long> domainIds = account.isLandlord() ? List.of() : accountRepository.domainIds(account.id());
        return AccountView.of(account, domainIds);
    }

    private Account requireAccount(long id) {
        return accountRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("账号不存在"));
    }

    private void ensureNotLastActiveLandlord(Account target) {
        if (!target.isLandlord() || !target.isActive()) {
            return;
        }
        long activeLandlords = accountRepository.countByRoleAndStatus(Account.ROLE_LANDLORD, Account.STATUS_ACTIVE);
        if (activeLandlords <= 1) {
            throw ApiException.badRequest("这是最后一个可用的房东账号，不能停用或删除");
        }
    }

    private static void validateUsername(String username) {
        if (!USERNAME_PATTERN.matcher(username).matches()) {
            throw ApiException.badRequest("登录名需为 3-64 位字母、数字或 _ . @ -，且以字母或数字开头");
        }
    }

    private static String validatePassword(String password) {
        String value = Texts.require(password, "密码", MAX_PASSWORD_LENGTH);
        if (value.length() < MIN_PASSWORD_LENGTH) {
            throw ApiException.badRequest("密码至少 " + MIN_PASSWORD_LENGTH + " 位");
        }
        return value;
    }

    private List<Long> validateDomains(List<Long> domainIds) {
        if (domainIds == null) {
            return List.of();
        }
        Set<Long> unique = new LinkedHashSet<>(domainIds);
        unique.remove(null);
        if (unique.isEmpty()) {
            return List.of();
        }
        List<Domain> found = domainRepository.findByIds(unique);
        if (found.size() != unique.size()) {
            throw ApiException.badRequest("有效域中存在已被删除的域，请刷新后重试");
        }
        List<Long> ordered = new ArrayList<>(unique);
        ordered.sort(Long::compareTo);
        return ordered;
    }

    private static String normalizeRoleOrDefault(String role) {
        if (role == null || role.isBlank()) {
            return Account.ROLE_TENANT;
        }
        String normalized = role.trim().toUpperCase();
        if (!Account.ROLE_LANDLORD.equals(normalized) && !Account.ROLE_TENANT.equals(normalized)) {
            throw ApiException.badRequest("角色只能是 LANDLORD 或 TENANT");
        }
        return normalized;
    }

    private static String normalizeRoleOrNull(String role) {
        if (role == null || role.isBlank()) {
            return null;
        }
        return normalizeRoleOrDefault(role);
    }

    private static String normalizeStatusOrDefault(String status) {
        if (status == null || status.isBlank()) {
            return Account.STATUS_ACTIVE;
        }
        String normalized = status.trim().toUpperCase();
        if (!Account.STATUS_ACTIVE.equals(normalized) && !Account.STATUS_DISABLED.equals(normalized)) {
            throw ApiException.badRequest("状态只能是 ACTIVE 或 DISABLED");
        }
        return normalized;
    }

    private static String normalizeStatusOrNull(String status) {
        if (status == null || status.isBlank()) {
            return null;
        }
        return normalizeStatusOrDefault(status);
    }
}
