package com.wedding.back;

import com.wedding.back.common.DatabaseProbe;
import com.wedding.back.common.DatabaseStatus;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 启动完整容器（测试 profile 使用内存 H2），验证配置装配与数据库探测链路。
 */
@SpringBootTest
@ActiveProfiles("test")
class WeddingBackApplicationTests {

    @Autowired
    private DatabaseProbe databaseProbe;

    @Test
    void contextLoadsAndDatabaseIsReachable() {
        DatabaseStatus status = databaseProbe.probe();

        assertThat(status.up()).isTrue();
        assertThat(status.version()).containsIgnoringCase("H2");
        assertThat(status.error()).isNull();
    }
}
