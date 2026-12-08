#!/usr/bin/env bash
# 服务器初始化脚本：安装 JDK 21、创建运行用户/目录、安装 systemd 服务、按需开启 swap。
# 在服务器上以 root 执行：
#   sudo bash deploy/bootstrap-server.sh [可选: 已上传的 jar 路径]
set -euo pipefail

APP_USER="wedding"
APP_DIR="/opt/wedding-back"
LOG_DIR="/var/log/wedding-back"
JAR_SRC="${1:-}"

if [[ $EUID -ne 0 ]]; then
    echo "请用 root 执行：sudo bash deploy/bootstrap-server.sh" >&2
    exit 1
fi

echo "==> 安装 OpenJDK 21（运行时即可，无需 JDK）"
apt-get update -y
DEBIAN_FRONTEND=noninteractive apt-get install -y openjdk-21-jre-headless curl

echo "==> 创建运行用户 ${APP_USER}"
if ! id -u "$APP_USER" >/dev/null 2>&1; then
    useradd --system --home-dir "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
fi

echo "==> 创建目录 ${APP_DIR} / ${LOG_DIR}"
install -d -o "$APP_USER" -g "$APP_USER" -m 0755 "$APP_DIR"
install -d -o "$APP_USER" -g "$APP_USER" -m 0755 "$LOG_DIR"

if [[ -n "$JAR_SRC" && -f "$JAR_SRC" ]]; then
    echo "==> 安装 jar：${JAR_SRC}"
    install -o "$APP_USER" -g "$APP_USER" -m 0644 "$JAR_SRC" "$APP_DIR/app.jar"
fi

if [[ ! -f "$APP_DIR/.env" ]]; then
    echo "==> 生成 ${APP_DIR}/.env 模板"
    cat >"$APP_DIR/.env" <<'ENVEOF'
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=wedding_back
DB_USER=wedding
DB_PASSWORD=change-me
SERVER_PORT=8080
DB_POOL_MAX=5
LOG_PATH=/var/log/wedding-back
# 生产必须换成足够长的随机串，否则登录凭证可被伪造
TOKEN_SECRET=change-me-to-a-long-random-string
SEED_ENABLED=false
# 由 nginx 反代时保持 127.0.0.1；临时直连调试可设 0.0.0.0
SERVER_ADDRESS=127.0.0.1
ENVEOF
    chown "$APP_USER:$APP_USER" "$APP_DIR/.env"
    chmod 0600 "$APP_DIR/.env"
fi

echo "==> 安装 systemd 服务"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
install -m 0644 "$SCRIPT_DIR/wedding-back.service" /etc/systemd/system/wedding-back.service
systemctl daemon-reload
systemctl enable wedding-back.service >/dev/null

echo "==> 检查 swap（2G 内存建议 2G swap，避免 OOM）"
if [[ ! -f /swapfile ]]; then
    fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048
    chmod 0600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
    grep -q '^vm.swappiness' /etc/sysctl.conf || echo 'vm.swappiness=10' >>/etc/sysctl.conf
    echo "已创建 2G swap"
fi

cat <<'DONE'

初始化完成。接下来：
  1) 建库建用户： sudo mysql < sql/init-database.sql   （先把文件里的 CHANGE_ME 改成强密码）
  2) 填写配置：   sudo nano /opt/wedding-back/.env      （DB_PASSWORD、TOKEN_SECRET 必改）
  3) 启动服务：   sudo systemctl start wedding-back
  4) 查看状态：   sudo systemctl status wedding-back --no-pager
  5) 验证接口：   curl http://127.0.0.1:8080/api/ping
  6) 安装 nginx： 见仓库根目录 deploy/README.md（前端与 /api 统一入口）
DONE
