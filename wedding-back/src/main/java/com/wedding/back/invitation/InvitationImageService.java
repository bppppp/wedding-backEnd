package com.wedding.back.invitation;

import com.wedding.back.account.Account;
import com.wedding.back.common.ApiException;
import com.wedding.back.domain.DomainAccessService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class InvitationImageService {
    private static final long MAX_BYTES = 8L * 1024 * 1024;
    private static final Pattern REFERENCE =
            Pattern.compile("^/api/domains/([0-9]+)/invitation/images/([0-9a-f-]{36})$");
    private final JdbcTemplate jdbc;
    private final DomainAccessService access;

    public InvitationImageService(JdbcTemplate jdbc, DomainAccessService access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    public Uploaded upload(Account account, Long activeDomainId, long domainId, MultipartFile file) {
        var domain = access.requireCurrentDomain(account, activeDomainId, domainId);
        if (!account.isLandlord() && !domain.isActive()) {
            throw ApiException.forbidden("该配置目前只能查看，无法上传图片");
        }
        if (file.isEmpty() || file.getSize() > MAX_BYTES) {
            throw ApiException.badRequest("请选择一张不超过 8 MB 的图片");
        }
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw ApiException.badRequest("无法读取图片，请重新选择");
        }
        String type = imageType(bytes);
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO t_invitation_image (domain_id, image_id, content_type, image_data) VALUES (?, ?, ?, ?)",
                domainId, id.toString(), type, bytes);
        return new Uploaded("/api/domains/" + domainId + "/invitation/images/" + id);
    }

    public Stored read(Account account, Long activeDomainId, long domainId, UUID imageId) {
        access.requireCurrentDomain(account, activeDomainId, domainId);
        return stored(domainId, imageId);
    }

    Stored stored(long domainId, UUID imageId) {
        return jdbc.query("""
                SELECT content_type, image_data FROM t_invitation_image WHERE domain_id = ? AND image_id = ?
                """, (row, index) -> new Stored(row.getString("content_type"), row.getBytes("image_data")),
                domainId, imageId.toString()).stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("图片不存在"));
    }

    String publicReference(long domainId, String domainKey, String address) {
        var match = REFERENCE.matcher(address);
        if (!match.matches()) return address;
        return Long.toString(domainId).equals(match.group(1))
                ? "/api/public/invitations/" + domainKey + "/images/" + match.group(2)
                : "";
    }

    void verifyReference(long domainId, String value) {
        String address = value.strip();
        var match = REFERENCE.matcher(address);
        if (match.matches() && (!Long.toString(domainId).equals(match.group(1))
                || !Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM t_invitation_image WHERE domain_id = ? AND image_id = ?)
                """, Boolean.class, domainId, match.group(2))))) {
            throw ApiException.badRequest("图片不存在或不属于当前请柬，请重新选择图片");
        }
    }

    private static String imageType(byte[] data) {
        if (matches(data, 0, 0xff, 0xd8, 0xff)) return "image/jpeg";
        if (matches(data, 0, 0x89, 'P', 'N', 'G', 13, 10, 26, 10)) return "image/png";
        if (matches(data, 0, 'R', 'I', 'F', 'F') && matches(data, 8, 'W', 'E', 'B', 'P')) return "image/webp";
        throw ApiException.badRequest("请选择 JPG、PNG 或 WebP 图片");
    }

    private static boolean matches(byte[] data, int offset, int... signature) {
        if (data.length < offset + signature.length) return false;
        for (int i = 0; i < signature.length; i++) {
            if (Byte.toUnsignedInt(data[offset + i]) != signature[i]) return false;
        }
        return true;
    }

    public record Uploaded(String url) {}

    public record Stored(String contentType, byte[] bytes) {}
}
