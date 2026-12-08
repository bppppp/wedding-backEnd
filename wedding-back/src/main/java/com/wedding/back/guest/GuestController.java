package com.wedding.back.guest;

import com.wedding.back.auth.AuthContext;
import com.wedding.back.common.ApiResponse;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 域内宾客白名单接口。
 *
 * <p>只有房东或获得该域授权的账号可以访问，校验在 GuestService 里统一做。
 */
@RestController
@RequestMapping("/api/domains/{domainId}/guests")
public class GuestController {

    private final GuestService guestService;

    public GuestController(GuestService guestService) {
        this.guestService = guestService;
    }

    @GetMapping
    public ApiResponse<List<GuestView>> list(@PathVariable long domainId) {
        return ApiResponse.ok(guestService.list(AuthContext.requireAccount(),
                AuthContext.activeDomainId(), domainId));
    }

    @PostMapping
    public ApiResponse<GuestView> create(@PathVariable long domainId,
                                         @RequestBody GuestDtos.Create request) {
        return ApiResponse.ok(guestService.create(AuthContext.requireAccount(),
                AuthContext.activeDomainId(), domainId, request));
    }

    @PutMapping("/{guestId}")
    public ApiResponse<GuestView> update(@PathVariable long domainId,
                                         @PathVariable long guestId,
                                         @RequestBody GuestDtos.Update request) {
        return ApiResponse.ok(guestService.update(AuthContext.requireAccount(),
                AuthContext.activeDomainId(), domainId, guestId, request));
    }

    @DeleteMapping("/{guestId}")
    public ApiResponse<Void> delete(@PathVariable long domainId, @PathVariable long guestId) {
        guestService.delete(AuthContext.requireAccount(), AuthContext.activeDomainId(), domainId, guestId);
        return ApiResponse.ok(null);
    }
}
