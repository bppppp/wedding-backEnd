CREATE TABLE IF NOT EXISTS t_invitation_config (
    domain_id      BIGINT NOT NULL PRIMARY KEY,
    config_json    TEXT   NOT NULL,
    version        BIGINT NOT NULL,
    CONSTRAINT fk_invitation_config_domain
        FOREIGN KEY (domain_id) REFERENCES t_domain (id) ON DELETE CASCADE
);
