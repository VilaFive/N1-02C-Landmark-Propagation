# CI smoke: first install, fixed-path replacement, stale-file removal and invalid ZIP rejection.
$ErrorActionPreference = 'Stop'
$originalLocal = $env:LOCALAPPDATA
$testRoot = Join-Path ([IO.Path]::GetTempPath()) ('vilafive-update-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $testRoot | Out-Null
try {
    $env:LOCALAPPDATA = $testRoot
    $repo = Split-Path -Parent $PSScriptRoot
    $dist = Join-Path $repo 'dist'
    $zip = Join-Path $testRoot 'extension.zip'
    Compress-Archive -Path (Join-Path $dist '*') -DestinationPath $zip
    & (Join-Path $PSScriptRoot 'update_extension.ps1') -ZipPath $zip
    $target = Join-Path $testRoot 'VilaFive\Extension'
    if (-not (Test-Path -LiteralPath (Join-Path $target 'manifest.json'))) { throw 'First install failed' }
    Set-Content -LiteralPath (Join-Path $target 'obsolete.js') -Value 'old file'
    & (Join-Path $PSScriptRoot 'update_extension.ps1') -ZipPath $zip
    if (Test-Path -LiteralPath (Join-Path $target 'obsolete.js')) { throw 'Stale file survived update' }
    $badFile = Join-Path $testRoot 'bad.txt'
    Set-Content -LiteralPath $badFile -Value 'invalid package'
    $badZip = Join-Path $testRoot 'bad.zip'
    Compress-Archive -LiteralPath $badFile -DestinationPath $badZip
    $failed = $false
    try { & (Join-Path $PSScriptRoot 'update_extension.ps1') -ZipPath $badZip }
    catch { $failed = $true }
    if (-not $failed -or -not (Test-Path -LiteralPath (Join-Path $target 'manifest.json'))) { throw 'Invalid package was accepted or damaged current install' }
    Write-Host 'Extension update smoke passed.'
} finally {
    $env:LOCALAPPDATA = $originalLocal
    Remove-Item -LiteralPath $testRoot -Recurse -Force
}
