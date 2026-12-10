CREATE TABLE t_invitation_profile (
    id              BIGINT       NOT NULL AUTO_INCREMENT,
    domain_id       BIGINT       NOT NULL,
    name            VARCHAR(80)  NOT NULL,
    config_json     TEXT         NOT NULL,
    version         BIGINT       NOT NULL,
    published_slot  TINYINT      NULL,
    legacy_write    BOOLEAN      NOT NULL DEFAULT FALSE,
    updated_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT uq_invitation_profile_published UNIQUE (domain_id, published_slot),
    CONSTRAINT fk_invitation_profile_domain
        FOREIGN KEY (domain_id) REFERENCES t_domain (id) ON DELETE CASCADE
);

INSERT INTO t_invitation_profile (domain_id, name, config_json, version, published_slot, legacy_write)
SELECT domain_id, '默认请柬', config_json, version, 1, TRUE FROM t_invitation_config;
