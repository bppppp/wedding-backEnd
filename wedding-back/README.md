# wedding-back

基于 Spring Boot 的 Java 后台服务骨架，连接阿里云轻量应用服务器（`47.117.19.78`，Ubuntu 24.04，2C2G）上的 MySQL 8，并最终运行在同一台服务器上。

当前状态：**后台可运行，已连通真实 MySQL，并落地房东 / 租户 / 域模型**。服务器为 MySQL 8.0.46，服务从本机连公网库跑通：`/api/ping` 返回 `MySQL 8.0.46`，Flyway 自动执行 V1–V3，`mvn test` 20 个测试通过。配套前端在 [`../wedding-console`](../wedding-console)。

---

## 技术栈

| 组件 | 版本 | 说明 |
| --- | --- | --- |
| JDK | 21 | 本地与服务器一致 |
| Spring Boot | 4.1.3 | 当前稳定线，Spring Framework 7 |
| Web | spring-boot-starter-webmvc | 内嵌 Tomcat 11 |
| 数据访问 | spring-boot-starter-jdbc + HikariCP | 先不引 ORM，后续可换 |
| 数据库 | MySQL 8 + mysql-connector-j | 由 Spring Boot BOM 管版本 |
| 建表迁移 | flyway 12 | 用 `spring-boot-starter-flyway`（Boot 4 必需），启动时自动执行 `db/migration` |
| 运维端点 | Actuator | `/actuator/health` |
| 构建 | Maven 3.9 | 产物 `target/wedding-back.jar` |

> Spring Boot 4 把 web starter 从 `spring-boot-starter-web` 改名为 `spring-boot-starter-webmvc`，照旧写 `web` 会解析不到依赖。

## 目录结构

```
wedding-back/
├── pom.xml
├── .env.example                      # 配置模板，复制成 .env 使用
├── src/main/java/com/wedding/back/
│   ├── WeddingBackApplication.java   # 启动类
│   ├── account/                      # 账号：实体、仓库、服务、账号管理接口
│   ├── auth/                         # 登录、PBKDF2 密码、签名 token、请求拦截
│   ├── bootstrap/DataInitializer.java# 首次启动：房东账号 + 演示域
│   ├── config/WebConfig.java         # 拦截器范围 + 本地跨域
│   ├── dashboard/                    # 概览统计
│   ├── domain/                       # 域（组会）：可见性、授权校验、CRUD
│   ├── guest/                        # 域内宾客白名单：姓名域内唯一
│   ├── common/                       # 统一返回体、异常、分页、参数校验
│   └── web/                          # PingController
├── src/main/resources/
│   ├── application.yml               # 公共配置，全部走环境变量
│   ├── application-local.yml         # 本地开发，自动导入 .env
│   ├── application-prod.yml          # 服务器运行
│   └── db/migration/
│       ├── V1__init.sql              # t_sys_config
│       ├── V2__tenant_model.sql      # 域 / 账号 / 账号-域授权
│       └── V3__guest_whitelist.sql   # 域宾客白名单
├── src/test/java/...                 # 20 个测试（密码、token、模型、白名单、概览、ping）
├── sql/init-database.sql             # 服务器上建库建用户
└── deploy/
    ├── bootstrap-server.sh           # 服务器首次初始化
    ├── wedding-back.service          # systemd 服务
    ├── deploy.ps1                    # 本地一键发版
    └── mysql-2g-tuning.cnf           # MySQL 2G 调优
```

---

## 后台模型：房东 / 租户 / 域

| 概念 | 表 | 说明 |
| --- | --- | --- |
| 房东 | `t_account.role = LANDLORD` | 超级账号，天然拥有所有域，可管理账号与域 |
| 租户 | `t_account.role = TENANT` | 一对新人，只能访问被授权的域 |
| 域 | `t_domain` | 一个组会 = 一个域 = 一对新人的独立空间；`domain_key` 全局唯一 |
| 有效域 | `t_account_domain` | 账号 → 域的授权关系；租户至少一个，房东不需要 |
| 宾客白名单 | `t_guest_whitelist` | 每个域一份受邀宾客名单；姓名（`guest_name`）域内唯一，作为名单的 key |

规则：

- **房东域**是会话概念，不是一条 `t_domain` 记录：房东未指定具体域时 `/api/auth/me` 返回 `activeDomainId = null`，前端进入管理空间；切到某个租户域后，菜单与概览都按该域视角返回，概览不暴露全局账号数。
- 新建组会即开域；创建时可选「同时为这对新人开通账号」，一步完成开域 + 授权。
- 账号只能在有效域内操作：`DomainAccessService` 对每个域接口校验授权，越权返回 403。
- **域数据按当前域隔离**：`GET/PUT /api/domains/{id}`、宾客白名单、概览都要求 `{id}` 与 `X-Domain-Id` 一致；即使账号被授权多个域，也必须先切换才能读。租户拿到的域列表只含切换所需的名字/标识，婚期、场地等详情要先切到该域再取。
- **管理操作只属于房东域**：建域/删域、账号管理在请求带 `X-Domain-Id`（即身处租户域）时返回 403，必须先切回房东域。
- 房东可改域状态（`ACTIVE` / `SUSPENDED`），租户只能改本域的婚礼信息；域停用后租户只能查看，不能继续修改。
- 宾客白名单按域隔离：房东与获得该域授权的租户都可维护；姓名重复返回 409；域停用后租户只读；删除域时名单一并删除。
- 登录后前端通过 `X-Domain-Id` 请求头表明当前域，后端每次校验该域是否在授权范围内；房东域不带该头。
- 不能停用/删除当前登录账号，也不能停用或删除最后一个可用的房东账号。

---

## 一、本地跑起来

### 1. 准备

- JDK 21、Maven 3.9（本机已具备）
- 服务器上 MySQL 8 的账号（见下一步，只需建一次）

### 2. 在服务器上建库建用户（只需一次）

先把 [sql/init-database.sql](sql/init-database.sql) 里的 `CHANGE_ME` 换成强密码，然后上传并执行：

```bash
# 本地 Windows PowerShell
scp sql/init-database.sql root@47.117.19.78:/tmp/

# 服务器上（Ubuntu 的 MySQL root 走 auth_socket，直接 sudo mysql 即可）
ssh root@47.117.19.78
mysql < /tmp/init-database.sql
mysql -e "SHOW GRANTS FOR 'wedding'@'127.0.0.1';"
```

这一步会创建：

- 数据库 `wedding_back`（utf8mb4）
- 用户 `wedding`，只允许 `127.0.0.1` / `localhost` 登录
- 权限限定在该库的增删改查 + Flyway 建表所需 DDL

> 不要图省事建 `'wedding'@'%'`。应用和服务在同一台机器上，走 `127.0.0.1` 就够了。

### 3. 本地怎么连服务器上的 MySQL

服务器上的 MySQL **只接受本机连接**，从你家宽带直连会报：

```
Host '58.212.161.14' is not allowed to connect to this MySQL server
```

两种办法，推荐第一种：

#### 方式 A：SSH 隧道（推荐，不开公网端口）

单独开一个 PowerShell 窗口，保持不关：

```powershell
ssh -N -L 3306:127.0.0.1:3306 root@47.117.19.78
```

- `-N`：只转发端口，不登录 shell
- `-L 3306:127.0.0.1:3306`：把**本机 3306** 转发到**服务器的 127.0.0.1:3306**

隧道建好后，本地连 `127.0.0.1:3306` 就等于连服务器上的 MySQL，而且 MySQL 看到的来源仍是本机，`'wedding'@'127.0.0.1'` 直接可用。

本机 3306 被占用时换成其他端口，例如 `-L 13306:127.0.0.1:3306`，同时把 `.env` 里的 `DB_PORT` 改成 `13306`。

验证隧道是否通（本机另开一个窗口）：

```powershell
Test-NetConnection 127.0.0.1 -Port 3306
# 或装了客户端时： mysql -h 127.0.0.1 -P 3306 -u wedding -p wedding_back
```

#### 在 IDEA 数据库工具里怎么填

前提：第 2 步的库和用户已经建好。服务器上自查：

```bash
sudo mysql -e "SELECT user,host FROM mysql.user WHERE user='wedding'; SHOW DATABASES LIKE 'wedding_back';"
```

**做法一：用 IDEA 内置 SSH 隧道（不用另开窗口）**

在「数据源和驱动程序」窗口里：

1. 切到 **SSH/SSL** 标签，勾选「使用 SSH 隧道」
2. 填 `47.117.19.78` / `22` / `root`，认证方式选密码或密钥
3. 回到「常规」标签，主机保持 `127.0.0.1`、端口 `3306`（IDEA 会经隧道转发到服务器的 127.0.0.1）
4. 点「测试连接」

**做法二：手动隧道 + 普通连接**

先跑 `ssh -N -L 3306:127.0.0.1:3306 root@47.117.19.78` 并让窗口一直开着，再点「测试连接」。隧道没开时 `127.0.0.1:3306` 指的是你自己电脑的 3306，会报 `Connection refused`。

**常见报错**

| 报错 | 原因 |
| --- | --- |
| 窗口里「问题 1」 | 悬停看详情，多半是驱动未下载，点底部「更新为驱动程序 ver. 9.7.0」 |
| `Public Key Retrieval is not allowed` | URL 末尾补 `&allowPublicKeyRetrieval=true&useSSL=false` |
| `Access denied for user 'wedding'@'localhost'` | 用户没建，或密码与 `.env` 不一致 |
| `Communications link failure` | 隧道没开；或本机 3306 无监听 |
| `Unknown database 'wedding_back'` | 没执行 `sql/init-database.sql` |

#### 方式 B：开放远程访问（不推荐，仅临时调试）

需要同时做三件事，缺一不可，做完记得改回去：

1. 建一个允许远程的用户：`CREATE USER 'wedding'@'%' IDENTIFIED BY '...';`（SQL 文件末尾有注释掉的两行）
2. MySQL 监听 `0.0.0.0`：`/etc/mysql/mysql.conf.d/mysqld.cnf` 里 `bind-address = 0.0.0.0`，然后 `systemctl restart mysql`
3. 阿里云控制台安全组放行 3306

> ⚠️ 当前安全组 3306 是**对公网放行**的（我探测到可以建立 TCP 连接，只是被 MySQL 的用户授权挡住了）。建议直接把 3306 从安全组删掉，只保留 22/80/443，用 SSH 隧道开发。

### 4. 配置

```powershell
Copy-Item .env.example .env
notepad .env
```

`.env` 里填上第 2 步设置的密码：

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=wedding_back
DB_USER=wedding
DB_PASSWORD=你设置的强密码
SERVER_PORT=8080
DB_POOL_MAX=5
```

`.env` 已在 `.gitignore` 中，不会被提交。`application-local.yml` 通过 `spring.config.import` 自动把它读进配置，因此必须在**项目根目录**启动。

### 5. 启动与验证

```powershell
mvn spring-boot:run
```

首次启动 Flyway 会自动建两张表：`t_sys_config`、`flyway_schema_history`。

```powershell
curl.exe http://127.0.0.1:8080/api/ping
```

正常返回：

```json
{
  "code": 0,
  "message": "ok",
  "data": {
    "app": "wedding-back",
    "profile": "local",
    "serverTime": "2026-12-04T09:12:33.123+08:00",
    "database": { "up": true, "version": "MySQL 8.0.43", "latencyMs": 3 }
  }
}
```

数据库连不上时返回 HTTP 503，并带上失败原因：

```json
{
  "code": 503,
  "message": "数据库连接不可用",
  "data": { "database": { "up": false, "latencyMs": 1448, "error": "Connection refused: getsockopt" } }
}
```

### 接口

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/ping` | 公开 | 应用 + 数据库连通性；库挂了返回 503 |
| POST | `/api/auth/login` | 公开 | 登录，返回 `token` + `session`（账号、可见域、当前域） |
| GET | `/api/auth/me` | 登录 | 当前会话；可带 `X-Domain-Id` |
| POST | `/api/auth/logout` | 登录 | 无状态退出（前端丢弃 token） |
| PUT | `/api/auth/password` | 登录 | 修改自己的密码 |
| GET | `/api/domains` | 登录 | 可见域列表（房东全部，租户授权域） |
| GET | `/api/domains/{id}` | 有域权限 | 域详情 |
| POST | `/api/domains` | 房东 | 新建组会（可选同时开通新人账号） |
| PUT | `/api/domains/{id}` | 有域权限 | 改域；状态仅房东可改 |
| DELETE | `/api/domains/{id}` | 房东 | 删除域及其授权 |
| GET | `/api/domains/{id}/guests` | 有域权限 | 域内宾客白名单 |
| POST | `/api/domains/{id}/guests` | 有域权限 | 新增宾客（姓名域内唯一，重复返回 409） |
| PUT | `/api/domains/{id}/guests/{guestId}` | 有域权限 | 修改宾客（改名撞名返回 409） |
| DELETE | `/api/domains/{id}/guests/{guestId}` | 有域权限 | 移除宾客 |
| GET | `/api/accounts` | 房东 | 账号分页查询（keyword/role/status/page/size） |
| GET | `/api/accounts/{id}` | 房东 | 账号详情 |
| POST | `/api/accounts` | 房东 | 创建账号并指定有效域 |
| PUT | `/api/accounts/{id}` | 房东 | 改资料 / 角色 / 状态 / 有效域 |
| PUT | `/api/accounts/{id}/password` | 房东 | 重置密码 |
| PUT | `/api/accounts/{id}/status` | 房东 | 启用 / 停用 |
| DELETE | `/api/accounts/{id}` | 房东 | 删除账号 |
| GET | `/api/dashboard/summary` | 登录 | 概览统计 + 最近组会 |
| GET | `/actuator/health` | 公开 | 标准健康检查，含 `db` 组件 |
| GET | `/actuator/health/liveness` | 公开 | 存活探针 |
| GET | `/actuator/health/readiness` | 公开 | 就绪探针 |

鉴权：除公开接口外都要 `Authorization: Bearer <token>`；域内请求可带 `X-Domain-Id`，后端校验授权，越权返回 403。

### 配置项

全部通过环境变量注入，代码里没有硬编码：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DB_HOST` | `127.0.0.1` | 数据库地址 |
| `DB_PORT` | `3306` | 端口 |
| `DB_NAME` | `wedding_back` | 库名 |
| `DB_USER` | `wedding` | 用户名 |
| `DB_PASSWORD` | 空 | 密码 |
| `DB_POOL_MAX` | `5`（prod 8） | 连接池上限 |
| `SERVER_PORT` | `8080` | 应用端口 |
| `LOG_PATH` | `/var/log/wedding-back` | prod 日志目录 |
| `HEALTH_DETAILS` | `never` | 健康检查是否暴露细节 |
| `TOKEN_SECRET` | 本地开发默认值 | 登录凭证签名密钥，**生产必须覆盖** |
| `TOKEN_TTL_HOURS` | `12` | 登录凭证有效期（小时） |
| `SEED_ENABLED` | `false`（local 为 true） | 首次启动是否初始化房东账号 |
| `SEED_DEMO` | `false`（local 为 true） | 是否初始化演示域与新人账号 |
| `SEED_LANDLORD_USERNAME` | `bppppp` | 初始房东登录名 |
| `SEED_LANDLORD_PASSWORD` | `bpppppwedding` | 初始房东密码 |

本地 `local` profile 首次启动会创建房东 `bppppp / bpppppwedding` 与演示域 `demo-wedding`、新人 `couple / couple123`，登录后请尽快改密码。生产环境请通过环境变量设置 `SEED_ENABLED=false`、强随机 `TOKEN_SECRET`，并用 `SEED_*` 覆盖初始账号。

### 数据库迁移

- 脚本放 `src/main/resources/db/migration/`，命名 `V2__xxx.sql`、`V3__xxx.sql`
- 启动时自动执行，记录在 `flyway_schema_history`
- **已执行过的脚本不要再改**，否则启动会报 checksum 校验失败；要改就新增一个版本
- `clean` 已禁用，防止误删表

---

## 二、部署到服务器

服务器 2C2G，不用 Docker（省一份内存），直接 systemd 托管 jar。

### 首次部署

```powershell
# 1) 上传初始化脚本
scp -r deploy sql root@47.117.19.78:/tmp/wedding-deploy

# 2) 服务器初始化：装 JDK、建 wedding 用户、建目录、装 systemd、加 2G swap
ssh root@47.117.19.78 "bash /tmp/wedding-deploy/deploy/bootstrap-server.sh"

# 3) 建库建用户（密码已在上一步之前改好）
ssh root@47.117.19.78 "mysql < /tmp/wedding-deploy/sql/init-database.sql"

# 4) 填 .env（DB_PASSWORD 与第 3 步一致）
ssh root@47.117.19.78 "nano /opt/wedding-back/.env"

# 5) 本地一键构建 + 上传 + 启动 + 自检
.\deploy\deploy.ps1
```

`deploy.ps1` 会：`mvn clean package` → 上传到 `/tmp/app.jar` → 安装到 `/opt/wedding-back/app.jar` → `systemctl restart` → 请求 `/api/ping` 自检。

> 对外统一走 nginx（80/443），后端只监听 `127.0.0.1:8080`。nginx 安装、前端发布与一键发版见 [../deploy/README.md](../deploy/README.md)。

用密钥登录时加参数：

```powershell
.\deploy\deploy.ps1 -KeyPath C:\Users\10915\.ssh\id_ed25519
```

### 之后每次发版

```powershell
.\deploy\deploy.ps1
```

### 服务器上的常用命令

```bash
systemctl status wedding-back --no-pager    # 状态
systemctl restart wedding-back              # 重启
journalctl -u wedding-back -f               # 实时日志
journalctl -u wedding-back -n 200 --no-pager
tail -f /var/log/wedding-back/wedding-back.log
curl http://127.0.0.1:8080/api/ping
```

### 安全组

| 端口 | 用途 | 建议 |
| --- | --- | --- |
| 22 | SSH | 只对自己的 IP 开放 |
| 80 / 443 | nginx | **对外入口**，前端静态站 + `/api` 反代 |
| 8080 | 应用 | **关闭**；prod 下只监听 `127.0.0.1`，由 nginx 反代 |
| 3306 | MySQL | **关闭**，应用走本机回环 |

完整的前后端部署（nginx 站点、前端发布、HTTPS）见 [../deploy/README.md](../deploy/README.md)。

---

## 三、2C2G 资源分配

| 进程 | 预算 |
| --- | --- |
| MySQL 8（调优后） | 400–500 MB |
| JVM（`-Xmx512m` + 元空间/线程） | 700–800 MB |
| 系统 + sshd | 200–300 MB |
| 剩余 | 缓存 + 突发 |

配套措施：

- `deploy/mysql-2g-tuning.cnf` → `/etc/mysql/mysql.conf.d/zz-wedding-tuning.cnf`，把 `innodb_buffer_pool_size` 收到 256M、关掉 `performance_schema`
- `bootstrap-server.sh` 已自动建 2G swap，`vm.swappiness=10`
- systemd 里固定 JVM 参数：`-Xms256m -Xmx512m -XX:MaxMetaspaceSize=192m -XX:+UseSerialGC -XX:+ExitOnOutOfMemoryError`
- Hikari 连接池 5–8，Tomcat 线程上限 50

## 四、安全清单

- [ ] 数据库密码 16 位以上，且只出现在 `.env`（600 权限、git 忽略）
- [ ] 不用 root 跑服务（脚本已创建 `wedding` 系统用户）
- [ ] 安全组关掉 3306；SSH 尽量限制来源 IP
- [ ] 对外只经 nginx（80/443），后端只监听 127.0.0.1；已带登录鉴权与域授权
- [ ] 定期 `apt update && apt upgrade`，关注 MySQL 与 JDK 安全更新

## 五、常见问题

**`Access denied for user 'wedding'@'localhost'`**
主机名不匹配。查一下：`SELECT user, host FROM mysql.user;`，需要同时存在 `127.0.0.1` 和 `localhost` 两条（`sql/init-database.sql` 已包含）。

**`Communications link failure`**
SSH 隧道断了、`DB_PORT` 写错、或 MySQL 没启动：`systemctl status mysql`。

**`Public Key Retrieval is not allowed`**
连接串已带 `allowPublicKeyRetrieval=true`；若自行改过 URL，别漏掉。

**`The server time zone value 'CST' is unrecognized`**
连接串已带 `serverTimezone=Asia/Shanghai`；服务器本身时区也建议设置：`timedatectl set-timezone Asia/Shanghai`。

**启动正常，但数据库里没有建表**
Spring Boot 4 把每项技术的自动配置拆成了独立模块。只引 `org.flywaydb:flyway-core` 时，`FlywayAutoConfiguration` 根本不在 classpath 上，启动**不会报错、也不会有任何 Flyway 日志**，脚本静默不执行。必须用 `spring-boot-starter-flyway`（它带入 `spring-boot-flyway`），MySQL 方言另需 `flyway-mysql`。判断依据：启动日志里应出现 `Migrating schema ... to version "1 - init"`。

**启动报 Flyway `Validate failed: checksum mismatch`**
改动了已执行过的迁移脚本。恢复原内容，或新增 `V2__xxx.sql` 做变更。

**内存吃紧 / 被 OOM Killer 杀掉**
先看 `free -h`、`dmesg | tail`；确认 swap 已启用，再把 `-Xmx` 或 `innodb_buffer_pool_size` 调小。

**8080 被占用**
`.env` 里改 `SERVER_PORT`，或 `ss -lntp | grep 8080` 找到占用进程。

---

## 六、下一步可以接什么

- ORM：`mybatis-plus-spring-boot4-starter`（Boot 4 专用 starter，别用 boot3 的）
- 接口文档：`springdoc-openapi-starter-webmvc-ui`
- 缓存/会话：Redis（2G 机器上注意 `maxmemory` 限制，比如 128MB + `allkeys-lru`）
- 鉴权：Spring Security + JWT
- 前端联调：Nginx 反代 `/api` 到 `127.0.0.1:8080`
