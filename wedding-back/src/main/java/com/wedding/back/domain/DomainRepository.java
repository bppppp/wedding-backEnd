package com.wedding.back.domain;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Types;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * 域（组会）的持久化。
 */
@Repository
public class DomainRepository {

    private static final String COLUMNS =
            "id, domain_key, name, groom_name, bride_name, wedding_date, venue, status, remark, created_at, updated_at";

    private static final RowMapper<Domain> MAPPER = (ResultSet rs, int rowNum) -> new Domain(
            rs.getLong("id"),
            rs.getString("domain_key"),
            rs.getString("name"),
            rs.getString("groom_name"),
            rs.getString("bride_name"),
            rs.getObject("wedding_date", LocalDate.class),
            rs.getString("venue"),
            rs.getString("status"),
            rs.getString("remark"),
            rs.getObject("created_at", LocalDateTime.class),
            rs.getObject("updated_at", LocalDateTime.class));

    private final JdbcTemplate jdbc;

    public DomainRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Domain> findById(long id) {
        return jdbc.query("SELECT " + COLUMNS + " FROM t_domain WHERE id = ?", MAPPER, id)
                .stream().findFirst();
    }

    public Optional<Domain> findByKey(String domainKey) {
        return jdbc.query("SELECT " + COLUMNS + " FROM t_domain WHERE domain_key = ?", MAPPER, domainKey)
                .stream().findFirst();
    }

    public List<Domain> findAll() {
        return jdbc.query("SELECT " + COLUMNS + " FROM t_domain ORDER BY id DESC", MAPPER);
    }

    public List<Domain> findByIds(Collection<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        String placeholders = String.join(",", Collections.nCopies(ids.size(), "?"));
        return jdbc.query("SELECT " + COLUMNS + " FROM t_domain WHERE id IN (" + placeholders + ") ORDER BY id DESC",
                MAPPER, ids.toArray());
    }

    public long insert(String domainKey, String name, String groomName, String brideName,
                       LocalDate weddingDate, String venue, String remark, String status) {
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO t_domain (domain_key, name, groom_name, bride_name, wedding_date, venue, remark, status)"
                            + " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    new String[]{"id"});
            ps.setString(1, domainKey);
            ps.setString(2, name);
            ps.setString(3, groomName);
            ps.setString(4, brideName);
            if (weddingDate == null) {
                ps.setNull(5, Types.DATE);
            } else {
                ps.setObject(5, weddingDate);
            }
            ps.setString(6, venue);
            ps.setString(7, remark);
            ps.setString(8, status);
            return ps;
        }, keyHolder);
        Number key = keyHolder.getKey();
        if (key == null) {
            throw new IllegalStateException("创建域失败：没有返回主键");
        }
        return key.longValue();
    }

    public void update(long id, String name, String groomName, String brideName,
                       LocalDate weddingDate, String venue, String remark, String status) {
        jdbc.update("UPDATE t_domain SET name = ?, groom_name = ?, bride_name = ?, wedding_date = ?,"
                        + " venue = ?, remark = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                ps -> {
                    ps.setString(1, name);
                    ps.setString(2, groomName);
                    ps.setString(3, brideName);
                    if (weddingDate == null) {
                        ps.setNull(4, Types.DATE);
                    } else {
                        ps.setObject(4, weddingDate);
                    }
                    ps.setString(5, venue);
                    ps.setString(6, remark);
                    ps.setString(7, status);
                    ps.setLong(8, id);
                });
    }

    public void delete(long id) {
        jdbc.update("DELETE FROM t_domain WHERE id = ?", id);
    }

    public long countAll() {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM t_domain", Long.class);
        return count == null ? 0L : count;
    }

    public long countActive() {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM t_domain WHERE status = ?", Long.class,
                Domain.STATUS_ACTIVE);
        return count == null ? 0L : count;
    }

    public List<Domain> recent(int limit) {
        return jdbc.query("SELECT " + COLUMNS + " FROM t_domain ORDER BY id DESC LIMIT ?", MAPPER, limit);
    }

    /** 每个域下被授权账号的数量。 */
    public Map<Long, Long> accountCounts(Collection<Long> domainIds) {
        if (domainIds.isEmpty()) {
            return Collections.emptyMap();
        }
        String placeholders = String.join(",", Collections.nCopies(domainIds.size(), "?"));
        Map<Long, Long> result = new HashMap<>();
        jdbc.query("SELECT domain_id, COUNT(*) AS cnt FROM t_account_domain WHERE domain_id IN (" + placeholders
                        + ") GROUP BY domain_id",
                rs -> {
                    result.put(rs.getLong("domain_id"), rs.getLong("cnt"));
                }, domainIds.toArray());
        return result;
    }

    public long accountCount(long domainId) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM t_account_domain WHERE domain_id = ?",
                Long.class, domainId);
        return count == null ? 0L : count;
    }

    public boolean existsKey(String domainKey) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM t_domain WHERE domain_key = ?",
                Long.class, domainKey);
        return count != null && count > 0;
    }
}
