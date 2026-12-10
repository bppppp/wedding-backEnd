package com.wedding.back.invitation;

import com.wedding.back.account.Account;
import com.wedding.back.common.ApiException;
import com.wedding.back.common.Texts;
import com.wedding.back.domain.Domain;
import com.wedding.back.domain.DomainAccessService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
public class InvitationConfigService {
    private static final int MAX_CONFIG_BYTES = 60_000;
    private static final Set<String> SECTIONS = Set.of("basics", "cover", "story", "post", "chat", "letter", "back");
    private static final Set<String> LISTS = Set.of("characters", "stories", "cities", "greetings", "replies", "paragraphs");
    static final Map<String, Set<String>> SECTION_IMAGES = Map.of(
            "basics", Set.of("shareImage"), "cover", Set.of("background", "stamp"),
            "chat", Set.of("avatar", "banner"), "back", Set.of("illustration"));
    static final Map<String, Set<String>> LIST_IMAGES = Map.of(
            "characters", Set.of("frontImage", "flipImage", "nameplate"),
            "stories", Set.of("image"), "cities", Set.of("stamp"));
    private static final InvitationConfig EMPTY = new InvitationConfig(Map.of(), Map.of());
    private static final String SUMMARY_COLUMNS = "id, name, version, published_slot, updated_at";
    private static final RowMapper<InvitationProfile.Summary> SUMMARY_MAPPER = InvitationConfigService::readSummary;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final DomainAccessService access;
    private final InvitationImageService images;

    public InvitationConfigService(JdbcTemplate jdbc, ObjectMapper mapper, DomainAccessService access,
                                   InvitationImageService images) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.access = access;
        this.images = images;
    }

    public InvitationConfig.Versioned get(Account account, Long activeDomainId, long domainId) {
        access.requireCurrentDomain(account, activeDomainId, domainId);
        return stored(domainId);
    }

    InvitationConfig.Versioned stored(long domainId) {
        return jdbc.query("SELECT version, config_json FROM t_invitation_profile WHERE domain_id = ? AND published_slot = 1",
                (row, index) -> new InvitationConfig.Versioned(row.getLong("version"),
                        mapper.readValue(row.getString("config_json"), InvitationConfig.class)), domainId)
                .stream().findFirst().orElseGet(() -> new InvitationConfig.Versioned(0, EMPTY));
    }

    @Transactional
    public InvitationConfig.Versioned save(Account account, Long activeDomainId, long domainId,
                                            InvitationConfig.Versioned request) {
        lockForWrite(account, activeDomainId, domainId);
        var profiles = summaries(domainId);
        if (profiles.size() > 1 || profiles.size() == 1 && !profiles.getFirst().published()) {
            throw ApiException.conflict("请从请柬管理列表选择要保存的配置");
        }

        if (profiles.isEmpty()) {
            if (request.version() != 0) throw staleVersion();
            String json = validatedJson(domainId, request.config());
            insert(domainId, "默认请柬", json, true);
            return new InvitationConfig.Versioned(1, request.config());
        }

        var target = profiles.getFirst();
        // Older clients only know the domain and version, so they cannot safely edit a newly selected profile.
        if (!Boolean.TRUE.equals(jdbc.queryForObject("SELECT legacy_write FROM t_invitation_profile WHERE id = ?",
                Boolean.class, target.id()))) {
            throw ApiException.conflict("请从请柬管理列表选择要保存的配置");
        }
        update(domainId, target.id(), new InvitationProfile.Change(target.name(), request.version(), request.config()));
        return new InvitationConfig.Versioned(request.version() + 1, request.config());
    }

    public List<InvitationProfile.Summary> list(Account account, Long activeDomainId, long domainId) {
        access.requireCurrentDomain(account, activeDomainId, domainId);
        return summaries(domainId);
    }

    public InvitationProfile detail(Account account, Long activeDomainId, long domainId, long profileId) {
        access.requireCurrentDomain(account, activeDomainId, domainId);
        return profile(domainId, profileId);
    }

    @Transactional
    public InvitationProfile.Summary create(Account account, Long activeDomainId, long domainId, String name) {
        lockForWrite(account, activeDomainId, domainId);
        String profileName = Texts.require(name, "请柬名称", 80);
        jdbc.update("UPDATE t_invitation_profile SET legacy_write = FALSE WHERE domain_id = ? AND legacy_write = TRUE", domainId);
        long id = insert(domainId, profileName, mapper.writeValueAsString(EMPTY), false);
        return summary(domainId, id);
    }

    @Transactional
    public InvitationProfile.Summary saveProfile(Account account, Long activeDomainId, long domainId, long profileId,
                                                 InvitationProfile.Change request) {
        lockForWrite(account, activeDomainId, domainId);
        summary(domainId, profileId);
        update(domainId, profileId, request);
        return summary(domainId, profileId);
    }

    @Transactional
    public InvitationProfile.Summary publish(Account account, Long activeDomainId, long domainId, long profileId) {
        lockForWrite(account, activeDomainId, domainId);
        var target = summary(domainId, profileId);
        if (target.published()) return target;

        jdbc.update("UPDATE t_invitation_profile SET published_slot = NULL WHERE domain_id = ? AND published_slot = 1", domainId);
        jdbc.update("UPDATE t_invitation_profile SET published_slot = 1 WHERE domain_id = ? AND id = ?", domainId, profileId);
        return summary(domainId, profileId);
    }

    @Transactional
    public void delete(Account account, Long activeDomainId, long domainId, long profileId) {
        lockForWrite(account, activeDomainId, domainId);
        if (jdbc.update("DELETE FROM t_invitation_profile WHERE domain_id = ? AND id = ?", domainId, profileId) != 1) {
            throw ApiException.notFound("请柬配置不存在");
        }
    }

    private void lockForWrite(Account account, Long activeDomainId, long domainId) {
        access.requireCurrentDomain(account, activeDomainId, domainId);
        String status = jdbc.query("SELECT status FROM t_domain WHERE id = ? FOR UPDATE", (row, index) -> row.getString(1),
                        domainId)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("域不存在"));
        if (!account.isLandlord() && !Domain.STATUS_ACTIVE.equals(status)) {
            throw ApiException.forbidden("该配置目前只能查看，无法修改");
        }
    }

    private List<InvitationProfile.Summary> summaries(long domainId) {
        return jdbc.query("SELECT " + SUMMARY_COLUMNS + " FROM t_invitation_profile WHERE domain_id = ?"
                        + " ORDER BY CASE WHEN published_slot = 1 THEN 0 ELSE 1 END, updated_at DESC, id DESC",
                SUMMARY_MAPPER, domainId);
    }

    private InvitationProfile.Summary summary(long domainId, long id) {
        return jdbc.query("SELECT " + SUMMARY_COLUMNS + " FROM t_invitation_profile WHERE domain_id = ? AND id = ?",
                        SUMMARY_MAPPER, domainId, id)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("请柬配置不存在"));
    }

    private InvitationProfile profile(long domainId, long id) {
        return jdbc.query("SELECT " + SUMMARY_COLUMNS + ", config_json FROM t_invitation_profile WHERE domain_id = ? AND id = ?",
                        (row, index) -> new InvitationProfile(readSummary(row, index),
                                mapper.readValue(row.getString("config_json"), InvitationConfig.class)), domainId, id)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("请柬配置不存在"));
    }

    private static InvitationProfile.Summary readSummary(ResultSet row, int index) throws SQLException {
        return new InvitationProfile.Summary(row.getLong("id"), row.getString("name"), row.getLong("version"),
                row.getInt("published_slot") == 1, row.getObject("updated_at", LocalDateTime.class));
    }

    private long insert(long domainId, String name, String json, boolean published) {
        var key = new GeneratedKeyHolder();
        jdbc.update(connection -> {
            var statement = connection.prepareStatement("""
                    INSERT INTO t_invitation_profile (domain_id, name, config_json, version, published_slot, legacy_write)
                    VALUES (?, ?, ?, 1, ?, ?)
                    """, new String[]{"id"});
            statement.setLong(1, domainId);
            statement.setString(2, name);
            statement.setString(3, json);
            if (published) statement.setInt(4, 1);
            else statement.setNull(4, Types.TINYINT);
            statement.setBoolean(5, published);
            return statement;
        }, key);
        return Objects.requireNonNull(key.getKey()).longValue();
    }

    private void update(long domainId, long profileId, InvitationProfile.Change request) {
        String name = Texts.require(request.name(), "请柬名称", 80);
        String json = validatedJson(domainId, request.config());
        if (request.version() < 1 || jdbc.update("""
                UPDATE t_invitation_profile SET name = ?, config_json = ?, version = version + 1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE domain_id = ? AND id = ? AND version = ?
                """, name, json, domainId, profileId, request.version()) != 1) {
            throw staleVersion();
        }
    }

    private String validatedJson(long domainId, InvitationConfig config) {
        validate(config);
        verifyImages(domainId, config);
        String json = mapper.writeValueAsString(config);
        if (json.getBytes(StandardCharsets.UTF_8).length > MAX_CONFIG_BYTES) {
            throw ApiException.badRequest("配置内容过长，请缩短文案");
        }
        return json;
    }

    private void verifyImages(long domainId, InvitationConfig config) {
        SECTION_IMAGES.forEach((section, fields) -> verifyImageFields(domainId, fields,
                config.sections().getOrDefault(section, Map.of())));
        LIST_IMAGES.forEach((list, fields) -> config.lists().getOrDefault(list, List.of())
                .forEach(item -> verifyImageFields(domainId, fields, item.fields())));
        for (InvitationConfig.Item character : config.lists().getOrDefault("characters", List.of())) {
            if (character.poses() != null) {
                character.poses().forEach(pose -> images.verifyReference(domainId, pose.image()));
            }
        }
    }

    private void verifyImageFields(long domainId, Set<String> keys, Map<String, ?> fields) {
        for (String key : keys) {
            if (fields.get(key) instanceof String value) {
                images.verifyReference(domainId, value);
            }
        }
    }

    private static void validate(InvitationConfig config) {
        if (config == null || config.sections() == null || config.lists() == null
                || !SECTIONS.containsAll(config.sections().keySet()) || !LISTS.containsAll(config.lists().keySet())) {
            throw ApiException.badRequest("请柬配置格式不正确");
        }
        for (Map<String, Object> section : config.sections().values()) {
            if (section == null || !validFieldNames(section) || section.values().stream()
                    .anyMatch(value -> !(value instanceof String) && !(value instanceof Boolean))) {
                throw ApiException.badRequest("配置字段必须是文字或开关");
            }
        }
        for (var list : config.lists().entrySet()) {
            var items = list.getValue();
            if (items == null) {
                throw ApiException.badRequest("配置列表格式不正确");
            }
            HashSet<String> ids = new HashSet<>();
            for (InvitationConfig.Item item : items) {
                if (item == null || item.id() == null || item.id().isBlank() || item.fields() == null
                        || !ids.add(item.id()) || !validFieldNames(item.fields())
                        || item.fields().values().stream().anyMatch(Objects::isNull)) {
                    throw ApiException.badRequest("配置列表包含无效或重复的条目");
                }
                if (item.poses() != null) {
                    if (!list.getKey().equals("characters")) {
                        throw ApiException.badRequest("只有角色可以配置动作图片");
                    }
                    HashSet<String> poseIds = new HashSet<>();
                    for (InvitationConfig.Pose pose : item.poses()) {
                        if (pose == null || pose.id() == null || pose.id().isBlank() || !poseIds.add(pose.id())
                                || pose.image() == null || !isImageAddress(pose.image())) {
                            throw ApiException.badRequest("每个角色动作需要一张有效的图片");
                        }
                    }
                }
            }
        }
        List<InvitationConfig.Item> stories = config.lists().getOrDefault("stories", List.of());
        for (int i = 0; i < stories.size(); i++) {
            Map<String, String> fields = stories.get(i).fields();
            if (fields.getOrDefault("image", "").isBlank() || fields.getOrDefault("description", "").isBlank()) {
                throw ApiException.badRequest("第 " + (i + 1) + " 张故事卡需要照片和说明");
            }
            if (!isImageAddress(fields.get("image"))) {
                throw ApiException.badRequest("第 " + (i + 1) + " 张故事卡的照片无效，请重新上传");
            }
        }
    }

    private static boolean validFieldNames(Map<String, ?> fields) {
        return fields.keySet().stream().allMatch(key -> key.matches("[a-zA-Z][a-zA-Z0-9]{0,47}"));
    }

    static boolean isImageAddress(String value) {
        try {
            String address = value.strip();
            URI uri = URI.create(address);
            if (uri.getScheme() == null) {
                return address.startsWith("/") && !address.startsWith("//");
            }
            return uri.getHost() != null
                    && ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()));
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }

    private static ApiException staleVersion() {
        return ApiException.conflict("配置已在其他窗口修改，请重新加载后再保存");
    }
}
