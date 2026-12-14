#!/bin/bash
set -euo pipefail

# ============================================================
# Vitalia HRM — VPS Setup Script
# Chạy trên VPS Ubuntu 22.04/24.04 mới tinh, bằng root
# Usage: bash setup-vps.sh <domain>
# Ví dụ: bash setup-vps.sh hrm.vitaliahmd.com
# ============================================================

DOMAIN="${1:?Usage: bash setup-vps.sh <domain>}"
APP_DIR="/opt/vitalia-hrm"
DEPLOY_USER="deploy"
DB_NAME="vitalia_hrm"
DB_USER="hrm_app"

echo "=== [1/7] Cập nhật hệ thống ==="
apt update && apt upgrade -y

echo "=== [2/7] Cài Node.js 20 LTS ==="
if ! command -v node &>/dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt install -y nodejs
fi
echo "Node $(node -v) | npm $(npm -v)"

echo "=== [3/7] Cài PM2 ==="
npm install -g pm2

echo "=== [4/7] Cài MySQL 8 ==="
if ! command -v mysql &>/dev/null; then
  apt install -y mysql-server
  systemctl enable mysql
  systemctl start mysql
fi

echo "--- Tạo database + user MySQL ---"
DB_PASS=$(openssl rand -base64 24 | tr -d '=/+' | head -c 32)
mysql -u root <<SQL
CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS}';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost';
FLUSH PRIVILEGES;
SQL
echo "MySQL user: ${DB_USER}"
echo "MySQL pass: ${DB_PASS}"
echo "  (Lưu lại mật khẩu này! Sẽ dùng trong .env)"

echo "--- Tạo bảng hrm_state ---"
mysql -u root "${DB_NAME}" <<SQL
CREATE TABLE IF NOT EXISTS hrm_state (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  data LONGTEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
SQL

echo "=== [5/7] Cài nginx + Certbot ==="
apt install -y nginx certbot python3-certbot-nginx
systemctl enable nginx

cat > /etc/nginx/sites-available/vitalia-hrm <<NGINX
server {
    listen 80;
    server_name ${DOMAIN};

    location / {
        proxy_pass http://127.0.0.1:3100;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";

        client_max_body_size 10M;
    }
}
NGINX

ln -sf /etc/nginx/sites-available/vitalia-hrm /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

echo "--- Lấy SSL cert (Let's Encrypt) ---"
echo "  Đảm bảo DNS A record cho ${DOMAIN} đã trỏ về IP VPS này!"
read -p "  DNS đã trỏ đúng? (y/n): " dns_ok
if [[ "$dns_ok" == "y" ]]; then
  certbot --nginx -d "${DOMAIN}" --non-interactive --agree-tos --register-unsafely-without-email
  echo "SSL OK"
else
  echo "  Bỏ qua SSL. Chạy sau: certbot --nginx -d ${DOMAIN}"
fi

echo "=== [6/7] Tạo user deploy + thư mục app ==="
id -u "${DEPLOY_USER}" &>/dev/null || useradd -m -s /bin/bash "${DEPLOY_USER}"
mkdir -p "${APP_DIR}"/{data,uploads/contracts,uploads/attendance}
chown -R "${DEPLOY_USER}:${DEPLOY_USER}" "${APP_DIR}"

echo "--- Tạo .env ---"
cat > "${APP_DIR}/.env" <<ENV
NODE_ENV=production
PORT=3100

# Database
DB_CLIENT=mysql
DB_HOST=localhost
DB_PORT=3306
DB_NAME=${DB_NAME}
DB_USER=${DB_USER}
DB_PASSWORD=${DB_PASS}

# Session
SESSION_TTL_HOURS=720

# Proxy
TRUST_PROXY=true

# Chấm công WiFi — thay bằng IP public văn phòng thật
OFFICE_IPS=

# Thiết bị
ALLOW_LOCAL_IPS=false
AUTO_REGISTER_DEVICES=false
ENV
chown "${DEPLOY_USER}:${DEPLOY_USER}" "${APP_DIR}/.env"
chmod 600 "${APP_DIR}/.env"

echo "=== [7/7] Setup PM2 startup ==="
env PATH="$PATH:/usr/bin" pm2 startup systemd -u "${DEPLOY_USER}" --hp "/home/${DEPLOY_USER}"

echo ""
echo "============================================"
echo "  VPS SETUP XONG!"
echo "============================================"
echo ""
echo "  Domain:    ${DOMAIN}"
echo "  App dir:   ${APP_DIR}"
echo "  User:      ${DEPLOY_USER}"
echo "  DB name:   ${DB_NAME}"
echo "  DB user:   ${DB_USER}"
echo "  DB pass:   ${DB_PASS}"
echo ""
echo "  Bước tiếp:"
echo "  1. Setup SSH key cho user deploy (cho GitHub Actions)"
echo "  2. Export data từ hosting cũ (chạy export_data.php)"
echo "  3. Import data vào VPS (node deploy/import-data.js)"
echo "  4. Deploy code: cp hoặc push GitHub"
echo "  5. Cập nhật OFFICE_IPS trong .env"
echo "  6. pm2 start server.js --name vitalia-hrm --time"
echo "============================================"
