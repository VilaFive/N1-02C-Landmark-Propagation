# Windows development setup; run from any directory. No system installs or agent tooling.
[CmdletBinding()]
param(
    [ValidateSet('core','lead','inference','mapping','extension','benchmark','all')]
    [string]$Role = 'core',
    [switch]$InstallOnly
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$needBackend = $Role -in @('inference','extension','benchmark','all')
$needFrontend = $Role -in @('extension','benchmark','all')

function Invoke-Checked {
    param([string]$Exe, [string[]]$Arguments)
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Exe failed (exit $LASTEXITCODE). Fix the error above before continuing."
    }
}
function Install-NodeDependencies {
    if (Test-Path -LiteralPath 'package-lock.json' -PathType Leaf) {
        Invoke-Checked -Exe 'npm.cmd' -Arguments @('ci','--no-audit','--no-fund')
    } else {
        Invoke-Checked -Exe 'npm.cmd' -Arguments @('install','--no-audit','--no-fund','--no-package-lock')
    }
}

foreach ($tool in @('git','node','npm.cmd','python')) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
        throw "Missing $tool. Install Git, Node.js 22 and Python 3.11+ first, then reopen PowerShell."
    }
}
Invoke-Checked -Exe 'git' -Arguments @('--version')
Invoke-Checked -Exe 'node' -Arguments @('-e','if (Number(process.versions.node.split(".")[0]) < 22) process.exit(1)')
Invoke-Checked -Exe 'python' -Arguments @('-c','import sys; assert sys.version_info >= (3, 11), "Python 3.11+ required"; print(sys.version.split()[0])')
Write-Host "Setup profile: $Role (Node 22 recommended)"
Push-Location -LiteralPath $root
try {
    Write-Host 'Installing core / extension development dependencies...'
    Install-NodeDependencies
    if ($needBackend) {
        Push-Location -LiteralPath (Join-Path $root 'backend')
        try {
            $venvPython = Join-Path (Get-Location).Path '.venv\Scripts\python.exe'
            if (-not (Test-Path -LiteralPath $venvPython -PathType Leaf)) {
                if (Test-Path -LiteralPath '.venv') {
                    throw 'Existing backend/.venv is incomplete or belongs to another OS. Inspect it manually; setup will not delete it.'
                }
                Invoke-Checked -Exe 'python' -Arguments @('-m','venv','.venv')
            }
            Invoke-Checked -Exe $venvPython -Arguments @('-c','import sys; assert sys.version_info >= (3, 11), "Python 3.11+ required in venv"')
            Invoke-Checked -Exe $venvPython -Arguments @('-m','pip','install','-r','requirements.txt')
            if (-not $InstallOnly) {
                Invoke-Checked -Exe $venvPython -Arguments @('-m','pytest','-q')
            }
        } finally { Pop-Location }
    }
    if ($needFrontend) {
        Push-Location -LiteralPath (Join-Path $root 'frontend')
        try {
            Install-NodeDependencies
            if (-not $InstallOnly) {
                Invoke-Checked -Exe 'npm.cmd' -Arguments @('run','build')
            }
        } finally { Pop-Location }
    }
    if (-not $InstallOnly) {
        Invoke-Checked -Exe 'python' -Arguments @('-m','unittest','discover','-s','scripts','-p','test_*.py')
        Invoke-Checked -Exe 'npm.cmd' -Arguments @('test')
        Invoke-Checked -Exe 'python' -Arguments @('scripts/check_scope.py','--layout')
    }
    if ($InstallOnly) { Write-Host 'Installation finished; tests were explicitly skipped.' }
    else { Write-Host 'Setup and applicable baseline checks passed. Mock scaffold is not real inference or live CVAT integration.' }
} finally { Pop-Location }
