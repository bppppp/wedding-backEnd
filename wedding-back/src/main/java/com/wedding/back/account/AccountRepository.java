package com.wedding.back.account;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * 账号与「账号-域」授权的持久化。只写 JDBC 标准 SQL，MySQL 与测试用 H2 都能跑。
 */
@Repository
public class AccountRepository {

    private static final String COLUMNS =
            "id, username, password_hash, display_name, role, status, last_login_at, created_at";

    private static final RowMapper<Account> MAPPER = (ResultSet rs, int rowNum) -> new Account(
            rs.getLong("id"),
            rs.getString("username"),
            rs.getString("password_hash"),
            rs.getString("display_name"),
            rs.getString("role"),
            rs.getString("status"),
            rs.getObject("last_login_at", LocalDateTime.class),
            rs.getObject("created_at", LocalDateTime.class));

    private final JdbcTemplate jdbc;

    public AccountRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Account> findById(long id) {
        List<Account> list = jdbc.query("SELECT " + COLUMNS + " FROM t_account WHERE id = ?", MAPPER, id);
        return list.stream().findFirst();
    }

    public Optional<Account> findByUsername(String username) {
        List<Account> list = jdbc.query("SELECT " + COLUMNS + " FROM t_account WHERE username = ?", MAPPER, username);
        return list.stream().findFirst();
    }

    public long insert(String username, String passwordHash, String displayName, String role, String status) {
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO t_account (username, password_hash, display_name, role, status) VALUES (?, ?, ?, ?, ?)",
                    new String[]{"id"});
            ps.setString(1, username);
            ps.setString(2, passwordHash);
            ps.setString(3, displayName);
            ps.setString(4, role);
            ps.setString(5, status);
            return ps;
        }, keyHolder);
        Number key = keyHolder.getKey();
        if (key == null) {
            throw new IllegalStateException("创建账号失败：没有返回主键");
        }
        return key.longValue();
    }

    public void updateProfile(long id, String displayName, String role, String status) {
        jdbc.update("UPDATE t_account SET display_name = ?, role = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                displayName, role, status, id);
    }

    public void updatePassword(long id, String passwordHash) {
        jdbc.update("UPDATE t_account SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                passwordHash, id);
    }

    public void touchLastLogin(long id) {
        jdbc.update("UPDATE t_account SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?", id);
    }

    public void delete(long id) {
        jdbc.update("DELETE FROM t_account WHERE id = ?", id);
    }

    public List<Account> search(String keyword, String role, String status, int offset, int limit) {
        List<Object> args = new ArrayList<>();
        String where = buildWhere(keyword, role, status, args);
        args.add(limit);
        args.add(offset);
        return jdbc.query("SELECT " + COLUMNS + " FROM t_account" + where + " ORDER BY id DESC LIMIT ? OFFSET ?",
                MAPPER, args.toArray());
    }

    public long count(String keyword, String role, String status) {
        List<Object> args = new ArrayList<>();
        String where = buildWhere(keyword, role, status, args);
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM t_account" + where, Long.class, args.toArray());
        return total == null ? 0L : total;
    }

    private static String buildWhere(String keyword, String role, String status, List<Object> args) {
        StringBuilder where = new StringBuilder(" WHERE 1 = 1");
        if (keyword != null && !keyword.isBlank()) {
            where.append(" AND (username LIKE ? OR display_name LIKE ?)");
            String like = "%" + keyword.trim() + "%";
            args.add(like);
            args.add(like);
        }
        if (role != null && !role.isBlank()) {
            where.append(" AND role = ?");
            args.add(role);
        }
        if (status != null && !status.isBlank()) {
            where.append(" AND status = ?");
            args.add(status);
        }
        return where.toString();
    }

    public List<Long> domainIds(long accountId) {
        return jdbc.queryForList(
                "SELECT domain_id FROM t_account_domain WHERE account_id = ? ORDER BY domain_id",
                Long.class, accountId);
    }

    /** 批量取授权域，避免列表接口 N+1 查询。 */
    public Map<Long, List<Long>> domainIds(Collection<Long> accountIds) {
        if (accountIds.isEmpty()) {
            return Collections.emptyMap();
        }
        String placeholders = String.join(",", Collections.nCopies(accountIds.size(), "?"));
        Map<Long, List<Long>> result = new HashMap<>();
        jdbc.query("SELECT account_id, domain_id FROM t_account_domain WHERE account_id IN (" + placeholders + ") ORDER BY domain_id",
                rs -> {
                    result.computeIfAbsent(rs.getLong("account_id"), k -> new ArrayList<>()).add(rs.getLong("domain_id"));
                }, accountIds.toArray());
        return result;
    }

    public void replaceDomains(long accountId, Collection<Long> domainIds) {
        deleteGrantsByAccount(accountId);
        for (Long domainId : domainIds) {
            jdbc.update("INSERT INTO t_account_domain (account_id, domain_id) VALUES (?, ?)", accountId, domainId);
        }
    }

    public void deleteGrantsByAccount(long accountId) {
        jdbc.update("DELETE FROM t_account_domain WHERE account_id = ?", accountId);
    }

    public void deleteGrantsByDomain(long domainId) {
        jdbc.update("DELETE FROM t_account_domain WHERE domain_id = ?", domainId);
    }

    public boolean hasGrant(long accountId, long domainId) {
        Long count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM t_account_domain WHERE account_id = ? AND domain_id = ?",
                Long.class, accountId, domainId);
        return count != null && count > 0;
    }

    public long countAll() {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM t_account", Long.class);
        return count == null ? 0L : count;
    }

    public long countByRole(String role) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM t_account WHERE role = ?", Long.class, role);
        return count == null ? 0L : count;
    }

    public long countByRoleAndStatus(String role, String status) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM t_account WHERE role = ? AND status = ?",
                Long.class, role, status);
        return count == null ? 0L : count;
    }
}
