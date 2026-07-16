<?php
header('Content-Type: application/json; charset=utf-8');
echo json_encode([
    'ok' => true,
    'php' => PHP_VERSION,
    'sapi' => PHP_SAPI,
    'time' => date(DATE_ATOM),
], JSON_UNESCAPED_SLASHES);
