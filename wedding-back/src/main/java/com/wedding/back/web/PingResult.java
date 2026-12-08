package com.wedding.back.web;

import com.wedding.back.common.DatabaseStatus;

import java.time.OffsetDateTime;

/**
 * /api/ping 的返回内容：应用身份 + 数据库状态。
 *
 * @param app        应用名（spring.application.name）
 * @param profile    当前激活的 profile
 * @param serverTime 服务器时间（带时区偏移）
 * @param database   数据库探测结果
 */
public record PingResult(String app, String profile, OffsetDateTime serverTime, DatabaseStatus database) {
}
