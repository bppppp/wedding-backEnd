package com.wedding.back.invitation;

import com.wedding.back.common.ApiException;
import com.wedding.back.common.ApiResponse;
import com.wedding.back.domain.Domain;
import com.wedding.back.domain.DomainRepository;
import org.springframework.http.CacheControl;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/public/invitations/{domainKey}")
public class PublicInvitationController {
    private static final Set<String> ART = Set.of("cloud-low.webp", "cloud-high.webp", "windmill-rotor.webp",
            "foreground-envelope.webp", "chat-divider.webp", "bg-clean.webp", "paper-grain.webp",
            "story-card-frame.webp", "story-flyleaf.webp", "wedding-letterpress.woff2");
    private static final Set<String> OPTIONAL_SECTIONS = Set.of("story", "post", "chat", "back");
    private static final Map<String, Set<String>> SECTION_TEXT = Map.of(
            "basics", Set.of("groomDisplayName", "brideDisplayName", "checkInTime", "ceremonyTime",
                    "timeZone", "address", "mapUrl", "arrivalNote", "pageTitle", "shareTitle", "shareDescription"),
            "cover", Set.of("title", "button", "hint", "stampText", "stampHint", "windHint", "coupleLine", "coupleReturn", "reply"),
            "story", Set.of("title", "hint"), "post", Set.of("title", "hint"),
            "chat", Set.of("title", "handoff"),
            "letter", Set.of("envelopeTitle", "openingHint", "imprint", "liningColor", "title", "salutation",
                    "groomSignature", "brideSignature", "signOff"),
            "back", Set.of("button", "title", "thanks", "secondLanguage"));
    private static final Map<String, Set<String>> LIST_TEXT = Map.of(
            "characters", Set.of("role", "name", "frontLine", "flipLine"),
            "stories", Set.of("title", "description", "date", "location", "alt"),
            "cities", Set.of("name", "title", "description"),
            "greetings", Set.of("text"), "replies", Set.of("question", "answer"), "paragraphs", Set.of("text"));
    private static final Map<String, String> LIST_SECTIONS = Map.of(
            "characters", "cover", "stories", "story", "cities", "post",
            "greetings", "chat", "replies", "chat", "paragraphs", "letter");

    private final DomainRepository domains;
    private final InvitationConfigService invitations;
    private final InvitationImageService images;

    public PublicInvitationController(DomainRepository domains, InvitationConfigService invitations,
                                      InvitationImageService images) {
        this.domains = domains;
        this.invitations = invitations;
        this.images = images;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Published>> get(@PathVariable String domainKey) {
        Domain domain = activeDomain(domainKey);
        InvitationConfig config = project(domain, new HashSet<>());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(
                new Published(domain.groomName(), domain.brideName(), domain.weddingDate(), domain.venue(), config,
                        "/api/public/invitations/" + domain.domainKey() + "/art/")));
    }

    @GetMapping("/art/{file}")
    public ResponseEntity<ClassPathResource> art(@PathVariable String domainKey, @PathVariable String file) {
        if (!ART.contains(file)) throw ApiException.notFound("素材不存在");
        activeDomain(domainKey);
        String type = file.endsWith(".woff2") ? "font/woff2" : "image/webp";
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(type))
                .cacheControl(CacheControl.maxAge(java.time.Duration.ofHours(1)).cachePrivate())
                .body(new ClassPathResource("invitation-art/" + file));
    }

    @GetMapping("/images/{imageId}")
    public ResponseEntity<byte[]> image(@PathVariable String domainKey, @PathVariable UUID imageId) {
        Domain domain = activeDomain(domainKey);
        Set<String> publishedImages = new HashSet<>();
        project(domain, publishedImages);
        if (!publishedImages.contains("/api/public/invitations/" + domain.domainKey() + "/images/" + imageId)) {
            throw ApiException.notFound("图片不存在");
        }
        var image = images.stored(domain.id(), imageId);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(image.contentType()))
                .cacheControl(CacheControl.noStore()).header("X-Content-Type-Options", "nosniff").body(image.bytes());
    }

    private Domain activeDomain(String key) {
        return domains.findByKey(key).filter(Domain::isActive)
                .orElseThrow(() -> ApiException.notFound("请柬不存在"));
    }

    private InvitationConfig project(Domain domain, Set<String> publishedImages) {
        InvitationConfig source = invitations.stored(domain.id()).config();
        Map<String, Map<String, Object>> sections = new LinkedHashMap<>();
        source.sections().forEach((section, values) -> {
            Map<String, Object> fields = new LinkedHashMap<>();
            if (OPTIONAL_SECTIONS.contains(section) && Boolean.FALSE.equals(values.get("enabled"))) {
                fields.put("enabled", false);
            } else {
                if (section.equals("cover") && values.get("illustrated") instanceof Boolean illustrated) {
                    fields.put("illustrated", illustrated);
                }
                if (section.equals("basics") && values.get("showVenue") instanceof Boolean showVenue) {
                    fields.put("showVenue", showVenue);
                }
                SECTION_TEXT.getOrDefault(section, Set.of()).forEach(key -> {
                    if (values.get(key) instanceof String value) fields.put(key, value);
                });
                InvitationConfigService.SECTION_IMAGES.getOrDefault(section, Set.of()).forEach(key -> {
                    if (values.get(key) instanceof String value) fields.put(key, publishImage(domain, value, publishedImages));
                });
            }
            sections.put(section, fields);
        });
        Map<String, List<InvitationConfig.Item>> lists = new LinkedHashMap<>();
        source.lists().forEach((list, entries) -> {
            if (Boolean.FALSE.equals(sections.getOrDefault(LIST_SECTIONS.getOrDefault(list, ""), Map.of()).get("enabled"))) return;
            lists.put(list, entries.stream().map(item -> {
                Map<String, String> fields = new LinkedHashMap<>();
                LIST_TEXT.getOrDefault(list, Set.of()).forEach(key -> {
                    if (item.fields().containsKey(key)) fields.put(key, item.fields().get(key));
                });
                InvitationConfigService.LIST_IMAGES.getOrDefault(list, Set.of()).forEach(key -> {
                    if (item.poses() != null && ("frontImage".equals(key) || "flipImage".equals(key))) return;
                    if (item.fields().containsKey(key)) {
                        fields.put(key, publishImage(domain, item.fields().get(key), publishedImages));
                    }
                });
                var poses = item.poses() == null ? null : item.poses().stream()
                        .map(pose -> new InvitationConfig.Pose(pose.id(), publishImage(domain, pose.image(), publishedImages), pose.line()))
                        .toList();
                return new InvitationConfig.Item(item.id(), fields, poses);
            }).toList());
        });
        return new InvitationConfig(sections, lists);
    }

    private String publishImage(Domain domain, String value, Set<String> publishedImages) {
        String address = value.strip();
        if (!InvitationConfigService.isImageAddress(address)) return "";
        String reference = images.publicReference(domain.id(), domain.domainKey(), address);
        if (!reference.equals(address) && !reference.isEmpty()) publishedImages.add(reference);
        return reference;
    }

    public record Published(String groomName, String brideName, LocalDate weddingDate, String venue,
                            InvitationConfig config, String artBase) {}
}
