# Vitalia HRM Deploy Notes

## Target Flow

1. Employee opens the mobile attendance portal.
2. Browser keeps a `device_id` fingerprint in localStorage.
3. App sends checkin/checkout to the VPS over HTTPS.
4. VPS reads the public client IP from the request.
5. VPS checks whether the IP is an approved office IP.
6. VPS checks whether the device is registered for that employee.
7. VPS checks whether the employee/device already checked in/out today.
8. If valid, VPS writes the attendance log to the database.
9. Admin views attendance data in the HRM web admin.

## Required Environment

Copy `.env.example` to the server environment and set:

```bash
NODE_ENV=production
PORT=3100
SESSION_TTL_HOURS=720
TRUST_PROXY=true
OFFICE_IPS=YOUR_OFFICE_PUBLIC_IP
ALLOW_LOCAL_IPS=false
AUTO_REGISTER_DEVICES=false
```

Use `OFFICE_IPS` for the public IP address of the office internet connection, not the internal WiFi IP. CIDR is supported:

```bash
OFFICE_IPS=203.0.113.10,198.51.100.0/24
```

## nginx HTTPS Proxy

Terminate HTTPS at nginx and proxy to Node:

```nginx
server {
  listen 443 ssl http2;
  server_name hrm.example.com;

  ssl_certificate /etc/letsencrypt/live/hrm.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/hrm.example.com/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:3100;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
  }
}
```

With `TRUST_PROXY=true`, the app reads the real client IP from `X-Forwarded-For`. Only enable this behind a trusted nginx proxy.

## Process Manager

Example with PM2:

```bash
pm2 start server.js --name vitalia-hrm --time
pm2 save
```

Health check:

```bash
curl https://hrm.example.com/api/health
```

## Real Database

For production, use a real database instead of the local JSON file.

Configured target for this deployment: MySQL.

Prepare these values before database migration:

```bash
DB_CLIENT=mysql
DB_HOST=localhost
DB_PORT=3306
DB_NAME=vnlmxujrhosting_hrm
DB_USER=vnlmxujrhosting_hrm_user
DB_PASSWORD=STRONG_PASSWORD
DATABASE_URL=mysql://vnlmxujrhosting_hrm_user:STRONG_PASSWORD@localhost:3306/vnlmxujrhosting_hrm
```

The current app still runs on `data/hrm-db.json`. The next deployment step is to add the MySQL adapter and migrate these collections to tables: employees, departments, sessions, attendance logs, device requests, leave requests, overtime requests, payroll records, contracts, notifications, and audit logs.

## Session Expiry

`SESSION_TTL_HOURS=720` means a login session lasts 720 hours, about 30 days. After it expires, the user must login again. For stricter security, use 8 or 24 hours.

## Device Registration

Production default is `AUTO_REGISTER_DEVICES=false`.

Recommended process:

1. Keep `AUTO_REGISTER_DEVICES=false` in production.
2. Employee logs in from the attendance portal and tries checkin/checkout with a new phone.
3. The server creates a pending device request instead of recording attendance.
4. Admin HR opens the attendance module and approves or rejects the device request.
5. After approval, the employee uses the same phone to checkin/checkout normally.
6. If the phone changes later, Admin HR uses Reset device and repeats the approval flow.

## Attendance Security Rules

The server now enforces these for WiFi portal attendance:

- Auth token must match the employee.
- Client IP must match `OFFICE_IPS` or `companyNetworks`.
- Device fingerprint must match the employee registered device.
- One device cannot check attendance for another employee on the same day.
- One employee/device can check in once and check out once per day.
- `testMode` is ignored in `NODE_ENV=production`.
