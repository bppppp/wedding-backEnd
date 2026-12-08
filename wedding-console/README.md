# wedding-console

婚礼域管理后台前端，配套后端 [`../wedding-back`](../wedding-back)。Vue 3 + TypeScript + Vite + Element Plus。

![登录](docs/screenshots/01-login.png)

## 一、先理解模型

| 概念 | 说明 |
| --- | --- |
| **房东 LANDLORD** | 超级账号。拥有全部域的权限，管理组会、域与所有账号。 |
| **租户 TENANT** | 一对新人。只能进入被授权的域，在自己的域里做婚礼配置。 |
| **域 DOMAIN** | 一个域 = 一个组会 = 一对新人的独立空间。新建组会即开域，域标识全局唯一。 |
| **有效域** | 账号被授权可进入的域集合（`t_account_domain`）。租户至少一个，房东不需要授权。 |
| **房东域** | 房东登录后的默认管理空间（不绑定某场婚礼）。侧边栏是 域管理 / 账号管理 / 域配置 / 个人中心。 |
| **租户域** | 一对新人的婚礼域。房东切进来后与新人看到的一致，只保留 域配置 / 宾客名单 / 个人中心。 |

权限规则：

- 房东：默认落在房东域；可切换到任意租户域查看，房东域下的管理菜单在租户域中隐藏。
- 租户：只可见被授权的域；没有房东域，也没有域管理与账号管理。
- 后端对每个域接口都校验 `accountId → domainId` 的授权关系，前端隐藏入口只是体验层。
- **域数据按当前域隔离**：域配置、宾客白名单、概览都绑定 `X-Domain-Id`；即使账号被授权多个域，也要先切换才能看到该域的数据，切换后页面自动重载。
- 租户的域列表只返回名字/标识等切换信息，婚期、场地等详情必须切到该域后单独获取。
- 建域/删域、账号管理这类管理操作只在房东域可用，房东在租户域里直接调接口会被拒绝。
- 右上角域切换会写入 `X-Domain-Id` 请求头；房东域不发这个头，`activeDomainId` 为空。
- 房东切到租户域后，概览收敛为该域视角（不展示全局账号数），后端也按域返回统计。

## 二、启动

### 1. 先启动后端

```powershell
cd ..\wedding-back
# .env 里配好远程 MySQL（DB_HOST / DB_PORT / DB_NAME / DB_USER / DB_PASSWORD）
mvn spring-boot:run
```

后端默认 `http://127.0.0.1:8080`，首次启动 Flyway 会建表并初始化账号。

### 2. 再启动前端

```powershell
cd ..\wedding-console
npm install
npm run dev
```

打开 <http://127.0.0.1:5173>。开发服务器把 `/api` 代理到 `http://127.0.0.1:8080`，所以不用配 CORS。

### 3. 演示账号

| 角色 | 账号 | 密码 | 说明 |
| --- | --- | --- | --- |
| 房东 | `bppppp` | `bpppppwedding` | 超级账号，可见全部域 |
| 租户 | `couple` | `couple123` | 演示新人，只能进入 `demo-wedding` 域 |

> 由后端 `app.seed.enabled` / `app.seed.demo` 控制，只在本地 `local` profile 默认开启。登录后请尽快改密码。

## 三、页面

| 路由 | 页面 | 谁能看 | 功能 |
| --- | --- | --- | --- |
| `/login` | 登录 | 所有人 | 房东/租户登录，演示账号一键填充 |
| `/dashboard` | 概览 | 已登录 | 房东域看全局统计；租户域看该域视角 |
| `/domains` | 域管理 | 房东域 | 新建组会（可同时开通新人账号）、编辑、删除、进入配置 |
| `/accounts` | 账号管理 | 房东域 | 搜索筛选、创建账号（多选有效域）、改角色、改密、停用、删除 |
| `/domain/settings` | 域配置 | 有域权限 | 租户域编辑婚礼信息；房东域下选择要配置的域 |
| `/domain/guests` | 宾客名单 | 租户域 | 维护受邀宾客白名单，姓名域内唯一 |
| `/profile` | 个人中心 | 已登录 | 账号信息、有效域、修改密码 |

右上角是**域切换**：房东可以在「房东域」和任意租户域之间切换，租户只能看到被授权的域。

房东域（管理空间，侧边栏有域管理 / 账号管理）：

![房东域](docs/screenshots/12-landlord-domain.png)

房东切到租户域后，侧边栏与概览都变成该域的视角（管理菜单隐藏）：

![房东切到租户域](docs/screenshots/13-tenant-domain-view.png)

## 四、界面

| 概览 | 域管理 |
| --- | --- |
| ![房东概览](docs/screenshots/02-dashboard-landlord.png) | ![域管理](docs/screenshots/03-domain-list.png) |

| 新建组会 | 账号管理 |
| --- | --- |
| ![新建组会](docs/screenshots/04-domain-create-dialog.png) | ![账号管理](docs/screenshots/05-account-list.png) |

| 新建账号（选择有效域） | 域配置 |
| --- | --- |
| ![新建账号](docs/screenshots/06-account-create-dialog.png) | ![域配置](docs/screenshots/07-domain-settings.png) |

租户登录后只能看到自己的域，侧边栏没有域管理与账号管理：

![租户概览](docs/screenshots/08-dashboard-tenant.png)

域内的宾客白名单（姓名作为域内唯一 key）：

![宾客白名单](docs/screenshots/11-guest-whitelist.png)

线上部署后（nginx 80 端口，`/api` 反代到 `127.0.0.1:8080`）：

![线上概览](docs/screenshots/09-production-dashboard.png)

![线上域管理](docs/screenshots/10-production-domains.png)

### 移动端

宽度小于 1080px 时，侧边栏收成抽屉：顶栏出现汉堡按钮，点开是完整菜单（品牌、导航、当前角色），点遮罩或右上角 × 收起；内容区占满屏幕。

| 手机概览 | 侧边抽屉 |
| --- | --- |
| ![手机概览](docs/screenshots/14-mobile-dashboard.png) | ![侧边抽屉](docs/screenshots/16-mobile-drawer.png) |

列表在 1280px 以下从表格切换为卡片，手机上是单列，平板/小笔记本上自动排成 2–3 列：

![手机域管理](docs/screenshots/15-mobile-domains.png)

断点：

- `<= 1280px`：域管理 / 账号管理 / 宾客名单 / 概览最近组会 → 卡片列表
- `<= 1080px`：侧边栏变抽屉 + 顶栏紧凑 + 内容全宽
- `<= 900px`：面板/弹窗内边距收紧，弹窗宽度 92%
- `<= 640px`：页头按钮通栏、筛选条件单列、统计卡两列、表单单列

## 五、目录结构

```
src/
├── api/            # axios 封装：http.ts 负责 token / X-Domain-Id / 统一错误
├── components/     # DomainSwitcher 右上角域切换
├── composables/    # useMediaQuery：移动端表格→卡片切换
├── layouts/        # AdminLayout 侧边栏 + 顶栏（移动端抽屉）
├── router/         # 路由与登录、房东权限守卫
├── stores/         # Pinia：登录态、当前域、可访问域
├── styles/         # 全局主题（鼠尾草绿 + 象牙白 + 哑光金，Quiet Luxury）
├── utils/          # 日期与新人名称格式化
├── views/          # 登录 / 概览 / 域管理 / 账号管理 / 域配置 / 宾客名单 / 个人中心
├── types.ts        # 与后端 record/view 对应的类型
└── main.ts
```

## 六、构建

```powershell
npm run typecheck   # vue-tsc 类型检查
npm run build       # 产物在 dist/
```

## 七、端到端冒烟（可选）

前后端都启动后，可以用脚本跑一遍真实浏览器流程（登录、建房、切域、授权、租户隔离、清理）：

```powershell
pip install playwright
python e2e/smoke.py
```

脚本默认使用本机 Edge（`channel="msedge"`），不需要额外下载浏览器。运行前会自动清理遗留的 E2E 测试数据。

## 八、接口对照

| 前端调用 | 后端 |
| --- | --- |
| `POST /api/auth/login` | 登录，返回 token + session |
| `GET /api/auth/me` | 当前账号、可见域、当前域 |
| `PUT /api/auth/password` | 修改自己的密码 |
| `GET /api/domains` | 可见域列表 |
| `POST /api/domains` | 新建组会（可选开通新人账号） |
| `PUT /api/domains/{id}` | 修改域（租户仅限婚礼信息） |
| `DELETE /api/domains/{id}` | 删除域（房东） |
| `GET /api/domains/{id}/guests` | 域内宾客白名单 |
| `POST/PUT/DELETE /api/domains/{id}/guests` | 新增 / 修改 / 移除宾客（姓名域内唯一） |
| `GET/POST/PUT/DELETE /api/accounts` | 账号管理（房东） |
| `GET /api/dashboard/summary` | 概览统计 |

## 九、部署

生产环境由 nginx 提供：静态文件直接返回，`/api` 反向代理到后端（同源，无需 CORS）。

- 完整步骤（nginx 配置、HTTPS、回滚、排错）：[../deploy/README.md](../deploy/README.md)
- 前端原子发布：`.\deploy\deploy-console.ps1`（构建 → 上传 → 切换 `current` 软链 → reload nginx）
- 前后端一起发：`.\deploy\deploy-all.ps1`

前端使用相对路径 `/api`，构建产物可直接部署到域名根目录，不需要改环境变量。
