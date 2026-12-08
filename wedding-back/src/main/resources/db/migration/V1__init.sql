-- V1：基础表结构
-- 由 Flyway 在应用启动时自动执行，执行记录写入 flyway_schema_history。
-- 注意：已执行过的脚本不要再改内容，新增变更请新建 V2__xxx.sql。

CREATE TABLE IF NOT EXISTS t_sys_config
(
    id         BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    cfg_key    VARCHAR(128) NOT NULL COMMENT '配置键',
    cfg_value  VARCHAR(512) NOT NULL COMMENT '配置值',
    remark     VARCHAR(255) DEFAULT NULL COMMENT '备注',
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (id),
    CONSTRAINT uk_sys_config_key UNIQUE (cfg_key)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT = '系统配置表';
