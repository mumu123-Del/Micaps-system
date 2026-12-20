param(
  [Parameter(Mandatory = $true)][string]$ContactEmail,
  [switch]$AcceptLetsEncryptTerms
)

$ErrorActionPreference = 'Stop'
if (-not $AcceptLetsEncryptTerms) {
  throw 'Read the current Let''s Encrypt Subscriber Agreement and rerun with -AcceptLetsEncryptTerms only if you agree.'
}
if ($ContactEmail -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') { throw 'Provide a valid ACME contact email.' }
$root = Join-Path $env:LOCALAPPDATA 'MicapsDesktop'
$lego = Join-Path $root 'acme-bin\lego.exe'
$state = Join-Path $root 'acme-micaps.szsza.cn'
if (-not (Test-Path -LiteralPath $lego -PathType Leaf)) { throw 'Install the verified lego client first.' }
New-Item -ItemType Directory -Path $state -Force | Out-Null
$me = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
& icacls.exe $state /grant:r "*$($me):(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Failed to set access controls on the ACME state directory.' }
& icacls.exe $state /inheritance:r | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Failed to remove inherited access on the ACME state directory.' }
$env:MANUAL_PROPAGATION_TIMEOUT = '900'
& $lego run --path $state --server letsencrypt --email $ContactEmail --domains micaps.szsza.cn --key-type EC256 --accept-tos --dns manual --http-timeout 30
if ($LASTEXITCODE -ne 0) { throw "DNS-01 certificate operation failed (exit $LASTEXITCODE)." }
Write-Host "Certificate files: $(Join-Path $state 'certificates')"
Write-Host 'After successful issuance/renewal, restart the public listener to load the validated chain.'
