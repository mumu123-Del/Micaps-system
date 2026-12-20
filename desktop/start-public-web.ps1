param([Parameter(Mandatory = $true)][string]$BindIPv4)

$ErrorActionPreference = 'Stop'
$certDir = Join-Path $env:LOCALAPPDATA 'MicapsDesktop\acme-micaps.szsza.cn\certificates'
$env:MICAPS_WEB_PUBLIC = '1'
$env:MICAPS_WEB_DMZ = '1'
if (-not $env:DATABASE_URL -or -not $env:MICAPS_ACCOUNT_KEY) {
  throw 'Load dedicated DMZ DATABASE_URL and MICAPS_ACCOUNT_KEY into this process from a protected secret store. Do not copy workstation secrets.'
}
$env:MICAPS_WEB_ORIGIN = 'https://micaps.szsza.cn'
$env:MICAPS_WEB_BIND_IPV4 = $BindIPv4
$env:MICAPS_WEB_TLS_CERT = Join-Path $certDir 'micaps.szsza.cn.crt'
$env:MICAPS_WEB_TLS_KEY = Join-Path $certDir 'micaps.szsza.cn.key'
if (-not (Test-Path -LiteralPath $env:MICAPS_WEB_TLS_CERT -PathType Leaf) -or -not (Test-Path -LiteralPath $env:MICAPS_WEB_TLS_KEY -PathType Leaf)) {
  throw 'Missing the issued certificate and private key. Run issue-public-cert.ps1 first.'
}
& node (Join-Path $PSScriptRoot 'web.cjs')
if ($LASTEXITCODE -ne 0) { throw "Public listener failed (exit $LASTEXITCODE)." }
