
<?php
error_reporting(E_ALL);
ini_set('display_errors', 1);

\ = __DIR__ . '/api/config.php';
if (!file_exists(\)) {
    die('Config file not found.');
}
\ = require \;

try {
    \ = 'mysql:host=' . \['db_host'] . ';port=' . \['db_port'] . ';dbname=' . \['db_name'] . ';charset=utf8mb4';
    \ = new PDO(\, \['db_user'], \['db_password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);

    \ = \->prepare('SELECT data FROM hrm_state WHERE id = ?');
    \->execute(['main']);
    \ = \->fetch();
    
    if (\) {
        \ = json_decode(\['data'], true);
        \ = false;
        
        if (isset(\['leaveTypes']) && is_array(\['leaveTypes'])) {
            foreach (\['leaveTypes'] as &\) {
                if (\['code'] === 'UNPAID_LEAVE' && isset(\['approvalLevel']) && \['approvalLevel'] == 2) {
                    \['approvalLevel'] = 1;
                    \ = true;
                }
            }
        }
        
        if (\) {
            \ = \->prepare('UPDATE hrm_state SET data = ? WHERE id = ?');
            \->execute([json_encode(\), 'main']);
            echo '<h1>Cập nhật thành công!</h1><p>Mức duyệt của Phép không lương đã được chuyển về Cấp 1.</p>';
        } else {
            echo '<h1>Không cần cập nhật</h1><p>Phép không lương không tồn tại hoặc đã ở Cấp 1 từ trước.</p>';
        }
    } else {
        echo '<h1>Không tìm thấy dữ liệu</h1><p>Bảng hrm_state chưa có dữ liệu cấu hình main.</p>';
    }
} catch (Exception \) {
    echo '<h1>Lỗi CSDL</h1><p>' . htmlspecialchars(\->getMessage()) . '</p>';
}
