package com.wedding.back.invitation;

import com.wedding.back.auth.AuthContext;
import com.wedding.back.common.ApiResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/domains/{domainId}/invitation")
public class InvitationConfigController {
    private final InvitationConfigService service;
    private final InvitationImageService images;

    public InvitationConfigController(InvitationConfigService service, InvitationImageService images) {
        this.service = service;
        this.images = images;
    }

    @GetMapping
    public ApiResponse<InvitationConfig.Versioned> get(@PathVariable long domainId) {
        return ApiResponse.ok(service.get(AuthContext.requireAccount(), AuthContext.activeDomainId(), domainId));
    }

    @PutMapping
    public ApiResponse<InvitationConfig.Versioned> save(@PathVariable long domainId,
                                                        @RequestBody InvitationConfig.Versioned request) {
        return ApiResponse.ok(service.save(AuthContext.requireAccount(), AuthContext.activeDomainId(), domainId, request));
    }

    @GetMapping("/profiles")
    public ApiResponse<List<InvitationProfile.Summary>> list(@PathVariable long domainId) {
        return ApiResponse.ok(service.list(AuthContext.requireAccount(), AuthContext.activeDomainId(), domainId));
    }

    @PostMapping("/profiles")
    public ApiResponse<InvitationProfile.Summary> create(@PathVariable long domainId,
                                                        @RequestBody InvitationProfile.Create request) {
        return ApiResponse.ok(service.create(AuthContext.requireAccount(), AuthContext.activeDomainId(), domainId, request.name()));
    }

    @GetMapping("/profiles/{profileId}")
    public ApiResponse<InvitationProfile> detail(@PathVariable long domainId, @PathVariable long profileId) {
        return ApiResponse.ok(service.detail(AuthContext.requireAccount(), AuthContext.activeDomainId(), domainId, profileId));
    }

    @PutMapping("/profiles/{profileId}")
    public ApiResponse<InvitationProfile.Summary> saveProfile(@PathVariable long domainId, @PathVariable long profileId,
                                                             @RequestBody InvitationProfile.Change request) {
        return ApiResponse.ok(service.saveProfile(AuthContext.requireAccount(), AuthContext.activeDomainId(), domainId,
                profileId, request));
    }

    @PutMapping("/profiles/{profileId}/published")
    public ApiResponse<InvitationProfile.Summary> publish(@PathVariable long domainId, @PathVariable long profileId) {
        return ApiResponse.ok(service.publish(AuthContext.requireAccount(), AuthContext.activeDomainId(), domainId, profileId));
    }

    @DeleteMapping("/profiles/{profileId}")
    public ApiResponse<Void> delete(@PathVariable long domainId, @PathVariable long profileId) {
        service.delete(AuthContext.requireAccount(), AuthContext.activeDomainId(), domainId, profileId);
        return ApiResponse.ok(null);
    }

    @PostMapping(path = "/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<InvitationImageService.Uploaded> upload(@PathVariable long domainId,
                                                               @RequestParam("file") MultipartFile file) {
        return ApiResponse.ok(images.upload(AuthContext.requireAccount(), AuthContext.activeDomainId(), domainId, file));
    }

    @GetMapping("/images/{imageId}")
    public ResponseEntity<byte[]> readImage(@PathVariable long domainId, @PathVariable UUID imageId) {
        var image = images.read(AuthContext.requireAccount(), AuthContext.activeDomainId(), domainId, imageId);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(image.contentType()))
                .cacheControl(CacheControl.noStore().cachePrivate())
                .header("X-Content-Type-Options", "nosniff")
                .body(image.bytes());
    }
}
