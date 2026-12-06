<?php
// Same-origin CalDAV proxy for production hosting.
// Forwards PROPFIND / REPORT requests to iCloud so the browser does not hit Apple directly.

declare(strict_types=1);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$allowedMethods = ['OPTIONS', 'PROPFIND', 'REPORT'];

if (!in_array($method, $allowedMethods, true)) {
    http_response_code(405);
    header('Allow: OPTIONS, PROPFIND, REPORT');
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Method not allowed';
    exit;
}

if ($method === 'OPTIONS') {
    http_response_code(204);
    header('Allow: OPTIONS, PROPFIND, REPORT');
    exit;
}

$path = $_GET['path'] ?? '/';
if ($path === '') {
    $path = '/';
}
if ($path[0] !== '/') {
    $path = '/' . $path;
}

$targetUrl = 'https://caldav.icloud.com' . $path;
$body = file_get_contents('php://input') ?: '';

$headers = [];
if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
    $headers[] = 'Authorization: ' . $_SERVER['HTTP_AUTHORIZATION'];
}
if (!empty($_SERVER['CONTENT_TYPE'])) {
    $headers[] = 'Content-Type: ' . $_SERVER['CONTENT_TYPE'];
}
if (!empty($_SERVER['HTTP_DEPTH'])) {
    $headers[] = 'Depth: ' . $_SERVER['HTTP_DEPTH'];
}
$headers[] = 'User-Agent: ChristmasProgramCalendarProxy/1.0';

$ch = curl_init($targetUrl);
curl_setopt_array($ch, [
    CURLOPT_CUSTOMREQUEST => $method,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_HTTPHEADER => $headers,
    CURLOPT_HEADER => true,
    CURLOPT_POSTFIELDS => $body,
    CURLOPT_CONNECTTIMEOUT => 15,
    CURLOPT_TIMEOUT => 30,
]);

$response = curl_exec($ch);
if ($response === false) {
    http_response_code(502);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'error' => 'Proxy request failed',
        'details' => curl_error($ch),
    ]);
    curl_close($ch);
    exit;
}

$statusCode = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
$headerSize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
$contentType = curl_getinfo($ch, CURLINFO_CONTENT_TYPE) ?: 'application/xml; charset=utf-8';

$responseBody = substr($response, $headerSize);

curl_close($ch);

http_response_code($statusCode);
header('Content-Type: ' . $contentType);
header('Cache-Control: no-store');
echo $responseBody;
