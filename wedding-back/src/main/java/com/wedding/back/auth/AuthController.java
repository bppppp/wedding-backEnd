package com.wedding.back.auth;

import com.wedding.back.common.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 认证接口：登录、当前会话（含可切换的域）、退出、修改密码。
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public ApiResponse<AuthDtos.LoginResult> login(@RequestBody AuthDtos.LoginRequest request) {
        return ApiResponse.ok(authService.login(request));
    }

    @GetMapping("/me")
    public ApiResponse<AuthDtos.SessionView> me() {
        return ApiResponse.ok(authService.session(AuthContext.requireAccount(), AuthContext.activeDomainId()));
    }

    @PostMapping("/logout")
    public ApiResponse<Void> logout() {
        // 凭证是无状态签名，退出由前端丢弃 token 完成
        return ApiResponse.ok(null);
    }

    @PutMapping("/password")
    public ApiResponse<Void> changePassword(@RequestBody AuthDtos.ChangePasswordRequest request) {
        authService.changePassword(AuthContext.requireAccount(),
                request == null ? null : request.oldPassword(),
                request == null ? null : request.newPassword());
        return ApiResponse.ok(null);
    }
}
