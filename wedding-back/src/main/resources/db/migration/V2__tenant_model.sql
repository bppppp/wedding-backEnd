-- V2：房东 / 租户（域）模型
-- 一条记录 = 一个「组会」= 一个域；一对新人（租户）在创建组会时开通账号，进入自己的域做配置。
-- 注意：已执行过的脚本不要再改内容，新增变更请新建 V3__xxx.sql。

CREATE TABLE IF NOT EXISTS t_domain
(
    id           BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    domain_key   VARCHAR(64)  NOT NULL COMMENT '域标识，全局唯一，用于切域与展示',
    name         VARCHAR(128) NOT NULL COMMENT '组会名称',
    groom_name   VARCHAR(64)  DEFAULT NULL COMMENT '新郎',
    bride_name   VARCHAR(64)  DEFAULT NULL COMMENT '新娘',
    wedding_date DATE         DEFAULT NULL COMMENT '婚期',
    venue        VARCHAR(255) DEFAULT NULL COMMENT '场地',
    status       VARCHAR(16)  NOT NULL DEFAULT 'ACTIVE' COMMENT '状态：ACTIVE 正常 / SUSPENDED 停用',
    remark       VARCHAR(255) DEFAULT NULL COMMENT '备注',
    created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (id),
    CONSTRAINT uk_domain_key UNIQUE (domain_key)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT = '域（组会）表';

CREATE TABLE IF NOT EXISTS t_account
(
    id            BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
    username      VARCHAR(64)  NOT NULL COMMENT '登录名',
    password_hash VARCHAR(255) NOT NULL COMMENT 'PBKDF2 密码摘要',
    display_name  VARCHAR(64)  DEFAULT NULL COMMENT '显示名称',
    role          VARCHAR(16)  NOT NULL COMMENT '角色：LANDLORD 房东（超级账号）/ TENANT 租户（新人）',
    status        VARCHAR(16)  NOT NULL DEFAULT 'ACTIVE' COMMENT '状态：ACTIVE 正常 / DISABLED 停用',
    last_login_at DATETIME     DEFAULT NULL COMMENT '最近登录时间',
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
    updated_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '更新时间',
    PRIMARY KEY (id),
    CONSTRAINT uk_account_username UNIQUE (username)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT = '账号表';

CREATE TABLE IF NOT EXISTS t_account_domain
(
    id         BIGINT   NOT NULL AUTO_INCREMENT COMMENT '主键',
    account_id BIGINT   NOT NULL COMMENT '账号 ID',
    domain_id  BIGINT   NOT NULL COMMENT '域 ID',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '授权时间',
    PRIMARY KEY (id),
    CONSTRAINT uk_account_domain UNIQUE (account_id, domain_id)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci COMMENT = '账号有效域（授权关系）';

CREATE INDEX idx_account_domain_account ON t_account_domain (account_id);
CREATE INDEX idx_account_domain_domain ON t_account_domain (domain_id);
