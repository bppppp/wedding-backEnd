# 部署到服务器（nginx 统一入口）

> 想理解 nginx 配置原理和这次部署的每一步，看 [NGINX-AND-DEPLOY.md](NGINX-AND-DEPLOY.md)（逐段讲解 + 排错 + 练习）。

后端 Spring Boot 与前端静态站都放在同一台服务器上，由 nginx 对外提供：

```
浏览器
  │  80 / 443
  ▼
nginx
  ├── /              → /opt/wedding-console/current （Vue 构建产物）
  └── /api/...       → 127.0.0.1:8080 （Spring Boot，systemd 托管）
                          └── 127.0.0.1:3306 （MySQL）
```

- 前端用相对路径 `/api`，同源访问，不需要 CORS。
- 后端在 `prod` profile 下只监听 `127.0.0.1`，公网只能经 nginx 进入。
- 数据库只监听本机，安全组不要放行 3306。

---

## 一、前置条件

1. 服务器：Ubuntu 24.04，能 SSH 登录（本手册默认 `root@47.117.19.78`）。
2. 安全组：放行 **22 / 80 / 443**，关闭 8080 与 3306（部署完成后）。
3. 若使用域名：把 A 记录指向服务器 IP（HTTPS 需要）。

下文命令在本地仓库根目录 `D:\weddingCode` 执行。

---

## 二、首次部署

### 1. 初始化服务器（JDK、运行用户、systemd、swap）

```powershell
# 上传后端部署脚本与建库脚本
scp -r wedding-back/deploy wedding-back/sql root@47.117.19.78:/tmp/wedding-deploy

# 服务器上装 JDK、建 wedding 用户、装 systemd 服务、加 2G swap
ssh root@47.117.19.78 "bash /tmp/wedding-deploy/deploy/bootstrap-server.sh"
```

### 2. 建库建用户

先在服务器上改 `sql/init-database.sql` 里的 `CHANGE_ME`，再执行：

```bash
ssh root@47.117.19.78 "mysql < /tmp/wedding-deploy/sql/init-database.sql"
```

详细说明见 [wedding-back/README.md](../wedding-back/README.md)。

### 3. 配置后端 `.env`

```bash
ssh root@47.117.19.78 "nano /opt/wedding-back/.env"
```

至少确认（数据库密码与第 2 步一致）：

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=wedding_back
DB_USER=wedding
DB_PASSWORD=你的强密码
SERVER_PORT=8080
DB_POOL_MAX=5
LOG_PATH=/var/log/wedding-back
TOKEN_SECRET=换成一串足够长的随机字符
SEED_ENABLED=false
```

> `prod` profile 默认 `SERVER_ADDRESS=127.0.0.1`，只允许 nginx 访问。

### 4. 安装 nginx 并启用站点

```powershell
# 上传本目录（包含 nginx 配置与脚本）
scp -r deploy root@47.117.19.78:/tmp/wedding-deploy

# 安装 nginx、创建前端目录、安装站点配置、放行 ufw
ssh root@47.117.19.78 "bash /tmp/wedding-deploy/bootstrap-nginx.sh"
```

脚本做的事：

- `apt install nginx`，`systemctl enable/restart nginx`
- 创建 `/opt/wedding-console/releases` 与占位 `current`
- 安装 `/etc/nginx/sites-available/wedding.conf`，删除默认站点
- `nginx -t` 校验后重启

### 5. 发布后端

```powershell
.\wedding-back\deploy\deploy.ps1 -KeyPath C:\Users\10915\.ssh\id_ed25519
```

（没有使用密钥时省略 `-KeyPath`，按提示输入密码。）

脚本会 `mvn package` → 上传 jar → 重启 `wedding-back` → 本机 `/api/ping` 自检。

### 6. 发布前端

```powershell
.\deploy\deploy-console.ps1 -KeyPath C:\Users\10915\.ssh\id_ed25519
```

脚本做的是：`npm run build` → 打包 `dist` → 上传 → 解压到
`/opt/wedding-console/releases/<时间戳>` → 原子切换 `current` 软链 →
`nginx -t && systemctl reload nginx` → 清理旧版本（保留 5 个）→ 健康检查。

发布完成后访问 `http://<服务器IP>/`。

### 7. 一键发版（之后每次）

```powershell
.\deploy\deploy-all.ps1 -KeyPath C:\Users\10915\.ssh\id_ed25519
```

先发后端再发前端，任一失败立即停止。

---

## 三、nginx 配置说明

文件：[nginx/wedding.conf](nginx/wedding.conf)，安装到 `/etc/nginx/sites-available/wedding.conf`。

| 配置 | 作用 |
| --- | --- |
| `upstream wedding_back` | 后端地址 + keepalive 连接复用 |
| `listen 80 default_server` | 用 IP 直接访问也命中本站点 |
| `root /opt/wedding-console/current` | 每次发版切换软链，回滚只需改软链 |
| `location /assets/` | 带 hash 的静态资源缓存 1 年 |
| `location = /index.html` | 入口页不缓存，发版立即生效 |
| `location /api/` | 反代到后端，保留 `/api` 前缀与真实客户端 IP |
| `location /` | `try_files ... /index.html`，刷新 `/domain/settings` 不会 404 |
| `gzip` | JS/CSS/JSON 压缩 |
| 安全头 | `nosniff` / `SAMEORIGIN` / `Referrer-Policy` |

改完配置后：

```bash
ssh root@47.117.19.78 "nginx -t && systemctl reload nginx"
```

---

## 四、HTTPS（有域名时）

```bash
# 安装 certbot
ssh root@47.117.19.78 "apt-get install -y certbot python3-certbot-nginx"

# 签发并自动改写 nginx 配置（会加 443 server 块与跳转）
ssh root@47.117.19.78 "certbot --nginx -d your-domain.com -d www.your-domain.com"

# 自动续期由 systemd timer 负责，验证
ssh root@47.117.19.78 "systemctl list-timers | grep certbot"
```

签发后把 `nginx/wedding.conf` 里的 `server_name _;` 改成你的域名并重新部署配置，
否则 IP 直连与 HTTPS 会落到不同 server 块。想强制 HTTPS，可在 80 的 server 块加：

```nginx
return 301 https://$host$request_uri;
```

---

## 五、验证清单

```powershell
# 1. 首页
curl.exe -I http://47.117.19.78/

# 2. 静态资源缓存头（应包含 max-age=31536000）
curl.exe -I http://47.117.19.78/assets/<构建产物里的文件名>.js

# 3. 接口（经 nginx 到后端）
curl.exe http://47.117.19.78/api/ping

# 4. SPA 深链刷新不 404
curl.exe -I http://47.117.19.78/domain/settings

# 5. 登录页能打开并登录成功
```

服务器本机排查：

```bash
systemctl status nginx --no-pager
systemctl status wedding-back --no-pager
tail -n 100 /var/log/nginx/wedding.error.log
journalctl -u wedding-back -n 100 --no-pager
curl -v http://127.0.0.1/api/ping
```

---

## 六、回滚

前端保留最近 5 个版本：

```bash
ssh root@47.117.19.78 "ls -1dt /opt/wedding-console/releases/*"

# 切回某个版本并重载
ssh root@47.117.19.78 "ln -sfn /opt/wedding-console/releases/20261204103000 /opt/wedding-console/current && systemctl reload nginx"
```

后端回滚：重新执行 `deploy.ps1` 发布上一个提交构建出的 jar；jar 在 `target/wedding-back.jar`。

---

## 七、常见问题

| 现象 | 原因 / 处理 |
| --- | --- |
| 502 Bad Gateway | 后端没起或端口不对：`systemctl status wedding-back`、`curl 127.0.0.1:8080/api/ping`。若刚把后端改成只监听本机，确认它确实在跑 |
| 访问 IP 是 nginx 默认页 | 站点没启用：确认 `/etc/nginx/sites-enabled/wedding.conf` 软链存在、默认站点已删，`nginx -t` 后 reload |
| 刷新子路由 404 | 缺少 `try_files ... /index.html`，检查 `location /` |
| 静态资源 403 | 发布目录权限不对：`/opt/wedding-console` 755，文件 644（发布脚本会自动设置） |
| 登录接口 404 | 代理路径配错，`proxy_pass` 不能带尾部 `/`，否则会去掉 `/api` 前缀 |
| 上传大文件 413 | 调大 `client_max_body_size` |
| HTTPS 证书签发失败 | 域名未解析到本机、80 端口未放行，或安全组未开 443 |
| 前端改了但页面没变 | `index.html` 被缓存；本站已设 `expires -1`，强刷一次即可 |
| 8080 还能被公网访问 | 安全组关闭 8080；后端已默认只监听 `127.0.0.1` |

---

## 八、安全建议

- [ ] 安全组只开 22 / 80 / 443；3306、8080 关闭。
- [ ] `.env` 权限 600，`TOKEN_SECRET` 用强随机值，`SEED_ENABLED=false`。
- [ ] 首次登录后修改房东密码；不要继续用默认种子账号。
- [ ] MySQL 用户只允许 `127.0.0.1`，不使用 `'user'@'%'`。
- [ ] 有域名后上 HTTPS，并考虑加 `Strict-Transport-Security`。
- [ ] 定期 `journalctl` 与 `/var/log/nginx/wedding.error.log` 巡检。
