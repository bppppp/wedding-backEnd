package com.wedding.back.guest;

import java.time.LocalDateTime;

/**
 * 宾客白名单对外视图。
 */
public record GuestView(long id,
                        long domainId,
                        String name,
                        String phone,
                        String remark,
                        LocalDateTime createdAt,
                        LocalDateTime updatedAt) {

    public static GuestView of(Guest guest) {
        return new GuestView(guest.id(), guest.domainId(), guest.name(), guest.phone(), guest.remark(),
                guest.createdAt(), guest.updatedAt());
    }
}
