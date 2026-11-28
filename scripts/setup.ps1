# Windows development setup; run from any directory. No system installs or agent tooling.
[CmdletBinding()]
param(
    [ValidateSet('core','lead','geometry','hardcases','tracking','benchmark','all')]
    [string]$Role = 'core',
    [switch]$InstallOnly
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$needBackend = $Role -in @('lead','tracking','benchmark','all')
$needFrontend = $Role -in @('lead','all')

function Invoke-Checked {
    param([string]$Exe, [string[]]$Arguments)
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Exe failed (exit $LASTEXITCODE). Fix the error above before continuing."
    }
}
function Assert-PythonVersion {
    param([string]$Exe)
    $version = & $Exe --version
    if ($LASTEXITCODE -ne 0 -or "$version" -notmatch '^Python (\d+)\.(\d+)') {
        throw "Cannot determine Python version: $Exe ($version)"
    }
    if ([int]$Matches[1] -lt 3 -or ([int]$Matches[1] -eq 3 -and [int]$Matches[2] -lt 11)) {
        throw "Python 3.11+ required: $version"
    }
    Write-Host $version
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
$nodeVersion = & node --version
if ($LASTEXITCODE -ne 0 -or "$nodeVersion" -notmatch '^v(\d+)\.') {
    throw "Cannot determine Node.js version: $nodeVersion"
}
if ([int]$Matches[1] -lt 22) {
    throw "Node.js 22+ required: $nodeVersion"
}
Write-Host "Node.js $nodeVersion"
Assert-PythonVersion -Exe 'python'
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
            Assert-PythonVersion -Exe $venvPython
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
    else { Write-Host 'Setup and applicable baseline checks passed. Mock scaffold is not video tracking or live CVAT integration.' }
} finally { Pop-Location }
