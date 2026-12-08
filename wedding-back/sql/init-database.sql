-- 在服务器上以 root 执行：sudo mysql < sql/init-database.sql
-- 执行前把下面的 CHANGE_ME 换成强密码（16 位以上，含大小写/数字/符号），
-- 并与 /opt/wedding-back/.env 里的 DB_PASSWORD 保持一致。

CREATE DATABASE IF NOT EXISTS `wedding_back`
    DEFAULT CHARACTER SET utf8mb4
    COLLATE utf8mb4_0900_ai_ci;

-- 应用跑在服务器上：走 127.0.0.1
CREATE USER IF NOT EXISTS 'wedding'@'127.0.0.1' IDENTIFIED BY 'CHANGE_ME';
-- 本地开发走 SSH 隧道时，MySQL 看到的来源也是本机
CREATE USER IF NOT EXISTS 'wedding'@'localhost' IDENTIFIED BY 'CHANGE_ME';

-- 最小权限：只给业务库的增删改查 + Flyway 建表所需 DDL
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES
    ON `wedding_back`.* TO 'wedding'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES
    ON `wedding_back`.* TO 'wedding'@'localhost';

FLUSH PRIVILEGES;

-- 仅当确实需要从公网直接连库调试时才启用下面两行（同时要在安全组放行 3306）。
-- 更安全的做法是 SSH 隧道，见 README「本地怎么连服务器上的 MySQL」。
-- CREATE USER IF NOT EXISTS 'wedding'@'%' IDENTIFIED BY 'CHANGE_ME';
-- GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON `wedding_back`.* TO 'wedding'@'%';

-- 验证
-- SHOW GRANTS FOR 'wedding'@'127.0.0.1';
