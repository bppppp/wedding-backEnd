package com.wedding.back;

import com.wedding.back.account.Account;
import com.wedding.back.account.AccountDtos;
import com.wedding.back.account.AccountRepository;
import com.wedding.back.account.AccountService;
import com.wedding.back.account.AccountView;
import com.wedding.back.auth.AuthContext;
import com.wedding.back.auth.AuthDtos;
import com.wedding.back.auth.AuthPrincipal;
import com.wedding.back.auth.AuthService;
import com.wedding.back.common.ApiException;
import com.wedding.back.common.PageResult;
import com.wedding.back.dashboard.DashboardService;
import com.wedding.back.dashboard.DashboardSummary;
import com.wedding.back.domain.DomainDtos;
import com.wedding.back.domain.DomainService;
import com.wedding.back.domain.DomainView;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * 房东 / 租户 / 域模型的核心规则：用 H2 跑一次真实 Flyway 迁移与种子数据。
 *
 * <p>房东是超级账号，天然拥有所有域；租户只能进入被授权的域，且不能管理账号、不能改域状态。
 */
@SpringBootTest(properties = {
        "spring.flyway.enabled=true",
        "app.seed.enabled=true",
        "app.seed.demo=true"
})
@ActiveProfiles("test")
class TenantModelIntegrationTest {

    @Autowired
    private AuthService authService;
    @Autowired
    private DomainService domainService;
    @Autowired
    private AccountService accountService;
    @Autowired
    private AccountRepository accountRepository;
    @Autowired
    private DashboardService dashboardService;

    @Value("${app.seed.landlord-username}")
    private String landlordUsername;

    @Test
    void landlordSeesAllDomainsWhileTenantIsRestricted() {
        Account landlord = requireAccount(landlordUsername);
        Account tenant = requireAccount("couple");

        AuthDtos.SessionView landlordSession = authService.session(landlord, null);
        assertThat(landlordSession.account().role()).isEqualTo(Account.ROLE_LANDLORD);
        assertThat(landlordSession.domains()).isNotEmpty();

        AuthDtos.SessionView tenantSession = authService.session(tenant, null);
        assertThat(tenantSession.account().role()).isEqualTo(Account.ROLE_TENANT);
        assertThat(tenantSession.domains()).hasSize(1);
        assertThat(tenantSession.activeDomainId()).isEqualTo(tenantSession.domains().get(0).id());
        // 租户的域列表只暴露切换所需信息，不暴露婚期/场地等域内容
        assertThat(tenantSession.domains().get(0).name()).isNotBlank();
        assertThat(tenantSession.domains().get(0).venue()).isNull();
        assertThat(tenantSession.domains().get(0).weddingDate()).isNull();

        DomainView created = domainService.create(landlord, new DomainDtos.Create(
                "集成测试组会", null, "新郎甲", "新娘乙", LocalDate.of(2027, 5, 20), "测试场地", null,
                false, null, null, null));
        try {
            assertThat(domainService.list(landlord)).hasSize(landlordSession.domains().size() + 1);
            assertThat(domainService.list(tenant)).hasSize(1);

            assertThatThrownBy(() -> domainService.get(tenant, created.id(), created.id()))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("没有该域的权限");
        } finally {
            domainService.delete(landlord, created.id());
        }
    }

    @Test
    void creatingDomainWithTenantAccountGrantsOnlyThatDomain() {
        Account landlord = requireAccount(landlordUsername);
        String username = "it-couple-" + System.nanoTime();

        DomainView created = domainService.create(landlord, new DomainDtos.Create(
                "开通账号的组会", null, "新郎丙", "新娘丁", null, null, null,
                true, username, "couple123", null));
        try {
            Account tenant = requireAccount(username);
            AuthDtos.SessionView session = authService.session(tenant, null);
            assertThat(session.domains()).extracting(DomainView::id).containsExactly(created.id());
            assertThat(session.activeDomainId()).isEqualTo(created.id());

            // 租户可以在自己的域里改婚礼信息
            DomainView updated = domainService.update(tenant, created.id(), created.id(), new DomainDtos.Update(
                    "租户改的组会名", null, null, null, "新场地", null, null));
            assertThat(updated.name()).isEqualTo("租户改的组会名");
            assertThat(updated.venue()).isEqualTo("新场地");

            // 但不能改状态
            assertThatThrownBy(() -> domainService.update(tenant, created.id(), created.id(),
                    new DomainDtos.Update(null, null, null, null, null, null, "SUSPENDED")))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("只有房东可以修改域状态");

            // 房东停用后，租户只能查看，不能再改配置
            domainService.update(landlord, null, created.id(),
                    new DomainDtos.Update(null, null, null, null, null, null, "SUSPENDED"));
            assertThatThrownBy(() -> domainService.update(tenant, created.id(), created.id(),
                    new DomainDtos.Update("停用后改名", null, null, null, null, null, null)))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("已被房东停用");
            domainService.update(landlord, null, created.id(),
                    new DomainDtos.Update(null, null, null, null, null, null, "ACTIVE"));

            // 也不能进账号管理
            assertThatThrownBy(() -> accountService.search(tenant, null, null, null, 1, 10))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("只有房东账号");
        } finally {
            accountRepository.findByUsername(username)
                    .ifPresent(account -> accountService.delete(landlord, account.id()));
            domainService.delete(landlord, created.id());
        }
    }

    @Test
    void accountCreationRequiresAtLeastOneDomainForTenant() {
        Account landlord = requireAccount(landlordUsername);

        assertThatThrownBy(() -> accountService.create(landlord, new AccountDtos.Create(
                "it-no-domain-" + System.nanoTime(), "couple123", null, Account.ROLE_TENANT,
                Account.STATUS_ACTIVE, List.of())))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("至少需要选择一个有效域");
    }

    @Test
    void landlordAccountSkipsDomainGrants() {
        Account landlord = requireAccount(landlordUsername);
        String username = "it-landlord-" + System.nanoTime();

        AccountView created = accountService.create(landlord, new AccountDtos.Create(
                username, "admin123", "另一个房东", Account.ROLE_LANDLORD, Account.STATUS_ACTIVE, null));
        try {
            assertThat(created.role()).isEqualTo(Account.ROLE_LANDLORD);
            assertThat(created.domainIds()).isEmpty();

            AuthDtos.SessionView session = authService.session(requireAccount(username), null);
            assertThat(session.domains()).hasSameSizeAs(domainService.list(landlord));
        } finally {
            accountRepository.findByUsername(username)
                    .ifPresent(account -> accountService.delete(landlord, account.id()));
        }
    }

    @Test
    void accountListFiltersByKeyword() {
        Account landlord = requireAccount(landlordUsername);

        PageResult<AccountView> page = accountService.search(landlord, "couple", null, null, 1, 10);

        assertThat(page.items()).isNotEmpty();
        assertThat(page.items()).allSatisfy(item -> assertThat(item.username()).contains("couple"));
    }

    @Test
    void landlordDashboardIsScopedWhenViewingTenantDomain() {
        Account landlord = requireAccount(landlordUsername);
        long domainId = domainService.list(landlord).get(0).id();

        DashboardSummary global = dashboardService.summary(landlord, null);
        DashboardSummary scoped = dashboardService.summary(landlord, domainId);

        // 房东域（未选具体域）：全局统计
        assertThat(global.accountTotal()).isNotNull();
        assertThat(global.domainTotal()).isGreaterThanOrEqualTo(1);

        // 切到租户域：只返回该域视角，不暴露全局数据
        assertThat(scoped.accountTotal()).isNull();
        assertThat(scoped.tenantTotal()).isNull();
        assertThat(scoped.domainTotal()).isEqualTo(1);
        assertThat(scoped.recentDomains()).hasSize(1);
        assertThat(scoped.currentDomain()).isNotNull();
        assertThat(scoped.currentDomain().id()).isEqualTo(domainId);
    }

    @Test
    void tenantCannotReadOtherDomainEvenWhenGranted() {
        Account landlord = requireAccount(landlordUsername);
        Account tenant = requireAccount("couple");
        long tenantDomainId = domainService.list(tenant).get(0).id();

        DomainView other = domainService.create(landlord, new DomainDtos.Create(
                "授权但需要隔离的组会", null, "新郎戊", "新娘己", null, null, null,
                false, null, null, null));
        try {
            accountService.update(landlord, tenant.id(), new AccountDtos.Update(
                    null, Account.ROLE_TENANT, Account.STATUS_ACTIVE,
                    List.of(tenantDomainId, other.id())));

            // 已授权了 other，但当前域仍是 tenantDomainId → 不能直接读 other
            assertThatThrownBy(() -> domainService.get(tenant, tenantDomainId, other.id()))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("只能访问当前域");

            // 切换当前域后才可以读
            assertThat(domainService.get(tenant, other.id(), other.id()).id()).isEqualTo(other.id());
        } finally {
            accountService.update(landlord, tenant.id(), new AccountDtos.Update(
                    null, Account.ROLE_TENANT, Account.STATUS_ACTIVE, List.of(tenantDomainId)));
            domainService.delete(landlord, other.id());
        }
    }

    @Test
    void managementOperationsRequireLandlordScope() {
        Account landlord = requireAccount(landlordUsername);
        long domainId = domainService.list(landlord).get(0).id();

        // 模拟房东正处在某个租户域
        AuthContext.set(new AuthPrincipal(landlord, domainId));
        try {
            assertThatThrownBy(() -> accountService.search(landlord, null, null, null, 1, 10))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("房东域");
            assertThatThrownBy(() -> domainService.create(landlord, new DomainDtos.Create(
                    "不应创建的组会", null, null, null, null, null, null,
                    false, null, null, null)))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("房东域");
        } finally {
            AuthContext.clear();
        }
    }

    private Account requireAccount(String username) {
        return accountRepository.findByUsername(username)
                .orElseThrow(() -> new AssertionError("账号不存在: " + username));
    }
}
