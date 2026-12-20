param([Parameter(Mandatory=$true)][ValidateRange(1024,65535)][int]$Port)
$ErrorActionPreference = 'Stop'
if (-not $env:MICAPS_IDV_HOME) { throw 'Set MICAPS_IDV_HOME to the IDV 7.1 installation directory.' }
$idv = (Resolve-Path -LiteralPath $env:MICAPS_IDV_HOME).Path
$classes = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $classes | Out-Null
try {
    & javac -encoding UTF-8 -d $classes (Join-Path $PSScriptRoot 'MicapsLive.java') (Join-Path $PSScriptRoot 'LiveProperties.java')
    if ($LASTEXITCODE) { throw 'Compile failed. Install JDK 17 or 21.' }
    Push-Location -LiteralPath $idv
    try {
        & (Join-Path $idv 'jre/bin/java.exe') '-Xmx2048m' '--add-exports' 'java.desktop/sun.awt=ALL-UNNAMED' '--add-exports' 'java.desktop/sun.swing=ALL-UNNAMED' '-Didv.enableStereo=false' '-cp' "$classes;$idv/*" 'MicapsLive' "http://127.0.0.1:$Port"
        if ($LASTEXITCODE) { throw 'IDV exited with an error.' }
    } finally { Pop-Location }
} finally { Remove-Item -LiteralPath $classes -Recurse -Force }
