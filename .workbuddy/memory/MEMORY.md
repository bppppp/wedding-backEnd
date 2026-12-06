# 项目长期笔记 · wedding-backEnd

## 仓库地图
- `wedding-back`：Java 21 / Spring Boot 4 / MySQL 8 / Flyway 后端接口。当前是 gitlink（160000 eb26688）但缺 `.gitmodules`、目录为空 → 后端代码未拉取，本地起不来。
- `wedding-console`：Vue 3 + TS + Vite + Element Plus 管理后台（域/账号/宾客白名单），`/api` 代理到 127.0.0.1:8080，dev 端口 5173。
- `deploy/`：nginx + systemd 部署脚本与文档，目标服务器 47.117.19.78。
- `wedding/`：移动端结婚请柬 H5，**未纳入 git、README 未登记**，从 `D:/wedding` 复制而来，两份内容一致。Vue 3 + Vite 8 + Vant 4 + Three.js/GSAP；首屏 `/` 是独立全屏 3D 封面，`/main` 是 4 Tab 主框架。详见 `wedding/.workbuddy/memory/MEMORY.md`（设计约定）与 2026-12-03.md（实现记录）。

## 首屏动画方案（已定案）
- 首屏四个角色（新娘挥手 / 新郎点赞 / 猫低头理毛 / 点狗时新娘摸狗头）采用**自研 L3 网格蒙皮**，非贴片、非 L2 剪纸。
- 运行时在 `wedding/src/skin/`（types / math / stage / actor），资产由 `.tmp-img/build-skin.js` 从 `.tmp-img/parts.json`（部件定义单一数据源）自动生成网格 + 骨骼权重；2D 双四元数蒙皮（DQS）保体积，CPU 蒙皮 + 单张 WebGL 画布。
- 改部件/关节/覆盖规则只动 `parts.json` 后重跑 `build-skin.js`；验收用 `.tmp-img/accept-l3.js`（CDP，17 项），调试脚本 `shot.js` / `zoom.js` / `leak.js` / `underview.js` / `crop.js` / `rect.js` 均在 `.tmp-img/`。
- 完整实现记录与踩坑见 `.workbuddy/memory/2026-12-05.md`。

## 端口约定
- 5173 是前端默认端口，`wedding/` 与 `wedding-console/` 共用，同时只能跑一个；启动请柬前应确认 5173 上没有 console 或 `D:/wedding` 旧实例。
- 请柬启动：`cd wedding && npm run dev`（host 0.0.0.0，局域网可访问）。校验：`npm run typecheck` / `npm run build`。

## 已知问题
- `wedding/` 尚未加入版本控制；婚礼基础信息在 CoverView.vue 与 stores/wedding.ts 两处占位且不一致。
- Vite 缓存跨目录复制会触发重新优化，删除 `deps_temp_*` 可能被沙箱批量删除保护拦截；清理残留缓存目录后启动即可。
