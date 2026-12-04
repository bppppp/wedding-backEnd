# 构建前端并发布到服务器：构建 -> 打包 -> 上传 -> 原子切换 current -> 重载 nginx
#
# 用法：
#   .\deploy\deploy-console.ps1
#   .\deploy\deploy-console.ps1 -KeyPath C:\Users\me\.ssh\id_ed25519
#   .\deploy\deploy-console.ps1 -SkipBuild          # 复用已有 dist
#   .\deploy\deploy-console.ps1 -DryRun             # 只打包，不上传
[CmdletBinding()]
param(
    [string]$ServerHost = '47.117.19.78',
    [string]$User = 'root',
    [string]$KeyPath = '',
    [string]$Port = '22',
    [string]$SiteRoot = '/opt/wedding-console',
    [int]$KeepReleases = 5,
    [switch]$SkipBuild,
    [switch]$FreshInstall,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$consoleRoot = Join-Path $repoRoot 'wedding-console'

# Windows PowerShell 5.1 下，原生命令写 stderr 会被 ErrorActionPreference=Stop 当异常中断。
function Invoke-Native {
    param([scriptblock]$Action, [string]$Failure)
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & $Action 2>&1 | ForEach-Object { Write-Host $_ }
        $code = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previous
    }
    if ($code -ne 0) {
        throw $Failure
    }
}

if (-not (Test-Path (Join-Path $consoleRoot 'package.json'))) {
    throw "找不到前端项目：$consoleRoot"
}

if (-not $SkipBuild) {
    Write-Host '==> 1/4 构建前端' -ForegroundColor Cyan
    Push-Location $consoleRoot
    try {
        $hasModules = Test-Path (Join-Path $consoleRoot 'node_modules')
        if ($FreshInstall -or -not $hasModules) {
            if (Test-Path (Join-Path $consoleRoot 'package-lock.json')) {
                Invoke-Native { & npm ci --prefer-offline } '依赖安装失败'
            } else {
                Invoke-Native { & npm install } '依赖安装失败'
            }
        }
        Invoke-Native { & npm run build } '前端构建失败'
    } finally {
        Pop-Location
    }
} else {
    Write-Host '==> 1/4 跳过构建（-SkipBuild）' -ForegroundColor DarkGray
}

$dist = Join-Path $consoleRoot 'dist'
if (-not (Test-Path (Join-Path $dist 'index.html'))) {
    throw "找不到构建产物：$dist\index.html"
}

$stamp = Get-Date -Format 'yyyyMMddHHmmss'
$archive = Join-Path $env:TEMP "wedding-console-$stamp.tar.gz"

Write-Host "==> 2/4 打包 dist -> $archive" -ForegroundColor Cyan
if (Test-Path $archive) { Remove-Item $archive -Force }
Invoke-Native { & tar -czf $archive -C $dist . } '打包失败'
$sizeMb = [math]::Round((Get-Item $archive).Length / 1MB, 2)

$target = "$User@$ServerHost"
$sshArgs = @('-p', $Port, '-o', 'StrictHostKeyChecking=accept-new')
$scpArgs = @('-P', $Port, '-o', 'StrictHostKeyChecking=accept-new')
if ($KeyPath -ne '') {
    $sshArgs += @('-i', $KeyPath)
    $scpArgs += @('-i', $KeyPath)
}

$remote = @"
set -euo pipefail
TS=$stamp
ROOT=$SiteRoot
mkdir -p "`$ROOT/releases/`$TS"
tar -xzf /tmp/wedding-console.tar.gz -C "`$ROOT/releases/`$TS"
rm -f /tmp/wedding-console.tar.gz
chown -R root:root "`$ROOT/releases/`$TS"
find "`$ROOT/releases/`$TS" -type d -exec chmod 755 {} +
find "`$ROOT/releases/`$TS" -type f -exec chmod 644 {} +
ln -sfn "`$ROOT/releases/`$TS" "`$ROOT/current"
nginx -t
systemctl reload nginx
ls -1dt "`$ROOT"/releases/* | tail -n +$($KeepReleases + 1) | xargs -r rm -rf
echo "released: `$TS"
readlink -f "`$ROOT/current"
"@
# Windows 上 ssh 会把参数原样交给远端 bash，去掉 \r 避免 CRLF 引起语法错误
$remote = $remote.Replace("`r", "")

if ($DryRun) {
    Write-Host '==> 3/4 DryRun：跳过上传' -ForegroundColor Yellow
    Write-Host "包大小：$sizeMb MB"
    Write-Host '远端将执行：'
    Write-Host $remote
    Write-Host "DryRun 完成：$archive" -ForegroundColor Green
    exit 0
}

Write-Host "==> 3/4 上传到 ${target}:/tmp/wedding-console.tar.gz" -ForegroundColor Cyan
Invoke-Native { & scp @scpArgs $archive "${target}:/tmp/wedding-console.tar.gz" } '上传失败，请检查网络、账号或密钥'

Write-Host '==> 4/4 切换版本并重载 nginx' -ForegroundColor Cyan
Invoke-Native { & ssh @sshArgs $target $remote } '远端发布失败：确认已执行 deploy/bootstrap-nginx.sh、目录存在且 nginx -t 通过'

Write-Host '==> 健康检查' -ForegroundColor Cyan
$healthCmd = 'curl -fsS --max-time 10 http://127.0.0.1/ | head -c 120; echo; curl -fsS --max-time 10 http://127.0.0.1/api/ping; echo'
Invoke-Native { & ssh @sshArgs $target $healthCmd } '健康检查未通过：检查 nginx 与后端（curl http://127.0.0.1/api/ping）'

Remove-Item $archive -Force -ErrorAction SilentlyContinue
Write-Host "部署完成：http://$ServerHost/（包大小 $sizeMb MB）" -ForegroundColor Green
