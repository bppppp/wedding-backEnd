# nginx 与部署：这次上线到底做了什么

> 以本仓库的真实配置和这次 `47.117.19.78` 的部署为例。
> 配套：[deploy/README.md](README.md)（操作手册）、[nginx/wedding.conf](nginx/wedding.conf)（配置文件）。

---

## 0. 先看全貌

```
                        ┌──────────────────────── 服务器 47.117.19.78 ────────────────────────┐
浏览器 ──HTTP:80──▶     │ nginx (master 以 root 启动，worker 以 www-data 运行)                  │
                        │   ├── /                → /opt/wedding-console/current（Vue 构建产物）│
                        │   ├── /api/...         → 127.0.0.1:8080（Spring Boot，systemd 托管） │
                        │   └── /domain/settings → 找不到文件时回退到 index.html（Vue Router）  │
                        │                                                    │                 │
                        │                              java -jar app.jar ◀──┘                 │
                        │                                    │                                 │
                        │                              MySQL 127.0.0.1:3306                    │
                        └──────────────────────────────────────────────────────────────────────┘
```

| 请求 | nginx 怎么处理 | 结果 |
| --- | --- | --- |
| `/` | `/` location → 目录 → `index index.html` → 内部跳到 `/index.html` | 返回前端入口页 |
| `/assets/index-xxx.js` | `/assets/` location → 读磁盘文件 | 带一年缓存 |
| `/domain/settings` | `/` location → `try_files` 找不到文件 | 返回 `index.html`（200），由 Vue Router 渲染 |
| `/api/auth/login` | `/api/` location → `proxy_pass` | 转发给 Spring Boot |
| `/api/ping` | 同上 | 返回 `{"code":0,...}` |

**核心分工**：nginx 负责「静态文件 + 路由 + 反向代理 + TLS + 缓存/压缩」，Spring Boot 只负责业务接口，不直接对公网暴露。

---

## 1. 为什么需要 nginx

1. **静态文件是它的主场**：sendfile、零拷贝、长连接、gzip、缓存头，比 Java 进程高效得多。
2. **统一入口**：前后端同源（都在 80 端口），前端 `baseURL: '/api'` 直接可用，**不需要 CORS**。
3. **隐藏后端**：后端只监听 `127.0.0.1:8080`，公网只能经 nginx 进来；以后加限流、鉴权、HTTPS 都只改 nginx。
4. **TLS 终止**：证书、HTTP/2、HSTS 都在 nginx 做，Java 不用关心。
5. **可灰度/回滚**：前端换目录、后端换端口，都是 nginx 侧一次 reload。

---

## 2. nginx 的配置层级与生效方式

Ubuntu 安装后（这次是 `nginx/1.24.0 (Ubuntu)`）大致是：

```
/etc/nginx/nginx.conf
├── events { ... }
└── http {
      include mime.types;
      include /etc/nginx/conf.d/*.conf;
      include /etc/nginx/sites-enabled/*;      ← Ubuntu 的约定
    }
```

- `sites-available/`：放所有站点配置（不一定生效）。
- `sites-enabled/`：放软链，只有这里被 include 的才生效。

我们做的事就是：

```bash
install -m 0644 deploy/nginx/wedding.conf /etc/nginx/sites-available/wedding.conf
ln -sfn /etc/nginx/sites-available/wedding.conf /etc/nginx/sites-enabled/wedding.conf
rm -f /etc/nginx/sites-enabled/default          # 去掉默认欢迎页
nginx -t                                        # 只校验，不生效
systemctl reload nginx                          # 平滑生效
```

几个必须会用的命令：

| 命令 | 作用 |
| --- | --- |
| `nginx -t` | 校验语法和文件路径，改配置后**必做** |
| `nginx -T` | 打印合并后的完整配置（含 include 的文件），排查"到底哪段生效" |
| `systemctl reload nginx` | 平滑重载：master 收到 SIGHUP，起新 worker，旧 worker 处理完在途请求再退出 |
| `systemctl restart nginx` | 粗暴重启，会短暂中断 |
| `systemctl status nginx` | 看 master/worker 与最近日志 |

> `nginx -T` 的实际输出里，每个文件前会有 `# configuration file /etc/nginx/sites-enabled/wedding.conf:` 这样的注释，方便确认加载顺序和内容。

### master / worker 模型

- **master** 以 root 启动，负责读配置、绑定端口、管理 worker。
- **worker** 以 `www-data` 运行，真正处理请求。所以静态文件必须对 `www-data` 可读（`755` 目录 / `644` 文件）。
- reload 不会断开已有连接，这是"改配置不断服务"的基础。

---

## 3. 逐段拆解 `wedding.conf`

完整文件在 [nginx/wedding.conf](nginx/wedding.conf)，这里按段落讲"为什么"。

### 3.1 上游：把后端抽象成一个名字

```nginx
upstream wedding_back {
    server 127.0.0.1:8080;
    keepalive 16;
}
```

- 用 `upstream` 而不是直接写 `proxy_pass http://127.0.0.1:8080`，以后加机器、做负载均衡只改这里。
- `keepalive 16`：nginx 与后端保持 16 条空闲长连接，省掉反复 TCP 握手。
- 想真正用上 keepalive，代理处必须同时写 `proxy_http_version 1.1;` 和 `proxy_set_header Connection "";`，否则 HTTP/1.0 默认 `Connection: close`，连接复用不起来。

### 3.2 监听与域名

```nginx
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
```

- `default_server`：没有匹配到任何 `server_name` 的请求（例如直接用 IP 访问）落到这里。
- `server_name _` 是"兜底"写法；有域名后改成 `server_name example.com;`。
- 以后 certbot 会再加一个 443 的 server 块，80 的块通常改成 `return 301 https://...`。

### 3.3 根目录与入口页

```nginx
root /opt/wedding-console/current;
index index.html;
```

- `root` 是**发布目录**，不是源码目录。`current` 是个软链，指向某次发布的 `releases/<时间戳>`（见第 4 节）。
- 访问 `/` 时，`$uri` 是目录，nginx 用 `index` 找到 `index.html`，并**内部重定向**到 `/index.html`——这会重新走一遍 location 匹配，命中下面的 `location = /index.html`。

### 3.4 压缩

```nginx
gzip on;
gzip_vary on;
gzip_comp_level 5;
gzip_min_length 1024;
gzip_types text/plain text/css text/javascript application/javascript application/json application/xml image/svg+xml;
```

- 只压缩文本类，图片/字体本身已压缩，压了反而浪费 CPU。
- `gzip_vary on` 告诉缓存服务器"是否压缩取决于 Accept-Encoding"，避免缓存串味。
- 验证：`curl -H 'Accept-Encoding: gzip' -I http://127.0.0.1/assets/xxx.js` 看响应头 `Content-Encoding: gzip`。

### 3.5 缓存与一个容易踩的坑：`add_header` 继承

```nginx
add_header X-Content-Type-Options nosniff always;
add_header X-Frame-Options SAMEORIGIN always;
add_header Referrer-Policy strict-origin-when-cross-origin always;

location /assets/ {
    expires 1y;
    try_files $uri =404;
}

location = /index.html {
    expires -1;
}
```

关键规则：**`add_header` 只在当前层级没有自己的 `add_header` 时才继承上一级**。如果我在 `location /assets/` 里再写一个 `add_header Cache-Control ...`，那么 server 级的三条安全头在这个 location 里就**全部失效**了。

所以这里用了 `expires`：

- `expires 1y` 直接生成 `Cache-Control: max-age=31536000`，不经过 `add_header`，因此不影响安全头继承。
- `expires -1` 生成 `Cache-Control: no-cache`，让入口页永远回源——否则发版后用户还拿着旧 `index.html`，引用的旧 assets 可能已被清理。

> 这也是为什么构建产物带内容哈希（`index-BAXnNHZ5.js`）：文件名变了，天然不被旧缓存命中，可以放心长缓存。

### 3.6 静态资源：找不到就 404，别回退

```nginx
location /assets/ {
    expires 1y;
    try_files $uri =404;
}
```

`try_files $uri =404` 很重要：如果这里也回退到 `index.html`，那么一个不存在的 JS 会返回 `200 text/html`，浏览器报 `Unexpected token '<'`，非常难查。**只有页面路由才回退，静态资源不回退。**

### 3.7 反向代理：最常见的坑是尾斜杠

```nginx
location /api/ {
    proxy_pass http://wedding_back;          # 注意：结尾没有 /
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_connect_timeout 5s;
    proxy_send_timeout 30s;
    proxy_read_timeout 30s;
}
```

- `proxy_pass http://wedding_back;`（无 URI）→ **原样转发**，`/api/auth/login` 到后端还是 `/api/auth/login`。
- `proxy_pass http://wedding_back/;`（有尾斜杠）→ nginx 会把 location 前缀**替换掉**，变成 `/auth/login`，后端 404。这是新手第一大坑。
- `Host`、`X-Real-IP`、`X-Forwarded-*` 让后端知道真实客户端和协议（日志、限流、生成绝对链接会用到）。
- 超时：连接 5s（后端没起时快速失败）、读写 30s。返回 **502** 就是"连不上后端"，**504** 是"后端超时"。

### 3.8 SPA 回退

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

- 先找文件，再找目录，都没有就**内部重定向**到 `/index.html`。
- 这样 `/domain/settings` 直接刷新（或从外部打开）不会 404，Vue Router 拿到路径后自己渲染。
- 代价：任意不存在的路径都会返回 200 的入口页。对 SPA 来说是预期行为；真正的 404 由前端路由兜底。

### 3.9 日志

```nginx
access_log /var/log/nginx/wedding.access.log;
error_log  /var/log/nginx/wedding.error.log warn;
```

- 排障先看 `error.log`（502/403 的原因都在这里），`journalctl -u wedding-back` 看后端。
- Ubuntu 的 nginx 包自带 logrotate，不用自己切分。

---

## 4. 前端发布：为什么是「releases + current 软链」

这次服务器上的真实结构：

```
/opt/wedding-console/
├── current -> /opt/wedding-console/releases/20261204104002
└── releases/
    ├── 20261204104002/     1.7M  （index.html + assets/）
    └── placeholder/         8K   （首次部署前的占位页）
```

发布脚本做的事：

```bash
TS=20261204104002
mkdir -p /opt/wedding-console/releases/$TS
tar -xzf /tmp/wedding-console.tar.gz -C /opt/wedding-console/releases/$TS
chown -R root:root ...
find ... -type d -exec chmod 755 {} +
find ... -type f -exec chmod 644 {} +
ln -sfn /opt/wedding-console/releases/$TS /opt/wedding-console/current
nginx -t && systemctl reload nginx
ls -1dt /opt/wedding-console/releases/* | tail -n +6 | xargs -r rm -rf   # 只留 5 个
```

为什么不直接覆盖旧文件？

1. **原子性**：`ln -sfn` 换软链是一瞬间的事，不会出现"文件解压到一半用户看到半残页面"。
2. **回滚快**：指回旧目录即可，不需要重新构建。
3. **缓存友好**：旧 assets 还在，正在访问旧页面的用户不会突然 404。
4. **磁盘可控**：只保留最近 5 个版本。

权限链路（nginx worker 要能读）：

```
/opt                 drwxr-xr-x root root
/opt/wedding-console drwxr-xr-x root root
current -> releases/2026...（软链）
releases/2026.../    drwxr-xr-x root root
.../index.html       -rw-r--r-- root root
```

> 如果发布目录是 `700`，nginx worker 读不到文件，就会 **403 Forbidden**。用 `namei -l /opt/wedding-console/current/index.html` 可以一眼看出每一级权限。

---

## 5. 后端为什么用 systemd

`/etc/systemd/system/wedding-back.service`（真实内容）：

```ini
[Unit]
Description=wedding-back Spring Boot 服务
After=network-online.target mysql.service
Wants=network-online.target

[Service]
Type=simple
User=wedding
Group=wedding
WorkingDirectory=/opt/wedding-back
EnvironmentFile=/opt/wedding-back/.env
Environment="JAVA_OPTS=-Xms256m -Xmx512m -XX:MaxMetaspaceSize=192m -XX:+UseSerialGC ..."
ExecStart=/usr/bin/java $JAVA_OPTS -jar /opt/wedding-back/app.jar --spring.profiles.active=prod
SuccessExitStatus=143
KillSignal=SIGTERM
TimeoutStopSec=30
Restart=on-failure
RestartSec=5
StandardOutput=journal
StandardError=journal
SyslogIdentifier=wedding-back

[Install]
WantedBy=multi-user.target
```

几个设计点：

| 设计 | 原因 |
| --- | --- |
| `User=wedding` | 不用 root 跑 Java；jar 归 wedding 所有 |
| `EnvironmentFile=.env` | 数据库密码、TOKEN_SECRET 不进命令行（`ps` 看不到），文件 600 |
| `-Xmx512m` + `UseSerialGC` | 1.6G 小机器，给 MySQL 和 nginx 留内存；2G swap 兜底 |
| `KillSignal=SIGTERM` + `SuccessExitStatus=143` | Spring Boot 优雅停机，systemd 不把正常退出当失败 |
| `Restart=on-failure` | 进程崩溃 5 秒后自动拉起 |
| `journal` | 日志进 `journalctl -u wedding-back`，不用自己管文件 |
| `enable` | 开机自启 |

后端在 `prod` profile 下只监听本机：

```yaml
server:
  address: ${SERVER_ADDRESS:127.0.0.1}
```

所以 `ss -lntp` 看到的是 `[::ffff:127.0.0.1]:8080`，公网连不上——这是刻意的，公网入口只有 nginx。

---

## 6. 我实际执行的部署流程

### 6.1 准备 SSH 免密

```bash
# 服务器上（root）
install -d -m 700 /root/.ssh
echo 'ssh-ed25519 AAAA... wedding-back-deploy' >> /root/.ssh/authorized_keys
chmod 600 /root/.ssh/authorized_keys
```

本机用 `ssh -i ~/.ssh/wedding_back_deploy root@47.117.19.78` 验证。
要点：`authorized_keys` 权限过松（组/其他可写）sshd 会直接忽略；用户不对（比如加到了 `/home/ubuntu`）也不会生效。

### 6.2 上传部署文件

```powershell
scp -r wedding-back\deploy wedding-back\sql root@47.117.19.78:/tmp/wedding-deploy/
scp -r deploy root@47.117.19.78:/tmp/wedding-deploy/
```

> 小坑：两个目录都叫 `deploy`，`scp` 到同一目标会**合并**，所以服务器上 `/tmp/wedding-deploy/deploy/` 里同时有前后端脚本。功能不受影响，但命名上值得注意。

### 6.3 服务器初始化（一次性）

```bash
bash /tmp/wedding-deploy/deploy/bootstrap-server.sh
```

内部做的事：

1. `apt-get install -y openjdk-21-jre-headless curl`
2. 创建系统用户 `wedding`、目录 `/opt/wedding-back`、`/var/log/wedding-back`
3. 生成 `.env` 模板（600）
4. 安装并 enable systemd 单元
5. 没有 swap 就创建 2G swap（`fallocate` + `mkswap` + `fstab`）

### 6.4 写生产配置

`.env` 通过 SSH 写入，用 **base64 传输**：

```powershell
$b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($envText))
ssh ... "echo '$b64' | base64 -d > /opt/wedding-back/.env && chown wedding:wedding ... && chmod 600 ..."
```

为什么要 base64？Windows 的换行是 `\r\n`，直接管道传到 Linux 会变成 `KEY=value\r`。systemd 的 `EnvironmentFile` 不会帮你去掉 `\r`，于是密码末尾多一个回车，表现为"密码明明对却 Access denied"。base64 传输 + `\n` 拼接可以彻底避免。

### 6.5 安装 nginx（一次性）

```bash
bash /tmp/wedding-deploy/deploy/bootstrap-nginx.sh
```

做的事情就是第 2 节那几条：装 nginx、建 `/opt/wedding-console/releases`、放占位页、装站点配置、删默认站点、`nginx -t`、重启、ufw 放行。

### 6.6 发布后端

```powershell
.\wedding-back\deploy\deploy.ps1 -KeyPath C:\Users\10915\.ssh\wedding_back_deploy
```

脚本四步：

```
1. mvn -B -ntp clean package           # 本地构建可执行 jar（15 个测试）
2. scp target/wedding-back.jar -> /tmp/app.jar
3. ssh: install -o wedding -g wedding -m 644 /tmp/app.jar /opt/wedding-back/app.jar
        systemctl restart wedding-back
4. ssh: for i in $(seq 1 20); do curl -fsS http://127.0.0.1:8080/api/ping && exit 0; sleep 2; done
```

第 4 步的轮询很重要：JVM 在这台 1.6G 机器上启动要 17–30 秒，固定 `sleep 3` 会误判失败。

### 6.7 发布前端

```powershell
.\deploy\deploy-console.ps1 -KeyPath C:\Users\10915\.ssh\wedding_back_deploy
```

```
1. npm run build                        # dist/
2. tar -czf pkg.tar.gz -C dist .        # 注意 -C，包内是 index.html 而不是 dist/index.html
3. scp pkg.tar.gz -> /tmp/wedding-console.tar.gz
4. ssh 执行第 4 节的解压/切软链/nginx -t/reload/清理
5. curl http://127.0.0.1/ 与 /api/ping 健康检查
```

### 6.8 公网验收

```powershell
curl.exe -I http://47.117.19.78/
curl.exe    http://47.117.19.78/api/ping
curl.exe -I http://47.117.19.78/domain/settings   # 200 + text/html，说明 SPA 回退生效
```

再配合真实浏览器走登录/切域/账号管理，确认无控制台错误。

---

## 7. 脚本里的几个通用设计

| 设计 | 说明 |
| --- | --- |
| `set -euo pipefail` | bash 出错立即停，管道错误也暴露 |
| 幂等 | `install -d`、`ln -sfn`、`if [ ! -f .env ]` 可以重复执行 |
| 先校验再生效 | `nginx -t` 失败会中止，不会把坏配置推上线 |
| 失败即停 | `&&` 串联，任一步失败后面不执行 |
| 保留回滚点 | 后端留旧 jar 的发布记录（重新发版即回滚），前端留 5 个 release |
| 健康检查轮询 | 解决 JVM 启动慢，避免"脚本成功但服务没起来" |

---

## 8. 排错速查

| 现象 | 先查什么 | 常见原因 |
| --- | --- | --- |
| 502 Bad Gateway | `nginx error.log`；`curl 127.0.0.1:8080/api/ping`；`systemctl status wedding-back` | 后端没起、端口不对、启动失败 |
| 504 Gateway Timeout | 后端日志、慢 SQL | 接口超过 `proxy_read_timeout` |
| 403 Forbidden | `namei -l <文件>`；`namei -l /opt/wedding-console/current/index.html` | 目录/文件权限，或 SELinux（本机无） |
| 404 刷新子路由 | `nginx -T` 看 `location /` | 缺 `try_files ... /index.html` |
| 改了配置没生效 | `nginx -t` 是否通过；是否 reload | 改的是 sites-available 但没软链到 sites-enabled |
| 上传大文件 413 | `client_max_body_size` | 默认 1m |
| 白屏、JS 报 `Unexpected token '<'` | 该路径是否回退到了 `index.html` | 静态资源 location 用了 SPA 回退 |
| 页面还是旧版 | 响应头 `Cache-Control` | `index.html` 被缓存；应用 `expires -1` |
| 密码对但登录失败 | `.env` 是否有 `\r` | Windows 换行直接写入 |

常用命令：

```bash
nginx -t && nginx -T | less
systemctl reload nginx
systemctl status wedding-back --no-pager
journalctl -u wedding-back -n 100 --no-pager
tail -f /var/log/nginx/wedding.error.log
ss -lntp | grep -E ':(80|8080|3306)\b'
curl -v http://127.0.0.1/api/ping
namei -l /opt/wedding-console/current/index.html
```

---

## 9. 自己动手练习

在服务器上依次做（每步都可回退）：

1. **加一个健康检查端点**
   ```nginx
   location = /healthz { access_log off; return 200 "ok\n"; add_header Content-Type text/plain; }
   ```
   `nginx -t && systemctl reload nginx`，然后 `curl -i http://127.0.0.1/healthz`。
   思考：为什么这里加了 `add_header` 后安全头就不继承了？（回到 3.5）

2. **观察压缩**
   ```bash
   curl -sI -H 'Accept-Encoding: gzip' http://127.0.0.1/assets/<某个>.js
   ```
   把 `gzip off` 后再试一次，对比响应头。

3. **手动回滚一次前端**
   ```bash
   ls -1dt /opt/wedding-console/releases/*
   ln -sfn /opt/wedding-console/releases/placeholder /opt/wedding-console/current
   curl -s http://127.0.0.1/ | head -3        # 看到占位页说明回滚生效
   ln -sfn /opt/wedding-console/releases/20261204104002 /opt/wedding-console/current
   ```
   全程不需要重新构建。

4. **看一条请求怎么走**
   把 `error_log` 调到 `debug`（临时），`curl http://127.0.0.1/domain/settings`，在日志里找 location 匹配与 `try_files` 的决策。

5. **上 HTTPS**（有域名后）
   ```bash
   certbot --nginx -d your-domain.com
   ```
   观察 certbot 改了哪些文件（`diff` 或 git 备份），以及 80→443 跳转是怎么加的。

6. **收紧数据库**
   本地改用 SSH 隧道，再把安全组 3306 关掉：
   ```powershell
   ssh -N -L 3306:127.0.0.1:3306 root@47.117.19.78
   ```
   并把本地 `.env` 的 `DB_HOST` 改回 `127.0.0.1`。

---

## 10. 这次踩过的坑（真实记录）

1. **PowerShell 5.1 把 Maven 的 stderr 当异常**：`$ErrorActionPreference='Stop'` 下，原生命令写 stderr 会抛 `NativeCommandError`，构建被中断。修法是给原生命令加统一封装，临时把 EAP 改成 `Continue`，只看退出码。
2. **未签名的 .ps1 被拦**：当前 shell 报 `AuthorizationManager 检查失败`，用 `powershell -ExecutionPolicy Bypass -File script.ps1` 绕过；自己的终端通常不需要。
3. **测试写死管理员用户名**：把种子账号从 `admin` 改成 `bppppp` 后，集成测试还在找 `admin`，导致构建失败。测试应读取 `app.seed.landlord-username`。
4. **CRLF 污染 `.env`**：Windows 管道写入 Linux 会带 `\r`，systemd 不清洗，表现为密码错误。用 base64 传输。
5. **`scp` 同名目录合并**：前后端的 `deploy` 目录都传到了 `/tmp/wedding-deploy/deploy`，脚本仍能找到，但路径容易看晕；规范做法是上传前重命名或传 `wedding-back-deploy` / `console-deploy`。
6. **`add_header` 继承**：location 里一旦出现 `add_header`，server 级的就全失效；缓存头改用 `expires`。
7. **`authorized_keys` 权限 / sudo**：不是 root 时先 `sudo -i`；权限必须 700/600。

---

## 11. 一页速查

```bash
# 配置
nginx -t                                  # 校验
nginx -T | less                           # 看合并后的配置
systemctl reload nginx                    # 平滑生效

# 排障
tail -f /var/log/nginx/wedding.error.log
journalctl -u wedding-back -n 100 --no-pager
ss -lntp | grep -E ':(80|8080)\b'
curl -v http://127.0.0.1/api/ping
namei -l /opt/wedding-console/current/index.html

# 发布
./wedding-back/deploy/deploy.ps1          # 后端
./deploy/deploy-console.ps1               # 前端
./deploy/deploy-all.ps1                   # 一起

# 回滚
ls -1dt /opt/wedding-console/releases/*
ln -sfn /opt/wedding-console/releases/<旧目录> /opt/wedding-console/current
systemctl reload nginx
```

---

## 12. 继续学习的方向

- **nginx 官方文档**：`ngx_http_core_module`（location 匹配规则）、`ngx_http_proxy_module`、`ngx_http_headers_module`（add_header 继承）。
- **理解 location 优先级**：`=` 精确 > `^~` 前缀 > 正则 `~`/`~*` > 普通前缀（最长匹配）。
- **TLS**：certbot、HSTS、HTTP/2、OCSP。
- **可观测性**：nginx 访问日志切分、`$request_time`/`$upstream_response_time`、后端结构化日志。
- **更进一步的发布方式**：多端口蓝绿、nginx `upstream` 权重切流、容器化（Docker Compose + nginx）。

---

## 附录 A：nginx 的配置文件与启动过程（服务器真实内容）

### A.1 文件地图

```
/etc/nginx/
├── nginx.conf                      # 主配置（user、worker、events、http）
├── mime.types                      # 扩展名 → Content-Type
├── conf.d/                         # 其它片段（Ubuntu 默认空）
├── modules-enabled/                # 动态模块
├── sites-available/wedding.conf    # 我们的站点（真正的内容）
└── sites-enabled/wedding.conf -> ../sites-available/wedding.conf

/var/log/nginx/access.log           # 全局访问日志
/var/log/nginx/error.log            # 全局错误日志
/var/log/nginx/wedding.access.log   # 本站点访问日志
/var/log/nginx/wedding.error.log    # 本站点错误日志
/run/nginx.pid                      # master 进程号，systemd 与 nginx -s 都用它
```

### A.2 主配置 `nginx.conf`（Ubuntu 24.04 默认，节选）

```nginx
user www-data;                    # worker 以 www-data 运行；master 仍是 root
worker_processes auto;            # 按 CPU 核数，本机 2 核 → 2 个 worker
pid /run/nginx.pid;               # 与 systemd 的 PIDFile 对应
error_log /var/log/nginx/error.log;
include /etc/nginx/modules-enabled/*.conf;

events {
    worker_connections 768;       # 每个 worker 的连接上限
}

http {
    sendfile on;                  # 静态文件零拷贝
    tcp_nopush on;                # 配合 sendfile 合并包头
    types_hash_max_size 2048;
    include /etc/nginx/mime.types;
    default_type application/octet-stream;

    access_log /var/log/nginx/access.log;
    gzip on;

    include /etc/nginx/conf.d/*.conf;
    include /etc/nginx/sites-enabled/*;    # ← 我们的站点在这里生效
}
```

层级是 `main → events/http → server → location`。**子层可以覆盖父层**：
主配置只有 `gzip on`，站点里又写了 `gzip_types`、`gzip_comp_level`，最终以站点为准。

### A.3 systemd 单元 `/usr/lib/systemd/system/nginx.service`

```ini
[Unit]
Description=A high performance web server and a reverse proxy server
After=network-online.target remote-fs.target nss-lookup.target
Wants=network-online.target
ConditionFileIsExecutable=/usr/sbin/nginx

[Service]
Type=forking
PIDFile=/run/nginx.pid
ExecStartPre=/usr/sbin/nginx -t -q -g 'daemon on; master_process on;'
ExecStart=/usr/sbin/nginx -g 'daemon on; master_process on;'
ExecReload=/usr/sbin/nginx -g 'daemon on; master_process on;' -s reload
ExecStop=-/sbin/start-stop-daemon --quiet --stop --retry QUIT/5 --pidfile /run/nginx.pid
TimeoutStopSec=5
KillMode=mixed

[Install]
WantedBy=multi-user.target
```

逐项含义：

| 配置 | 含义 |
| --- | --- |
| `Type=forking` | nginx 自己 daemon 化；systemd 等 fork 完成并读 `PIDFile` |
| `ExecStartPre=nginx -t -q` | **启动前先校验配置**，失败就不启动 |
| `ExecStart` | 启动 master；`-g` 传入 `daemon on; master_process on;` |
| `ExecReload=nginx -s reload` | 发 SIGHUP：重读配置、起新 worker、旧 worker 处理完再退 |
| `ExecStop` | 先 SIGQUIT（优雅），5 秒不退再 SIGTERM，最后 SIGKILL |
| `KillMode=mixed` | 主进程收信号，子进程随后处理 |
| `WantedBy=multi-user.target` | 开机进入多用户模式时启动 |

### A.4 启动时序

```
开机 / systemctl start nginx
        │
        ├─ ExecStartPre: nginx -t -q          配置不过 → 启动失败
        ├─ ExecStart: master(root) 读 nginx.conf
        │     ├─ 打开日志
        │     ├─ bind 0.0.0.0:80 / [::]:80
        │     ├─ 写 /run/nginx.pid
        │     └─ fork 出 worker(www-data) × 2
        │
        └─ systemd 记录 Main PID，服务 active (running)

客户端连接 :80
        └─ worker 在共享的 listen socket 上 accept，读配置、匹配 location、返回响应
```

真实进程树（`ps`）：

```
173806       1 root     nginx: master process /usr/sbin/nginx -g daemon on; master_process on;
174216  173806 www-data nginx: worker process
174217  173806 www-data nginx: worker process
```

`ss -lntp` 里 master 和两个 worker 都持有 80 端口的 fd——因为监听 socket 是 fork 时继承的，
所以 master 用 root 绑定特权端口，worker 不需要 root 也能 accept。

### A.5 常用信号

| 操作 | 命令 | 信号 | 效果 |
| --- | --- | --- | --- |
| 重载配置 | `systemctl reload nginx` / `nginx -s reload` | `HUP` | 起新 worker，旧 worker 处理完在途请求退出，不中断 |
| 优雅停止 | `systemctl stop nginx` / `nginx -s quit` | `QUIT` | 处理完在途请求再退出 |
| 快速停止 | `nginx -s stop` | `TERM` | 立即退出 |
| 重开日志 | `nginx -s reopen` | `USR1` | 配合 logrotate |
| 升级二进制 | `kill -USR2 <master>` | `USR2` | 平滑升级（较少用） |

### A.6 开机自启

```bash
systemctl enable nginx
# 实际是创建软链：
# /etc/systemd/system/multi-user.target.wants/nginx.service -> /usr/lib/systemd/system/nginx.service
systemctl is-enabled nginx   # enabled
systemctl is-active nginx    # active
```

