package com.wedding.back.common;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.SQLException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * 从连接池取一条真实连接，验证数据库可用性并读取版本。
 *
 * <p>只用 JDBC 标准接口（{@code Connection#isValid} + {@code DatabaseMetaData}），
 * 不写任何厂商专属 SQL，因此在 MySQL 和测试用的 H2 上行为一致。
 */
@Component
public class DatabaseProbe {

    private static final Logger log = LoggerFactory.getLogger(DatabaseProbe.class);
    private static final int VALIDATE_TIMEOUT_SECONDS = 2;

    private final DataSource dataSource;

    public DatabaseProbe(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    public DatabaseStatus probe() {
        long startNanos = System.nanoTime();
        try (Connection connection = dataSource.getConnection()) {
            boolean valid = connection.isValid(VALIDATE_TIMEOUT_SECONDS);
            DatabaseMetaData metaData = connection.getMetaData();
            String version = metaData.getDatabaseProductName() + " " + metaData.getDatabaseProductVersion();
            return new DatabaseStatus(valid, version, elapsedMillis(startNanos), null);
        } catch (SQLException | RuntimeException ex) {
            log.warn("数据库探测失败: {}", ex.getMessage());
            return new DatabaseStatus(false, null, elapsedMillis(startNanos), rootMessage(ex));
        }
    }

    private static long elapsedMillis(long startNanos) {
        return (System.nanoTime() - startNanos) / 1_000_000;
    }

    private static String rootMessage(Throwable ex) {
        Throwable root = ex;
        while (root.getCause() != null && root.getCause() != root) {
            root = root.getCause();
        }
        String message = root.getMessage();
        return message == null || message.isBlank() ? root.getClass().getSimpleName() : message;
    }
}
