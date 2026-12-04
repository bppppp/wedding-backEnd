#!/usr/bin/env bash
# 服务器首次安装 nginx，并把 Wedding Console 站点接进来。
# 在服务器上以 root 执行：
#   scp -r deploy root@<服务器IP>:/tmp/wedding-deploy
#   ssh root@<服务器IP> "bash /tmp/wedding-deploy/bootstrap-nginx.sh"
set -euo pipefail

SITE_ROOT="/opt/wedding-console"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ $EUID -ne 0 ]]; then
    echo "请用 root 执行：bash bootstrap-nginx.sh" >&2
    exit 1
fi

echo "==> 安装 nginx"
apt-get update -y
DEBIAN_FRONTEND=noninteractive apt-get install -y nginx curl

echo "==> 创建前端发布目录 ${SITE_ROOT}"
install -d -m 0755 "$SITE_ROOT" "$SITE_ROOT/releases"
if [[ ! -e "$SITE_ROOT/current" ]]; then
    install -d -m 0755 "$SITE_ROOT/releases/placeholder"
    cat >"$SITE_ROOT/releases/placeholder/index.html" <<'HTML'
<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>Wedding Console</title></head>
<body style="font-family:system-ui;padding:48px;color:#333">
  <h1>Wedding Console</h1>
  <p>前端还没有发布。在本地执行 deploy\deploy-console.ps1 后再刷新。</p>
</body>
</html>
HTML
    ln -sfn "$SITE_ROOT/releases/placeholder" "$SITE_ROOT/current"
    echo "    已放占位页，避免首次访问 404"
fi

echo "==> 安装站点配置"
install -m 0644 "$SCRIPT_DIR/nginx/wedding.conf" /etc/nginx/sites-available/wedding.conf
ln -sfn /etc/nginx/sites-available/wedding.conf /etc/nginx/sites-enabled/wedding.conf
rm -f /etc/nginx/sites-enabled/default

echo "==> 校验并重启 nginx"
nginx -t
systemctl enable nginx >/dev/null 2>&1 || true
systemctl restart nginx
systemctl is-active nginx

# 如果服务器开了 ufw，放行 HTTP/HTTPS
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
    echo "==> ufw 放行 Nginx Full"
    ufw allow 'Nginx Full' >/dev/null || true
fi

cat <<'DONE'

nginx 已就绪：
  - 站点配置：/etc/nginx/sites-available/wedding.conf
  - 前端目录：/opt/wedding-console/current
  - 后端代理：/api/ -> 127.0.0.1:8080

接下来：
  1) 确认后端在跑：curl http://127.0.0.1:8080/api/ping
  2) 本地发布前端：.\deploy\deploy-console.ps1
  3) 浏览器访问：http://<服务器IP>/
DONE
