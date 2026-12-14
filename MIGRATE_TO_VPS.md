# Chuyển Vitalia HRM từ PHP Hosting sang VPS

Hướng dẫn migration từ shared hosting (hrm.vitaliahmd.com, PHP) sang VPS riêng (Node.js).

## Tổng quan

```
Hosting cũ (PHP)          VPS mới (Node.js)
┌──────────────┐          ┌───────────────────────┐
│ PHP 8.4      │  export  │ nginx (HTTPS)         │
│ MySQL        │ ──────►  │ PM2 → server.js :3100 │
│ Apache       │  import  │ MySQL 8               │
└──────────────┘          └───────────────────────┘
```

**Thời gian downtime dự kiến:** ~15 phút (chỉ lúc đổi DNS).

---

## Bước 1: Chuẩn bị VPS

**Yêu cầu tối thiểu:** Ubuntu 22.04/24.04, 1 vCPU, 1GB RAM, 20GB disk.

SSH vào VPS bằng root, chạy script setup tự động:

```bash
# Upload script lên VPS
scp deploy/setup-vps.sh root@<VPS_IP>:/root/

# SSH vào VPS và chạy
ssh root@<VPS_IP>
bash setup-vps.sh hrm.vitaliahmd.com
```

Script sẽ cài: Node.js 20, PM2, MySQL 8, nginx, Certbot, tạo user `deploy`, tạo database, tạo `.env`.

**Lưu lại mật khẩu MySQL** mà script in ra cuối cùng.

---

## Bước 2: Setup SSH key cho GitHub Actions

Trên VPS:

```bash
# Tạo SSH key cho user deploy
sudo -u deploy ssh-keygen -t ed25519 -f /home/deploy/.ssh/github_deploy -N ""
cat /home/deploy/.ssh/github_deploy.pub >> /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys

# Lấy private key → paste vào GitHub Secret
cat /home/deploy/.ssh/github_deploy
```

Trên GitHub repo → **Settings → Secrets and variables → Actions**, tạo:

| Secret | Giá trị |
|---|---|
| `VPS_HOST` | IP hoặc domain VPS |
| `VPS_USER` | `deploy` |
| `VPS_SSH_KEY` | Toàn bộ nội dung private key |
| `VPS_PORT` | Cổng SSH (mặc định 22, tùy chọn) |
| `VPS_APP_DIR` | `/opt/vitalia-hrm` (tùy chọn) |

---

## Bước 3: Export data từ hosting cũ

1. Mở file `deploy/export-data.php`, đổi `$EXPORT_TOKEN` thành chuỗi ngẫu nhiên.

2. Upload file lên hosting cũ vào thư mục `api/`:
   ```
   public/api/export-data.php
   ```

3. Mở trình duyệt:
   ```
   https://hrm.vitaliahmd.com/api/export-data.php?token=YOUR_TOKEN
   ```

4. Tải file `hrm-export-YYYYMMDD-HHMMSS.json` về máy.

5. **XÓA file export-data.php khỏi hosting ngay!**

---

## Bước 4: Import data vào VPS

Upload file export lên VPS rồi chạy import:

```bash
# Upload export file + code lên VPS
scp hrm-export-*.json deploy@<VPS_IP>:/opt/vitalia-hrm/

# Upload code lần đầu
scp -r server.js package.json package-lock.json public/ deploy@<VPS_IP>:/opt/vitalia-hrm/

# SSH vào VPS
ssh deploy@<VPS_IP>
cd /opt/vitalia-hrm

# Cài dependencies
npm ci --omit=dev

# Import data
node deploy/import-data.js hrm-export-*.json
```

Script sẽ hỏi xác nhận nếu database đã có data.

---

## Bước 5: Khởi động app

```bash
# Trên VPS, user deploy
cd /opt/vitalia-hrm

# Cập nhật OFFICE_IPS trong .env
nano .env

# Start PM2
pm2 start server.js --name vitalia-hrm --time
pm2 save

# Test health
curl http://127.0.0.1:3100/api/health
# Phải trả về: {"ok":true,"service":"vitalia-hrm",...}
```

---

## Bước 6: Trỏ DNS

1. Vào quản lý DNS domain `vitaliahmd.com`.
2. Sửa A record cho `hrm.vitaliahmd.com` → IP VPS mới.
3. Chờ DNS propagate (5-30 phút).
4. Chạy SSL:
   ```bash
   sudo certbot --nginx -d hrm.vitaliahmd.com
   ```

---

## Bước 7: Kiểm tra

- [ ] Mở `https://hrm.vitaliahmd.com` → thấy trang login
- [ ] Đăng nhập bằng tài khoản admin → vào được dashboard
- [ ] Kiểm tra danh sách nhân viên → đủ data
- [ ] Kiểm tra bảng lương → đúng số liệu
- [ ] Thử chấm công WiFi từ điện thoại (tại văn phòng)
- [ ] Push một thay đổi nhỏ lên GitHub → kiểm tra Actions tự deploy

---

## Bước 8: Tắt hosting cũ

Sau khi VPS chạy ổn 1-2 tuần:

1. Tắt app trên hosting cũ (đổi tên `index.php` hoặc xóa)
2. Giữ MySQL hosting cũ thêm 1 tháng làm backup
3. Hủy hosting khi không cần nữa

---

## Rollback (nếu VPS lỗi)

Trỏ DNS `hrm.vitaliahmd.com` lại về IP hosting cũ. App PHP vẫn chạy bình thường (chưa tắt).

---

## File structure sau migration

```
/opt/vitalia-hrm/
├── .env                    ← Cấu hình (không nằm trong git)
├── server.js               ← Node.js backend
├── package.json
├── public/                 ← Frontend
│   ├── index.html
│   ├── login.html
│   ├── wifi-checkin.html
│   ├── app.js
│   └── ...
├── data/
│   └── hrm-db.json         ← Backup JSON (MySQL là primary)
└── uploads/
    ├── contracts/           ← Scan hợp đồng
    └── attendance/          ← Selfie chấm công
```
