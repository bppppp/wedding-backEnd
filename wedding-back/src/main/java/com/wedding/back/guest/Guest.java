package com.wedding.back.guest;

import java.time.LocalDateTime;

/**
 * 域下的宾客白名单条目：姓名在域内唯一，作为白名单的 key。
 */
public record Guest(long id,
                    long domainId,
                    String name,
                    String phone,
                    String remark,
                    LocalDateTime createdAt,
                    LocalDateTime updatedAt) {
}
