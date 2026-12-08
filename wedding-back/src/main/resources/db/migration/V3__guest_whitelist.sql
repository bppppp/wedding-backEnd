-- V3：域下的宾客白名单
-- 一个域维护一份被邀请人员名单，姓名（guest_name）在域内唯一，作为白名单的 key。
-- 注意：已执行过的脚本不要再改内容，新增变更请新建 V4__xxx.sql。

CREATE TABLE IF NOT EXISTS t_guest_whitelist
(
    id         BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    domain_id  BIGINT       NOT NULL COMMENT '所属域',
    guest_name VARCHAR(64)  NOT NULL COMMENT '宾客姓名（域内唯一）',
    phone      VARCHAR(32)  DEFAULT NULL COMMENT '手机号',
    remark     VARCHAR(255) DEFAULT NULL COMMENT '备注',
    created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (id),
    CONSTRAINT uk_guest_domain_name UNIQUE (domain_id, guest_name)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT = '域宾客白名单';

CREATE INDEX idx_guest_domain ON t_guest_whitelist (domain_id);
