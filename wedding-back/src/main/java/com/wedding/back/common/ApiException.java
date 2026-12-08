package com.wedding.back.common;

import org.springframework.http.HttpStatus;

/**
 * 业务异常：携带 HTTP 状态与业务 code，由 GlobalExceptionHandler 统一转成 ApiResponse。
 *
 * <p>约定：code 与 HTTP 状态码保持一致（400/401/403/404/409），前端可直接按状态码处理。
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final int code;

    public ApiException(HttpStatus status, String message) {
        super(message);
        this.status = status;
        this.code = status.value();
    }

    public HttpStatus status() {
        return status;
    }

    public int code() {
        return code;
    }

    public static ApiException badRequest(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message);
    }

    public static ApiException unauthorized(String message) {
        return new ApiException(HttpStatus.UNAUTHORIZED, message);
    }

    public static ApiException forbidden(String message) {
        return new ApiException(HttpStatus.FORBIDDEN, message);
    }

    public static ApiException notFound(String message) {
        return new ApiException(HttpStatus.NOT_FOUND, message);
    }

    public static ApiException conflict(String message) {
        return new ApiException(HttpStatus.CONFLICT, message);
    }
}
