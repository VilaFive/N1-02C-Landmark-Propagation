# Install/update a downloaded VilaFive CI artifact at a stable unpacked-extension path.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$ZipPath)
$ErrorActionPreference = 'Stop'
$zip = Get-Item -LiteralPath $ZipPath
if ($zip.PSIsContainer -or $zip.Extension -ne '.zip') { throw 'Select the downloaded VilaFive-extension ZIP.' }
$root = Join-Path $env:LOCALAPPDATA 'VilaFive'
$target = Join-Path $root 'Extension'
$stage = Join-Path $root ('stage-' + [guid]::NewGuid().ToString('N'))
$backup = Join-Path $root ('backup-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root -Force | Out-Null
if ((Get-Item -LiteralPath $root).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'VilaFive root must not be a junction or symbolic link.' }
function Read-Manifest {
    param([string]$Directory)
    $manifest = Get-Content -LiteralPath (Join-Path $Directory 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($manifest.manifest_version -ne 3 -or $manifest.name -notlike 'VilaFive N1-02C*') {
        throw 'Not a VilaFive N1-02C extension package.'
    }
    return $manifest
}
$oldMoved = $false
$installed = $false
try {
    New-Item -ItemType Directory -Path $stage | Out-Null
    Expand-Archive -LiteralPath $zip.FullName -DestinationPath $stage
    $manifest = Read-Manifest -Directory $stage
    $info = Get-Content -LiteralPath (Join-Path $stage 'build-info.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($info.repository -ne 'VilaFive/N1-02C-Landmark-Propagation' -or $info.commit -notmatch '^[0-9a-f]{40}$') {
        throw 'Package build metadata invalid. Download the team artifact from GitHub Actions.'
    }
    if (Test-Path -LiteralPath $target) {
        $existing = Get-Item -LiteralPath $target
        if (-not $existing.PSIsContainer -or ($existing.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'Existing install is not an ordinary directory.'
        }
        $null = Read-Manifest -Directory $target
        Move-Item -LiteralPath $target -Destination $backup
        $oldMoved = $true
    }
    Move-Item -LiteralPath $stage -Destination $target
    $installed = $true
    Write-Host "Installed $($manifest.version), commit $($info.commit)"
    Write-Host "Extension folder: $target"
    Write-Host 'First install: Load unpacked once. Update: click Reload in chrome://extensions or edge://extensions, then refresh the CVAT tab.'
} catch {
    if ($oldMoved -and -not $installed -and -not (Test-Path -LiteralPath $target)) {
        Move-Item -LiteralPath $backup -Destination $target
        $oldMoved = $false
    }
    throw
} finally {
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
    if ($installed -and $oldMoved -and (Test-Path -LiteralPath $backup)) {
        try { Remove-Item -LiteralPath $backup -Recurse -Force -ErrorAction Stop }
        catch { Write-Warning "Update installed, old backup retained at $backup" }
    }
}
