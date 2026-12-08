package com.wedding.back.account;

import com.wedding.back.auth.AuthContext;
import com.wedding.back.common.ApiResponse;
import com.wedding.back.common.PageResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 账号管理接口（仅房东可用）：创建账号时可指定有效域。
 */
@RestController
@RequestMapping("/api/accounts")
public class AccountController {

    private final AccountService accountService;

    public AccountController(AccountService accountService) {
        this.accountService = accountService;
    }

    @GetMapping
    public ApiResponse<PageResult<AccountView>> list(@RequestParam(required = false) String keyword,
                                                     @RequestParam(required = false) String role,
                                                     @RequestParam(required = false) String status,
                                                     @RequestParam(defaultValue = "1") int page,
                                                     @RequestParam(defaultValue = "10") int size) {
        return ApiResponse.ok(accountService.search(AuthContext.requireAccount(), keyword, role, status, page, size));
    }

    @GetMapping("/{id}")
    public ApiResponse<AccountView> detail(@PathVariable long id) {
        return ApiResponse.ok(accountService.get(AuthContext.requireAccount(), id));
    }

    @PostMapping
    public ApiResponse<AccountView> create(@RequestBody AccountDtos.Create request) {
        return ApiResponse.ok(accountService.create(AuthContext.requireAccount(), request));
    }

    @PutMapping("/{id}")
    public ApiResponse<AccountView> update(@PathVariable long id, @RequestBody AccountDtos.Update request) {
        return ApiResponse.ok(accountService.update(AuthContext.requireAccount(), id, request));
    }

    @PutMapping("/{id}/password")
    public ApiResponse<Void> resetPassword(@PathVariable long id,
                                           @RequestBody AccountDtos.ResetPassword request) {
        accountService.resetPassword(AuthContext.requireAccount(), id,
                request == null ? null : request.password());
        return ApiResponse.ok(null);
    }

    @PutMapping("/{id}/status")
    public ApiResponse<Void> updateStatus(@PathVariable long id,
                                          @RequestBody AccountDtos.StatusUpdate request) {
        accountService.updateStatus(AuthContext.requireAccount(), id,
                request == null ? null : request.status());
        return ApiResponse.ok(null);
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable long id) {
        accountService.delete(AuthContext.requireAccount(), id);
        return ApiResponse.ok(null);
    }
}
