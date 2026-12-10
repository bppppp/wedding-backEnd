# weddingCode

婚礼域管理系统的两个项目：

| 目录 | 技术栈 | 说明 |
| --- | --- | --- |
| [`wedding-back`](wedding-back) | Java 21 · Spring Boot 4 · MySQL 8 · Flyway | 后台接口：房东 / 租户 / 域模型、账号与授权、登录鉴权 |
| [`wedding-console`](wedding-console) | Vue 3 · TypeScript · Vite · Element Plus | 管理后台：概览、域管理、账号管理、域配置、右上角域切换 |

## 模型

- **房东 LANDLORD**：超级账号，默认进入「房东域」管理空间，拥有全部域，可切换查看任意租户域。
- **租户 TENANT**：一对新人，只能进入被授权的域。
- **房东域**：房东的管理空间（域管理 / 账号管理），不绑定婚礼；切到租户域后只保留该域能力。
- **域 DOMAIN**：一个组会 = 一个域 = 一对新人的独立空间；创建组会即开域，可同时开通新人账号。
- 账号创建时选择**有效域**，只能在有效域内操作；后端对每个域接口校验授权。

## 本地启动

```powershell
# 1. 后端（先配好 wedding-back/.env 里的远程 MySQL）
cd wedding-back
mvn spring-boot:run          # http://127.0.0.1:8080

# 2. 前端（另开一个终端）
cd wedding-console
npm install
npm run dev                  # http://127.0.0.1:5173
```

前端开发服务器把 `/api` 代理到 `127.0.0.1:8080`。

宾客请柬位于 `wedding`。本地在该目录运行 `npm run dev -- --port 5190`，再从管理端「请柬配置」打开当前域的宾客链接。链接中的 `?domain=域标识` 决定读取哪份请柬配置。

部署时在管理端构建环境中设置 `VITE_INVITATION_URL` 为宾客站正式地址，并在宾客站同源转发 `/api/public/invitations/` 到后端。独立站点也可用 `VITE_INVITATION_DOMAIN` 配置默认域。

## 部署

服务器上用 nginx 统一提供前端静态站与 `/api` 反向代理，Spring Boot 只监听 `127.0.0.1:8080`。

完整步骤（含 HTTPS、回滚、排错）见 [deploy/README.md](deploy/README.md)；nginx 配置与部署原理的逐段讲解见 [deploy/NGINX-AND-DEPLOY.md](deploy/NGINX-AND-DEPLOY.md)。首次部署：

```powershell
# 1) 服务器初始化（JDK、运行用户、systemd、swap）
scp -r wedding-back/deploy wedding-back/sql root@47.117.19.78:/tmp/wedding-deploy
ssh root@47.117.19.78 "bash /tmp/wedding-deploy/deploy/bootstrap-server.sh"

# 2) 装 nginx 并启用站点
scp -r deploy root@47.117.19.78:/tmp/wedding-deploy
ssh root@47.117.19.78 "bash /tmp/wedding-deploy/bootstrap-nginx.sh"

# 3) 一键发布后端 + 前端
.\deploy\deploy-all.ps1 -KeyPath C:\Users\10915\.ssh\id_ed25519
```

之后每次发版只需最后一条命令。

当前实例：<http://47.117.19.78/>（HTTP；接入域名后再用 certbot 上 HTTPS）。

## 演示账号

| 角色 | 账号 | 密码 |
| --- | --- | --- |
| 房东 | `bppppp` | `bpppppwedding` |
| 新人 | `couple` | `couple123` |

由后端首次启动自动创建（`app.seed.*`，本地默认开启），登录后请尽快修改密码。

更多说明见 [wedding-back/README.md](wedding-back/README.md) 与 [wedding-console/README.md](wedding-console/README.md)。
