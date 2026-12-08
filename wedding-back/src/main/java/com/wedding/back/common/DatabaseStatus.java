package com.wedding.back.common;

/**
 * 一次数据库探测的结果。
 *
 * @param up        连接是否可用
 * @param version   数据库产品与版本，例如 "MySQL 8.0.43"；探测失败时为 null
 * @param latencyMs 建立连接并校验的耗时（毫秒）
 * @param error     失败原因（已取最内层异常信息），成功时为 null
 */
public record DatabaseStatus(boolean up, String version, long latencyMs, String error) {
}
