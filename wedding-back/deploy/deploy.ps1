# 本地一键部署到服务器：构建 -> 上传 -> 重启 -> 健康检查
# 用法：
#   .\deploy\deploy.ps1                          # 默认 47.117.19.78，root，走 ssh 默认密钥/密码
#   .\deploy\deploy.ps1 -KeyPath C:\Users\me\.ssh\id_ed25519
#   .\deploy\deploy.ps1 -SkipTests
[CmdletBinding()]
param(
    [string]$ServerHost = '47.117.19.78',
    [string]$User = 'root',
    [string]$KeyPath = '',
    [string]$Port = '22',
    [switch]$SkipTests
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

# Windows PowerShell 5.1 下，原生命令写 stderr（Maven/Mockito 警告、ssh 提示）会被
# ErrorActionPreference=Stop 当成异常中断脚本。这里统一兜住，只用退出码判断成败。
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

Write-Host '==> 1/4 构建' -ForegroundColor Cyan
$mvnArgs = @('-B', '-ntp', 'clean', 'package')
if ($SkipTests) { $mvnArgs += '-DskipTests' }
Invoke-Native { & mvn $mvnArgs } 'Maven 构建失败'

$jar = Join-Path $projectRoot 'target\wedding-back.jar'
if (-not (Test-Path $jar)) { throw "找不到构建产物：$jar" }

$target = "$User@$ServerHost"
# 注意：ssh 用小写 -p 指定端口，scp 用大写 -P，两者不通用
$sshArgs = @('-p', $Port, '-o', 'StrictHostKeyChecking=accept-new')
$scpArgs = @('-P', $Port, '-o', 'StrictHostKeyChecking=accept-new')
if ($KeyPath -ne '') {
    $sshArgs += @('-i', $KeyPath)
    $scpArgs += @('-i', $KeyPath)
}

Write-Host "==> 2/4 上传到 ${target}:/tmp/app.jar" -ForegroundColor Cyan
Invoke-Native { & scp @scpArgs $jar "${target}:/tmp/app.jar" } '上传失败，请检查网络、账号或密钥'

Write-Host '==> 3/4 替换产物并重启服务' -ForegroundColor Cyan
$restartCmd = 'install -o wedding -g wedding -m 644 /tmp/app.jar /opt/wedding-back/app.jar && rm -f /tmp/app.jar && systemctl restart wedding-back && sleep 1'
Invoke-Native { & ssh @sshArgs $target $restartCmd } '远端重启失败，查看日志：ssh ... "journalctl -u wedding-back -n 100"'

Write-Host '==> 4/4 健康检查' -ForegroundColor Cyan
$healthCmd = 'for i in $(seq 1 20); do if curl -fsS --max-time 3 http://127.0.0.1:8080/api/ping; then echo; exit 0; fi; sleep 2; done; echo "health check failed" >&2; journalctl -u wedding-back -n 30 --no-pager >&2; exit 1'
Invoke-Native { & ssh @sshArgs $target $healthCmd } '健康检查未通过，查看日志：journalctl -u wedding-back -n 100'

Write-Host '部署完成。' -ForegroundColor Green
