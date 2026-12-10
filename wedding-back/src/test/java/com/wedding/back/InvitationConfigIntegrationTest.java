package com.wedding.back;

import com.wedding.back.account.Account;
import com.wedding.back.account.AccountRepository;
import com.wedding.back.common.ApiException;
import com.wedding.back.domain.DomainDtos;
import com.wedding.back.domain.DomainService;
import com.wedding.back.invitation.InvitationConfig;
import com.wedding.back.invitation.InvitationConfig.Item;
import com.wedding.back.invitation.InvitationConfig.Pose;
import com.wedding.back.invitation.InvitationConfig.Versioned;
import com.wedding.back.invitation.InvitationConfigService;
import com.wedding.back.invitation.InvitationImageService;
import com.wedding.back.invitation.InvitationProfile;
import com.wedding.back.invitation.PublicInvitationController;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;

import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {"spring.flyway.enabled=true", "app.seed.enabled=true", "app.seed.demo=true"})
@ActiveProfiles("test")
class InvitationConfigIntegrationTest {
    @Autowired private InvitationConfigService invitations;
    @Autowired private InvitationImageService images;
    @Autowired private PublicInvitationController publicInvitations;
    @Autowired private DomainService domains;
    @Autowired private AccountRepository accounts;
    @Value("${app.seed.landlord-username}") private String landlordUsername;

    @Test
    void persistsOneOrManyStoriesInOrderAndKeepsDomainsSeparate() {
        Account landlord = accounts.findByUsername(landlordUsername).orElseThrow();
        Account tenant = accounts.findByUsername("couple").orElseThrow();
        long tenantDomain = domains.list(tenant).get(0).id();
        long firstId = createDomain(landlord, "请柬配置组一");
        long secondId = createDomain(landlord, "请柬配置组二");
        try {
            Item first = story("a", "初次见面");
            Item second = story("b", "一起旅行");
            var one = invitations.save(landlord, firstId, firstId, new Versioned(0, config(first)));
            assertThat(invitations.get(landlord, firstId, firstId)).isEqualTo(one);
            assertThat(invitations.get(landlord, secondId, secondId).config().lists()).isEmpty();

            var ordered = invitations.save(landlord, firstId, firstId,
                    new Versioned(one.version(), config(second, first)));
            assertThat(invitations.get(landlord, firstId, firstId).config().lists().get("stories"))
                    .containsExactly(second, first);
            assertThatThrownBy(() -> invitations.save(landlord, firstId, firstId, one))
                    .isInstanceOf(ApiException.class).hasMessageContaining("其他窗口");
            assertThat(invitations.get(landlord, firstId, firstId)).isEqualTo(ordered);

            assertThatThrownBy(() -> invitations.get(landlord, secondId, firstId))
                    .isInstanceOf(ApiException.class).hasMessageContaining("当前域");
            assertThatThrownBy(() -> invitations.get(tenant, firstId, firstId))
                    .isInstanceOf(ApiException.class).hasMessageContaining("没有该域的权限");
            assertThat(invitations.get(tenant, tenantDomain, tenantDomain)).isNotNull();
            assertThatThrownBy(() -> invitations.save(landlord, secondId, secondId,
                    new Versioned(0, config(new Item("incomplete", Map.of("description", "缺照片"))))))
                    .isInstanceOf(ApiException.class).hasMessageContaining("照片和说明");
        } finally {
            domains.delete(landlord, firstId);
            domains.delete(landlord, secondId);
        }
    }

    @Test
    void uploadsImagesAndRejectsCrossDomainReferences() {
        Account landlord = accounts.findByUsername(landlordUsername).orElseThrow();
        long firstId = createDomain(landlord, "上传图片测试组一");
        long secondId = createDomain(landlord, "上传图片测试组二");
        byte[] png = Base64.getDecoder().decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2uoAAAAASUVORK5CYII=");
        try {
            var uploaded = images.upload(landlord, firstId, firstId,
                    new MockMultipartFile("file", "合照.png", "application/octet-stream", png));
            UUID imageId = UUID.fromString(uploaded.url().substring(uploaded.url().lastIndexOf('/') + 1));
            var stored = images.read(landlord, firstId, firstId, imageId);
            assertThat(stored.contentType()).isEqualTo("image/png");
            assertThat(stored.bytes()).isEqualTo(png);
            Item item = new Item("photo", Map.of("image", uploaded.url(), "description", "上传的照片"));
            assertThat(invitations.save(landlord, firstId, firstId, new Versioned(0, config(item)))
                    .config().lists().get("stories")).containsExactly(item);
            assertThatThrownBy(() -> images.read(landlord, secondId, secondId, imageId))
                    .isInstanceOf(ApiException.class).hasMessageContaining("图片不存在");
            assertThatThrownBy(() -> invitations.save(landlord, secondId, secondId, new Versioned(0, config(item))))
                    .isInstanceOf(ApiException.class).hasMessageContaining("不属于当前请柬");
            assertThatThrownBy(() -> images.upload(landlord, firstId, firstId,
                    new MockMultipartFile("file", "invalid.png", "image/png", new byte[]{1, 2, 3})))
                    .isInstanceOf(ApiException.class).hasMessageContaining("JPG、PNG 或 WebP");
        } finally {
            domains.delete(landlord, firstId);
            domains.delete(landlord, secondId);
        }
    }

    @Test
    void publishesOrderedPosesAndOnlyImagesReferencedByTheActiveDomain() {
        Account landlord = accounts.findByUsername(landlordUsername).orElseThrow();
        long id = createDomain(landlord, "角色动作发布");
        String key = domains.get(landlord, null, id).domainKey();
        byte[] bytes = Base64.getDecoder().decode(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2uoAAAAASUVORK5CYII=");
        var upload = new MockMultipartFile("file", "动作.png", "image/png", bytes);
        try {
            var old = images.upload(landlord, id, id, upload);
            var current = images.upload(landlord, id, id, upload);
            UUID oldId = UUID.fromString(old.url().substring(old.url().lastIndexOf('/') + 1));
            UUID currentId = UUID.fromString(current.url().substring(current.url().lastIndexOf('/') + 1));
            var character = new Item("cat", Map.of("name", "小猫", "frontImage", old.url()),
                    List.of(new Pose("two", current.url(), "你好"), new Pose("one", "/local/first.webp", "")));
            invitations.save(landlord, id, id, new Versioned(0,
                    new InvitationConfig(Map.of("basics", Map.of("adminNote", "内部文字")),
                            Map.of("characters", List.of(character)))));

            var config = publicInvitations.get(key).getBody().data().config();
            var visible = config.lists().get("characters").getFirst();
            assertThat(visible.poses()).extracting(Pose::id).containsExactly("two", "one");
            assertThat(visible.poses().getFirst().image()).isEqualTo("/api/public/invitations/" + key + "/images/" + currentId);
            assertThat(visible.fields()).containsOnlyKeys("name");
            assertThat(config.sections().get("basics")).isEmpty();
            assertThat(publicInvitations.image(key, currentId).getBody()).isEqualTo(bytes);
            assertThatThrownBy(() -> publicInvitations.image(key, oldId)).isInstanceOf(ApiException.class);
            domains.update(landlord, null, id, new DomainDtos.Update(null, null, null, null, null, null, "SUSPENDED"));
            assertThatThrownBy(() -> publicInvitations.get(key)).isInstanceOf(ApiException.class);
            assertThatThrownBy(() -> publicInvitations.image(key, currentId)).isInstanceOf(ApiException.class);
        } finally {
            domains.delete(landlord, id);
        }
    }

    @Test
    void savesMultipleProfilesAndOnlyPublishesTheSelectedOne() {
        Account landlord = accounts.findByUsername(landlordUsername).orElseThrow();
        long domainId = createDomain(landlord, "多份请柬");
        long otherDomain = createDomain(landlord, "其他域");
        String key = domains.get(landlord, null, domainId).domainKey();
        try {
            Item firstStory = story("first", "第一份");
            Item secondStory = story("second", "第二份");
            invitations.save(landlord, domainId, domainId, new Versioned(0, config(firstStory)));
            var original = invitations.list(landlord, domainId, domainId).getFirst();
            var draft = invitations.create(landlord, domainId, domainId, "备用请柬");
            var spare = invitations.create(landlord, domainId, domainId, "空白请柬");
            assertThat(invitations.list(landlord, domainId, domainId))
                    .extracting(InvitationProfile.Summary::id).containsExactly(original.id(), spare.id(), draft.id());

            var change = new InvitationProfile.Change("备用请柬改名", draft.version(), config(secondStory));
            var saved = invitations.saveProfile(landlord, domainId, domainId, draft.id(), change);
            assertThat(saved.name()).isEqualTo("备用请柬改名");
            assertThatThrownBy(() -> invitations.saveProfile(landlord, domainId, domainId, draft.id(), change))
                    .isInstanceOf(ApiException.class).hasMessageContaining("其他窗口");
            assertThatThrownBy(() -> invitations.publish(landlord, otherDomain, otherDomain, draft.id()))
                    .isInstanceOf(ApiException.class).hasMessageContaining("不存在");
            assertThat(publishedStories(key)).containsExactly(firstStory);

            invitations.publish(landlord, domainId, domainId, draft.id());
            assertThat(publishedStories(key)).containsExactly(secondStory);
            assertThat(invitations.list(landlord, domainId, domainId).stream().filter(InvitationProfile.Summary::published))
                    .extracting(InvitationProfile.Summary::id).containsExactly(draft.id());
            assertThat(invitations.detail(landlord, domainId, domainId, original.id()).config().lists().get("stories"))
                    .containsExactly(firstStory);
            invitations.delete(landlord, domainId, domainId, spare.id());
            assertThat(publishedStories(key)).containsExactly(secondStory);
        } finally {
            domains.delete(landlord, domainId);
            domains.delete(landlord, otherDomain);
        }
    }

    private List<Item> publishedStories(String key) {
        return publicInvitations.get(key).getBody().data().config().lists().get("stories");
    }

    private long createDomain(Account landlord, String name) {
        return domains.create(landlord, new DomainDtos.Create(
                name, null, null, null, null, null, null, false, null, null, null)).id();
    }

    private static Item story(String id, String description) {
        return new Item(id, Map.of("image", "https://example.com/" + id + ".webp", "description", description));
    }

    private static InvitationConfig config(Item... stories) {
        return new InvitationConfig(Map.of("story", Map.of("enabled", true)), Map.of("stories", List.of(stories)));
    }
}
