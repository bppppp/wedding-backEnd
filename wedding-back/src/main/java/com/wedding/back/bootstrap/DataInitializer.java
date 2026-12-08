package com.wedding.back.bootstrap;

import com.wedding.back.account.Account;
import com.wedding.back.account.AccountRepository;
import com.wedding.back.auth.PasswordHasher;
import com.wedding.back.domain.Domain;
import com.wedding.back.domain.DomainRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;

/**
 * 首次启动的初始化数据：先保证有一个房东（超级账号），可选再建一个演示域 + 新人账号。
 *
 * <p>开关在 app.seed.*，默认关闭；application-local.yml 里打开，服务器上按需打开。
 */
@Component
public class DataInitializer implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final AccountRepository accountRepository;
    private final DomainRepository domainRepository;
    private final boolean seedEnabled;
    private final boolean demoEnabled;
    private final String landlordUsername;
    private final String landlordPassword;

    public DataInitializer(AccountRepository accountRepository,
                           DomainRepository domainRepository,
                           @Value("${app.seed.enabled:false}") boolean seedEnabled,
                           @Value("${app.seed.demo:false}") boolean demoEnabled,
                           @Value("${app.seed.landlord-username:admin}") String landlordUsername,
                           @Value("${app.seed.landlord-password:admin123}") String landlordPassword) {
        this.accountRepository = accountRepository;
        this.domainRepository = domainRepository;
        this.seedEnabled = seedEnabled;
        this.demoEnabled = demoEnabled;
        this.landlordUsername = landlordUsername;
        this.landlordPassword = landlordPassword;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!seedEnabled) {
            return;
        }
        ensureLandlord();
        if (demoEnabled) {
            ensureDemoDomain();
        }
    }

    private void ensureLandlord() {
        if (accountRepository.countAll() > 0) {
            return;
        }
        accountRepository.insert(landlordUsername, PasswordHasher.hash(landlordPassword),
                "房东", Account.ROLE_LANDLORD, Account.STATUS_ACTIVE);
        log.warn("首次启动：已创建房东账号 [{}]，初始密码见 app.seed.landlord-password，登录后请尽快修改", landlordUsername);
    }

    private void ensureDemoDomain() {
        if (domainRepository.countAll() > 0 || accountRepository.findByUsername("couple").isPresent()) {
            return;
        }
        long domainId = domainRepository.insert("demo-wedding", "张伟 & 李娜 的婚礼",
                "张伟", "李娜", LocalDate.of(2026, 10, 1), "杭州 · 云栖竹径",
                "演示域：新人账号 couple 可以直接进入这里做配置", Domain.STATUS_ACTIVE);
        long accountId = accountRepository.insert("couple", PasswordHasher.hash("couple123"),
                "张伟 & 李娜", Account.ROLE_TENANT, Account.STATUS_ACTIVE);
        accountRepository.replaceDomains(accountId, List.of(domainId));
        log.info("首次启动：已创建演示域 [demo-wedding] 与新人账号 [couple]");
    }
}
