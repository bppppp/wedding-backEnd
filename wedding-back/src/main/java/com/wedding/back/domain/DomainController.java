package com.wedding.back.domain;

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
 * 域（组会）接口：房东创建/管理全部域，租户只能看到并修改自己有权访问的域。
 */
@RestController
@RequestMapping("/api/domains")
public class DomainController {

    private final DomainService domainService;

    public DomainController(DomainService domainService) {
        this.domainService = domainService;
    }

    @GetMapping
    public ApiResponse<List<DomainView>> list() {
        return ApiResponse.ok(domainService.list(AuthContext.requireAccount()));
    }

    @GetMapping("/{id}")
    public ApiResponse<DomainView> detail(@PathVariable long id) {
        return ApiResponse.ok(domainService.get(AuthContext.requireAccount(), AuthContext.activeDomainId(), id));
    }

    @PostMapping
    public ApiResponse<DomainView> create(@RequestBody DomainDtos.Create request) {
        return ApiResponse.ok(domainService.create(AuthContext.requireAccount(), request));
    }

    @PutMapping("/{id}")
    public ApiResponse<DomainView> update(@PathVariable long id, @RequestBody DomainDtos.Update request) {
        return ApiResponse.ok(domainService.update(AuthContext.requireAccount(),
                AuthContext.activeDomainId(), id, request));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable long id) {
        domainService.delete(AuthContext.requireAccount(), id);
        return ApiResponse.ok(null);
    }
}
