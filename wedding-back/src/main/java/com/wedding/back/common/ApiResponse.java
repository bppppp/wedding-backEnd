package com.wedding.back.common;

/**
 * 统一返回体：{"code":0,"message":"ok","data":{...}}
 *
 * <p>约定：code=0 表示成功；非 0 时 message 是给人看的原因，HTTP 状态码另外表达语义。
 */
public record ApiResponse<T>(int code, String message, T data) {

    public static final int CODE_OK = 0;

    public static <T> ApiResponse<T> ok(T data) {
        return new ApiResponse<>(CODE_OK, "ok", data);
    }

    public static <T> ApiResponse<T> fail(int code, String message) {
        return new ApiResponse<>(code, message, null);
    }

    public static <T> ApiResponse<T> fail(int code, String message, T data) {
        return new ApiResponse<>(code, message, data);
    }
}
