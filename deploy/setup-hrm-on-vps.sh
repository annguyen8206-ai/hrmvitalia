#!/bin/bash
set -euo pipefail

# ============================================================
# Vitalia HRM — Setup trên VPS đã có Docker (anonmed-nginx)
# Chạy bằng root trên VPS: bash setup-hrm-on-vps.sh
# ============================================================

APP_DIR="/opt/vitalia-hrm"
DEPLOY_USER="deploy"
DB_NAME="vitalia_hrm"
DB_USER="hrm_app"
NGINX_CONF_DIR="/root/anonmed/docker/nginx/conf.d"

echo "=== [1/6] Cài Node.js 20 LTS ==="
if command -v node &>/dev/null && [[ "$(node -v)" == v20* ]]; then
  echo "Node.js 20 đã có: $(node -v)"
else
  apt remove -y nodejs libnode109 2>/dev/null || true
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt install -y nodejs
fi
echo "Node $(node -v) | npm $(npm -v)"

echo "=== [2/6] Cài PM2 ==="
npm install -g pm2
echo "PM2 $(pm2 -v)"

echo "=== [3/6] Cài MySQL 8 ==="
if command -v mysql &>/dev/null; then
  echo "MySQL đã có: $(mysql --version)"
else
  export DEBIAN_FRONTEND=noninteractive
  apt install -y mysql-server
  systemctl enable mysql
  systemctl start mysql
fi

echo "--- Tạo database + user ---"
DB_PASS=$(openssl rand -base64 24 | tr -d '=/+' | head -c 32)
mysql -u root <<SQL
CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
DROP USER IF EXISTS '${DB_USER}'@'localhost';
CREATE USER '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS}';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost';
FLUSH PRIVILEGES;
SQL

mysql -u root "${DB_NAME}" <<SQL
CREATE TABLE IF NOT EXISTS hrm_state (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  data LONGTEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
SQL
echo "DB: ${DB_NAME} | User: ${DB_USER} | Pass: ${DB_PASS}"

echo "=== [4/6] Tạo user deploy + thư mục app ==="
id -u "${DEPLOY_USER}" &>/dev/null || useradd -m -s /bin/bash "${DEPLOY_USER}"
mkdir -p "${APP_DIR}"/{data,uploads/contracts,uploads/attendance,deploy}
chown -R "${DEPLOY_USER}:${DEPLOY_USER}" "${APP_DIR}"

cat > "${APP_DIR}/.env" <<ENV
NODE_ENV=production
PORT=3100
DB_CLIENT=mysql
DB_HOST=localhost
DB_PORT=3306
DB_NAME=${DB_NAME}
DB_USER=${DB_USER}
DB_PASSWORD=${DB_PASS}
SESSION_TTL_HOURS=720
TRUST_PROXY=true
OFFICE_IPS=
ALLOW_LOCAL_IPS=false
AUTO_REGISTER_DEVICES=false
ENV
chown "${DEPLOY_USER}:${DEPLOY_USER}" "${APP_DIR}/.env"
chmod 600 "${APP_DIR}/.env"

echo "=== [5/6] Thêm nginx config cho HRM ==="
cat > "${NGINX_CONF_DIR}/hrm.conf" <<'NGINX'
# Vitalia HRM — proxy → host port 3100
# HTTP (certbot sẽ thêm HTTPS sau)
server {
    listen 80;
    listen [::]:80;
    server_name hrm.vitaliahmd.com;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        proxy_pass http://host.docker.internal:3100;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        client_max_body_size 10M;
    }

    location ~* \.(css|js|png|jpg|jpeg|gif|ico|svg|woff2?)$ {
        proxy_pass http://host.docker.internal:3100;
        proxy_set_header Host $host;
        expires 7d;
        add_header Cache-Control "public, immutable";
    }
}
NGINX

# Kiểm tra host.docker.internal có hoạt động không
if ! docker exec anonmed-nginx getent hosts host.docker.internal &>/dev/null; then
  echo "host.docker.internal không có, dùng IP host thay thế..."
  HOST_IP=$(ip -4 addr show docker0 | grep -oP '(?<=inet\s)\d+(\.\d+){3}')
  sed -i "s|host.docker.internal|${HOST_IP}|g" "${NGINX_CONF_DIR}/hrm.conf"
  echo "Đã thay bằng IP: ${HOST_IP}"
fi

docker exec anonmed-nginx nginx -t && docker exec anonmed-nginx nginx -s reload
echo "nginx reloaded OK"

echo "=== [6/6] PM2 startup ==="
env PATH="$PATH:/usr/bin" pm2 startup systemd -u "${DEPLOY_USER}" --hp "/home/${DEPLOY_USER}" 2>/dev/null || true

# Setup SSH key cho user deploy (cho GitHub Actions)
sudo -u "${DEPLOY_USER}" bash -c '
  mkdir -p ~/.ssh && chmod 700 ~/.ssh
  if [ ! -f ~/.ssh/github_deploy ]; then
    ssh-keygen -t ed25519 -f ~/.ssh/github_deploy -N "" -C "github-actions-deploy"
    cat ~/.ssh/github_deploy.pub >> ~/.ssh/authorized_keys
    chmod 600 ~/.ssh/authorized_keys
  fi
'

echo ""
echo "============================================"
echo "  SETUP XONG!"
echo "============================================"
echo ""
echo "  App dir:   ${APP_DIR}"
echo "  DB:        ${DB_NAME} / ${DB_USER} / ${DB_PASS}"
echo "  nginx:     hrm.vitaliahmd.com → :3100"
echo ""
echo "  SSH key cho GitHub Actions:"
sudo -u "${DEPLOY_USER}" cat /home/${DEPLOY_USER}/.ssh/github_deploy
echo ""
echo "  Bước tiếp:"
echo "  1. Trỏ DNS hrm.vitaliahmd.com → $(curl -s ifconfig.me)"
echo "  2. Export data từ hosting cũ"
echo "  3. SCP code + import data"
echo "  4. pm2 start server.js --name vitalia-hrm"
echo "  5. Chạy certbot trong Docker cho SSL"
echo "============================================"
