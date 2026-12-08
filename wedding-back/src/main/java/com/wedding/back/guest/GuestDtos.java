package com.wedding.back.guest;

/**
 * 宾客白名单接口的请求体。姓名必填且在同一域内唯一。
 */
public final class GuestDtos {

    public record Create(String name, String phone, String remark) {
    }

    public record Update(String name, String phone, String remark) {
    }

    private GuestDtos() {
    }
}
