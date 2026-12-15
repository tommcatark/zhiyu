$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Maven = Get-Command mvn.cmd -ErrorAction SilentlyContinue
if ($Maven) {
    $MvnPath = $Maven.Source
} else {
    $Dir = Join-Path $Root '.tools'
    $MvnPath = Join-Path $Dir 'apache-maven-3.9.9/bin/mvn.cmd'
    if (-not (Test-Path -LiteralPath $MvnPath)) {
        New-Item -Path $Dir -ItemType Directory -Force | Out-Null
        $Package = Join-Path $Dir 'maven-3.9.9.zip'
        Invoke-WebRequest -UseBasicParsing -Uri 'https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.9.9/apache-maven-3.9.9-bin.zip' -OutFile $Package
        if ((Get-FileHash -LiteralPath $Package -Algorithm SHA512).Hash -ne '8BEAC8D11EF208F1E2A8DF0682B9448A9A363D2AD13CA74AF43705549E72E74C9378823BF689287801CBBFC2F6EA9596201D19CCACFDFB682EE8A2FF4C4418BA') {
            throw 'Maven 压缩包校验失败，请重新下载。'
        }
        Expand-Archive -LiteralPath $Package -DestinationPath $Dir -Force
    }
}
Push-Location (Join-Path $Root 'frontend')
try {
    npm.cmd ci --no-audit --no-fund
    if ($LASTEXITCODE) { throw '前端依赖安装失败，请检查网络和依赖配置。' }
    npm.cmd run build
    if ($LASTEXITCODE) { throw '前端构建失败，请检查上方日志。' }
} finally { Pop-Location }
Push-Location (Join-Path $Root 'backend')
try {
    & $MvnPath clean package
    if ($LASTEXITCODE) { throw '后端构建失败，请检查上方日志。' }
} finally { Pop-Location }

Write-Host '构建完成。请双击 start.cmd 启动知屿。'
