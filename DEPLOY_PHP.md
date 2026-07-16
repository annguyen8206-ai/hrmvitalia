# Deploy HRM trên PHP hosting

## Yêu cầu hosting

- PHP 8.1 trở lên, tốt nhất PHP 8.2/8.3/8.4.
- Bật extension `pdo_mysql`.
- Có MySQL/MariaDB.
- Apache có `.htaccess` và `mod_rewrite`.
- Domain/subdomain `hrm.vitaliahmd.com` trỏ vào thư mục chứa file `index.html`.

## File cần upload

Upload toàn bộ nội dung trong thư mục `public/` lên document root của subdomain:

```text
public_html/
  index.html
  login.html
  wifi-checkin.html
  app.js
  styles.css
  login.css
  wifi.css
  .htaccess
  api/
    index.php
    config.php
```

Không cần upload `server.js`, `node_modules`, `package.json`, `data/` nếu chạy theo phương án PHP hosting.

## Cấu hình database

Tạo file `public/api/config.php` theo mẫu `public/api/config.example.php`.

```php
<?php
return [
    'db_host' => 'localhost',
    'db_port' => 3306,
    'db_name' => 'ten_database',
    'db_user' => 'ten_user',
    'db_password' => 'mat_khau',
    'state_table' => 'hrm_state',
    'office_ips' => ['IP_TINH_VAN_PHONG'],
    'allow_local_ips' => false,
    'auto_register_devices' => false,
    'require_mobile_device' => true,
    'trust_proxy' => false,
];
```

Database phải có bảng `hrm_state` với dòng dữ liệu `id = main`. Nếu bạn đang dùng database đã seed trước đó thì không cần import lại.

SQL tạo bảng:

```sql
CREATE TABLE IF NOT EXISTS hrm_state (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  data LONGTEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

## Kiểm tra sau khi upload

1. Mở `https://hrm.vitaliahmd.com/api/health`.
2. Nếu đúng sẽ trả JSON có `ok: true`.
3. Mở `https://hrm.vitaliahmd.com/login.html`.
4. Đăng nhập bằng tài khoản HR/admin hoặc mã nhân viên.

## Cấu hình chấm công WiFi

Trong `public/api/config.php`, bắt buộc điền IP tĩnh văn phòng:

```php
'office_ips' => ['103.xxx.xxx.xxx'],
```

IP văn phòng hiện tại đã cấu hình trong `public/api/config.php`:

```php
'office_ips' => ['115.78.232.0'],
```

Nếu có nhiều cơ sở:

```php
'office_ips' => ['103.xxx.xxx.xxx', '115.xxx.xxx.xxx'],
```

Khi `auto_register_devices` là `false`, thiết bị mới sẽ không được chấm công ngay. Hệ thống tạo yêu cầu duyệt thiết bị để HR xử lý trong mục Log chấm công.

Giữ `trust_proxy` là `false` nếu domain trỏ thẳng về hosting. Chỉ bật `true` khi chắc chắn website chạy sau Cloudflare/reverse proxy đáng tin cậy.

## Lưu ý hiện tại

- Bản PHP dùng cùng mô hình dữ liệu `hrm_state` để chuyển nhanh từ bản Node sang PHP hosting.
- Upload file scan hợp đồng local đã tắt theo hướng deploy PHP hosting.
- Xuất bảng lương hiện đang dùng CSV UTF-8 để Excel mở được ổn định trên shared hosting. Muốn xuất `.xlsx` nhiều sheet đẹp cần thêm thư viện PHP spreadsheet hoặc chuyển sang backend có Composer.
