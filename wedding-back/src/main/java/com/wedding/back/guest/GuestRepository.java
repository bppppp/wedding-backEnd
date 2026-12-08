package com.wedding.back.guest;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

/**
 * 宾客白名单的持久化。姓名唯一性由 (domain_id, guest_name) 唯一约束兜底。
 */
@Repository
public class GuestRepository {

    private static final String COLUMNS = "id, domain_id, guest_name, phone, remark, created_at, updated_at";

    private static final RowMapper<Guest> MAPPER = (ResultSet rs, int rowNum) -> new Guest(
            rs.getLong("id"),
            rs.getLong("domain_id"),
            rs.getString("guest_name"),
            rs.getString("phone"),
            rs.getString("remark"),
            rs.getObject("created_at", LocalDateTime.class),
            rs.getObject("updated_at", LocalDateTime.class));

    private final JdbcTemplate jdbc;

    public GuestRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<Guest> findAllByDomain(long domainId) {
        return jdbc.query("SELECT " + COLUMNS + " FROM t_guest_whitelist WHERE domain_id = ? ORDER BY id DESC",
                MAPPER, domainId);
    }

    public Optional<Guest> findById(long id) {
        return jdbc.query("SELECT " + COLUMNS + " FROM t_guest_whitelist WHERE id = ?", MAPPER, id)
                .stream().findFirst();
    }

    public Optional<Guest> findByDomainAndName(long domainId, String name) {
        return jdbc.query("SELECT " + COLUMNS + " FROM t_guest_whitelist WHERE domain_id = ? AND guest_name = ?",
                        MAPPER, domainId, name)
                .stream().findFirst();
    }

    public long insert(long domainId, String name, String phone, String remark) {
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO t_guest_whitelist (domain_id, guest_name, phone, remark) VALUES (?, ?, ?, ?)",
                    new String[]{"id"});
            ps.setLong(1, domainId);
            ps.setString(2, name);
            ps.setString(3, phone);
            ps.setString(4, remark);
            return ps;
        }, keyHolder);
        Number key = keyHolder.getKey();
        if (key == null) {
            throw new IllegalStateException("新增宾客失败：没有返回主键");
        }
        return key.longValue();
    }

    public void update(long id, String name, String phone, String remark) {
        jdbc.update("UPDATE t_guest_whitelist SET guest_name = ?, phone = ?, remark = ?,"
                        + " updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                ps -> {
                    ps.setString(1, name);
                    ps.setString(2, phone);
                    ps.setString(3, remark);
                    ps.setLong(4, id);
                });
    }

    public void delete(long id) {
        jdbc.update("DELETE FROM t_guest_whitelist WHERE id = ?", id);
    }

    public void deleteByDomain(long domainId) {
        jdbc.update("DELETE FROM t_guest_whitelist WHERE domain_id = ?", domainId);
    }

    public long countByDomain(long domainId) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM t_guest_whitelist WHERE domain_id = ?",
                Long.class, domainId);
        return count == null ? 0L : count;
    }
}
