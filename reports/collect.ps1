
param(
  [string]$Project = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'SilentlyContinue'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$out = Join-Path $PSScriptRoot "diagnostics-$stamp.txt"
$lines = [System.Collections.Generic.List[string]]::new()

function Add-Line([string]$Text = '') {
  $script:lines.Add($Text)
}

Add-Line "Cortana Beta diagnostics"
Add-Line "Collected: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
Add-Line ''
Add-Line '--- System ---'
$os = Get-CimInstance Win32_OperatingSystem
Add-Line "OS: $($os.Caption) (build $($os.BuildNumber))"
Add-Line "PowerShell: $($PSVersionTable.PSVersion)"
Add-Line "Node: $(& node --version 2>&1)"
Add-Line "npm: $(& npm --version 2>&1)"
Add-Line ''

Add-Line '--- App ---'
$pkg = Join-Path $Project 'package.json'
if (Test-Path $pkg) {
  $info = Get-Content -Raw $pkg | ConvertFrom-Json
  Add-Line "Version: $($info.version)"
} else {
  Add-Line 'Version: package.json not found'
}
Add-Line "Project: $Project"
Add-Line ''

Add-Line '--- Files ---'
$required = @(
  'main.js', 'preload.js', 'renderer.js', 'index.html', 'styles.css',
  'account/auth.js', 'service/assistant.js', 'service/bing.js',
  'service/weather.js', 'service/open-app.js',
  'tray/tray-menu.html', 'tray/tray-menu.js', 'tray/tray-preload.js',
  'voice-bar/voice-bar.html', 'voice-bar/voice-bar.js', 'voice-bar/voice-bar-preload.js',
  'wake-word.ps1', '.github/workflows/ci.yml'
)
foreach ($file in $required) {
  $present = Test-Path (Join-Path $Project $file)
  Add-Line ("{0,-42} {1}" -f $file, $(if ($present) { 'OK' } else { 'MISSING' }))
}
Add-Line ''

Add-Line '--- Processes ---'
$procs = @(Get-CimInstance Win32_Process | Where-Object {
  ($_.Name -eq 'electron.exe' -and $_.ExecutablePath -like "$Project*") -or
  ($_.Name -eq 'powershell.exe' -and $_.CommandLine -like '*wake-word.ps1*')
})
if ($procs.Count) {
  foreach ($proc in $procs) { Add-Line "$($proc.Name) PID $($proc.ProcessId)" }
} else {
  Add-Line 'No Cortana or wake-word process running.'
}
Add-Line ''
Add-Line '--- JavaScript syntax ---'
$files = @(Get-ChildItem -Path $Project -Recurse -File -Filter '*.js' |
  Where-Object { $_.FullName -notmatch '[\\/]node_modules[\\/]' })
foreach ($file in $files) {
  & node --check $file.FullName 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { Add-Line "FAIL $($file.FullName)" }
}
Add-Line "Checked $($files.Count) JavaScript files."

$lines | Set-Content -Encoding UTF8 -Path $out
Write-Host "Wrote $out"
