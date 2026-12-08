package com.wedding.back;

import com.wedding.back.account.Account;
import com.wedding.back.account.AccountRepository;
import com.wedding.back.common.ApiException;
import com.wedding.back.domain.DomainDtos;
import com.wedding.back.domain.DomainService;
import com.wedding.back.domain.DomainView;
import com.wedding.back.guest.Guest;
import com.wedding.back.guest.GuestDtos;
import com.wedding.back.guest.GuestRepository;
import com.wedding.back.guest.GuestService;
import com.wedding.back.guest.GuestView;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * 宾客白名单：姓名是域内唯一 key，房东与授权租户可维护，跨域不可见。
 */
@SpringBootTest(properties = {
        "spring.flyway.enabled=true",
        "app.seed.enabled=true",
        "app.seed.demo=true"
})
@ActiveProfiles("test")
class GuestWhitelistIntegrationTest {

    @Autowired
    private GuestService guestService;
    @Autowired
    private GuestRepository guestRepository;
    @Autowired
    private DomainService domainService;
    @Autowired
    private AccountRepository accountRepository;

    @Value("${app.seed.landlord-username}")
    private String landlordUsername;

    @Test
    void tenantCanMaintainGuestListOfOwnDomain() {
        Account landlord = requireAccount(landlordUsername);
        Account tenant = requireAccount("couple");
        long domainId = domainService.list(landlord).get(0).id();

        GuestView guest = guestService.create(tenant, domainId, domainId,
                new GuestDtos.Create("测试宾客", "13800000000", "同事"));
        try {
            assertThat(guest.name()).isEqualTo("测试宾客");
            assertThat(guest.domainId()).isEqualTo(domainId);
            assertThat(guestService.list(landlord, domainId, domainId))
                    .extracting(GuestView::name)
                    .contains("测试宾客");

            // 姓名是 key：同域重复添加被拒绝
            assertThatThrownBy(() -> guestService.create(tenant, domainId, domainId,
                    new GuestDtos.Create("测试宾客", null, null)))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("不能重复");

            // 改名成已存在的姓名也会被拒绝
            GuestView second = guestService.create(landlord, domainId, domainId,
                    new GuestDtos.Create("测试宾客二", null, null));
            assertThatThrownBy(() -> guestService.update(landlord, domainId, domainId, second.id(),
                    new GuestDtos.Update("测试宾客", null, null)))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("不能重复");

            // 清空手机号和备注
            GuestView updated = guestService.update(tenant, domainId, domainId, guest.id(),
                    new GuestDtos.Update("测试宾客-改", null, ""));
            assertThat(updated.name()).isEqualTo("测试宾客-改");
            assertThat(updated.phone()).isNull();
            assertThat(updated.remark()).isNull();

            guestService.delete(landlord, domainId, domainId, second.id());
        } finally {
            guestService.delete(landlord, domainId, domainId, guest.id());
        }
        assertThat(guestRepository.findAllByDomain(domainId))
                .extracting(Guest::name)
                .doesNotContain("测试宾客-改");
    }

    @Test
    void guestsAreIsolatedByDomain() {
        Account landlord = requireAccount(landlordUsername);
        Account tenant = requireAccount("couple");
        long tenantDomainId = domainService.list(tenant).get(0).id();

        DomainView other = domainService.create(landlord, new DomainDtos.Create(
                "宾客隔离测试组会", null, "新郎甲", "新娘乙", null, null, null,
                false, null, null, null));
        try {
            GuestView guest = guestService.create(landlord, other.id(), other.id(),
                    new GuestDtos.Create("别的域的宾客", null, null));

            // 即使另一个域也授权了，只要不是当前域就拒绝
            assertThatThrownBy(() -> guestService.list(tenant, tenantDomainId, other.id()))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("只能访问当前域");
            assertThatThrownBy(() -> guestService.list(tenant, other.id(), other.id()))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("没有该域的权限");
            assertThatThrownBy(() -> guestService.create(tenant, other.id(), other.id(),
                    new GuestDtos.Create("越权宾客", null, null)))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("没有该域的权限");

            // 用自己域的路径访问别的域宾客，按不存在处理
            assertThatThrownBy(() -> guestService.delete(tenant, tenantDomainId, tenantDomainId, guest.id()))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("宾客不存在");
        } finally {
            domainService.delete(landlord, other.id());
        }
    }

    @Test
    void suspendedDomainBlocksTenantGuestWrites() {
        Account landlord = requireAccount(landlordUsername);
        Account tenant = requireAccount("couple");
        long domainId = domainService.list(tenant).get(0).id();

        domainService.update(landlord, null, domainId,
                new DomainDtos.Update(null, null, null, null, null, null, "SUSPENDED"));
        try {
            // 停用后仍可查看，但不能新增
            assertThat(guestService.list(tenant, domainId, domainId)).isNotNull();
            assertThatThrownBy(() -> guestService.create(tenant, domainId, domainId,
                    new GuestDtos.Create("停用域宾客", null, null)))
                    .isInstanceOf(ApiException.class)
                    .hasMessageContaining("停用");
        } finally {
            domainService.update(landlord, null, domainId,
                    new DomainDtos.Update(null, null, null, null, null, null, "ACTIVE"));
        }
        assertThat(domainService.get(landlord, null, domainId).status()).isEqualTo("ACTIVE");
    }

    @Test
    void deletingDomainRemovesItsGuests() {        Account landlord = requireAccount(landlordUsername);

        DomainView domain = domainService.create(landlord, new DomainDtos.Create(
                "宾客级联删除测试组会", null, "新郎丙", "新娘丁", null, null, null,
                false, null, null, null));
        guestService.create(landlord, domain.id(), domain.id(), new GuestDtos.Create("随域删除的宾客", null, null));
        assertThat(guestRepository.countByDomain(domain.id())).isEqualTo(1);

        domainService.delete(landlord, domain.id());

        assertThat(guestRepository.countByDomain(domain.id())).isZero();
    }

    private Account requireAccount(String username) {
        return accountRepository.findByUsername(username)
                .orElseThrow(() -> new AssertionError("账号不存在: " + username));
    }
}
