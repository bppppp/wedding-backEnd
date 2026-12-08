package com.wedding.back.common;

import java.util.List;

/**
 * 分页返回：items 当前页数据，total 总条数，page/size 回显请求参数。
 */
public record PageResult<T>(List<T> items, long total, int page, int size) {

    public static <T> PageResult<T> of(List<T> items, long total, int page, int size) {
        return new PageResult<>(items, total, page, size);
    }
}
