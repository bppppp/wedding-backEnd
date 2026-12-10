CREATE TABLE IF NOT EXISTS t_invitation_image (
    domain_id     BIGINT       NOT NULL,
    image_id      VARCHAR(36)  NOT NULL,
    content_type  VARCHAR(32)  NOT NULL,
    image_data    MEDIUMBLOB   NOT NULL,
    PRIMARY KEY (domain_id, image_id),
    CONSTRAINT fk_invitation_image_domain
        FOREIGN KEY (domain_id) REFERENCES t_domain (id) ON DELETE CASCADE
);
