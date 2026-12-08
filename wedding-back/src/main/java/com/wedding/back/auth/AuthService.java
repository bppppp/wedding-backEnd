package com.wedding.back.auth;

import com.wedding.back.account.Account;
import com.wedding.back.account.AccountRepository;
import com.wedding.back.account.AccountService;
import com.wedding.back.account.AccountView;
import com.wedding.back.common.ApiException;
import com.wedding.back.domain.DomainService;
import com.wedding.back.domain.DomainView;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * 登录与会话：校验密码、签发凭证、返回账号可见的域（右上角域切换的数据来源）。
 */
@Service
public class AuthService {

    private final AccountRepository accountRepository;
    private final DomainService domainService;
    private final AccountService accountService;
    private final TokenService tokenService;

    public AuthService(AccountRepository accountRepository,
                       DomainService domainService,
                       AccountService accountService,
                       TokenService tokenService) {
        this.accountRepository = accountRepository;
        this.domainService = domainService;
        this.accountService = accountService;
        this.tokenService = tokenService;
    }

    public AuthDtos.LoginResult login(AuthDtos.LoginRequest request) {
        String username = request == null || request.username() == null ? "" : request.username().trim();
        String password = request == null || request.password() == null ? "" : request.password();
        if (username.isEmpty() || password.isEmpty()) {
            throw ApiException.badRequest("请输入账号和密码");
        }
        Account account = accountRepository.findByUsername(username)
                .orElseThrow(() -> ApiException.unauthorized("账号或密码不正确"));
        if (!PasswordHasher.matches(password, account.passwordHash())) {
            throw ApiException.unauthorized("账号或密码不正确");
        }
        if (!account.isActive()) {
            throw ApiException.forbidden("账号已被停用，请联系房东");
        }

        accountRepository.touchLastLogin(account.id());
        Account fresh = accountRepository.findById(account.id()).orElse(account);
        String token = tokenService.issue(fresh.id());
        return new AuthDtos.LoginResult(token, session(fresh, null));
    }

    public AuthDtos.SessionView session(Account account, Long activeDomainId) {
        List<DomainView> domains = domainService.list(account);
        Long resolved = resolveActiveDomain(account, domains, activeDomainId);
        List<Long> granted = account.isLandlord() ? List.of() : accountRepository.domainIds(account.id());
        return new AuthDtos.SessionView(AccountView.of(account, granted), domains, resolved);
    }

    public void changePassword(Account account, String oldPassword, String newPassword) {
        accountService.changeOwnPassword(account, oldPassword, newPassword);
    }

    /**
     * 解析当前会话的「当前域」。
     *
     * <p>房东未指定具体域时返回 null，表示处于「房东域」（管理空间）；
     * 租户没有这个空间，未指定时落到第一个授权域。
     */
    private static Long resolveActiveDomain(Account account, List<DomainView> domains, Long activeDomainId) {
        if (activeDomainId != null && domains.stream().anyMatch(domain -> domain.id() == activeDomainId)) {
            return activeDomainId;
        }
        if (account.isLandlord()) {
            return null;
        }
        return domains.isEmpty() ? null : domains.get(0).id();
    }
}
