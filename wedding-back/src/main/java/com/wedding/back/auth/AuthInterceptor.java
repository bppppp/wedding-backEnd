package com.wedding.back.auth;

import com.wedding.back.account.Account;
import com.wedding.back.account.AccountRepository;
import com.wedding.back.common.ApiException;
import com.wedding.back.domain.DomainAccessService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * 登录拦截：解析 Bearer 凭证、加载账号、校验 X-Domain-Id 的访问权限。
 *
 * <p>请求结束时清理 ThreadLocal，避免线程复用串号。
 */
@Component
public class AuthInterceptor implements HandlerInterceptor {

    public static final String DOMAIN_HEADER = "X-Domain-Id";

    private final TokenService tokenService;
    private final AccountRepository accountRepository;
    private final DomainAccessService domainAccessService;

    public AuthInterceptor(TokenService tokenService,
                           AccountRepository accountRepository,
                           DomainAccessService domainAccessService) {
        this.tokenService = tokenService;
        this.accountRepository = accountRepository;
        this.domainAccessService = domainAccessService;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (HttpMethod.OPTIONS.matches(request.getMethod())) {
            return true;
        }

        String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            throw ApiException.unauthorized("请先登录");
        }
        long accountId = tokenService.verify(authorization.substring("Bearer ".length()).trim());
        Account account = accountRepository.findById(accountId)
                .filter(Account::isActive)
                .orElseThrow(() -> ApiException.unauthorized("登录已失效，请重新登录"));

        Long activeDomainId = parseDomainId(request.getHeader(DOMAIN_HEADER));
        if (activeDomainId != null) {
            domainAccessService.requireAccessible(account, activeDomainId);
        }

        AuthContext.set(new AuthPrincipal(account, activeDomainId));
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response,
                                Object handler, Exception ex) {
        AuthContext.clear();
    }

    private static Long parseDomainId(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return Long.parseLong(value.trim());
        } catch (NumberFormatException ex) {
            throw ApiException.badRequest("X-Domain-Id 不合法");
        }
    }
}
