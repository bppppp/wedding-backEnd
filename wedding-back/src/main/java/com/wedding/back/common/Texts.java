package com.wedding.back.common;

/**
 * 文本入参的通用校验：空值、去空格、长度。
 */
public final class Texts {

    private Texts() {
    }

    public static String require(String value, String label) {
        if (value == null || value.isBlank()) {
            throw ApiException.badRequest(label + "不能为空");
        }
        return value.trim();
    }

    public static String require(String value, String label, int maxLength) {
        String trimmed = require(value, label);
        if (trimmed.length() > maxLength) {
            throw ApiException.badRequest(label + "不能超过 " + maxLength + " 个字符");
        }
        return trimmed;
    }

    public static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    /** null 表示「不变」，空字符串表示「清空」。 */
    public static String nullIfEmpty(String value) {
        return value == null ? null : (value.trim().isEmpty() ? "" : value.trim());
    }
}
