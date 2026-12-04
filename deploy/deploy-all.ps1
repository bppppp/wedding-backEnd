# 一键发布：后端 jar + 前端静态站，最后统一验证。
# 首次部署请先按 deploy/README.md 跑 bootstrap-nginx.sh 与 bootstrap-server.sh。
#
# 用法：
#   .\deploy\deploy-all.ps1
#   .\deploy\deploy-all.ps1 -KeyPath C:\Users\me\.ssh\id_ed25519
[CmdletBinding()]
param(
    [string]$ServerHost = '47.117.19.78',
    [string]$User = 'root',
    [string]$KeyPath = '',
    [string]$Port = '22',
    [switch]$SkipTests,
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'

$backendScript = Join-Path $PSScriptRoot '..\wedding-back\deploy\deploy.ps1'
$consoleScript = Join-Path $PSScriptRoot 'deploy-console.ps1'

Write-Host '=== 1/2 发布后端 ===' -ForegroundColor Magenta
$backendArgs = @{
    ServerHost = $ServerHost
    User       = $User
    KeyPath    = $KeyPath
    Port       = $Port
}
if ($SkipTests) { $backendArgs['SkipTests'] = $true }
& $backendScript @backendArgs
if ($LASTEXITCODE -ne 0) { throw '后端发布失败' }

Write-Host '=== 2/2 发布前端 ===' -ForegroundColor Magenta
$consoleArgs = @{
    ServerHost = $ServerHost
    User       = $User
    KeyPath    = $KeyPath
    Port       = $Port
}
if ($SkipBuild) { $consoleArgs['SkipBuild'] = $true }
& $consoleScript @consoleArgs
if ($LASTEXITCODE -ne 0) { throw '前端发布失败' }

Write-Host "全部完成：http://$ServerHost/" -ForegroundColor Green
