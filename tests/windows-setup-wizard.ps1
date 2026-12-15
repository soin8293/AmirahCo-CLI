[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$FixtureRoot)
$ErrorActionPreference='Stop'
$env:PSModulePath=Join-Path $PSHOME 'Modules'
$source=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if(Test-Path -LiteralPath $FixtureRoot){throw 'Choose a fresh fixture; existing work is never reset.'}
$root=[IO.Path]::GetFullPath($FixtureRoot)
New-Item -ItemType Directory -Path $root | Out-Null
$checks=New-Object 'System.Collections.Generic.List[string]'
function Check([bool]$Value,[string]$Name){if(-not $Value){throw $Name};$checks.Add($Name);Write-Output ('PASS '+$Name)}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$app=Join-Path $root 'payload source\app'
New-Item -ItemType Directory -Path (Join-Path $app 'bin'),(Join-Path $app 'assets\app-icons'),(Join-Path $app 'fixture') | Out-Null
[IO.File]::WriteAllText((Join-Path $app 'bin\amirahcocli.cmd'),"@echo off`r`necho Synthetic fixture launcher`r`n> `"%~dp0wizard-launch.txt`" echo launched`r`n")
Copy-Item -LiteralPath (Join-Path $source 'assets\app-icons\amirahco-cli.ico') -Destination (Join-Path $app 'assets\app-icons\amirahco-cli.ico')
# Enough bounded extraction work to observe an interrupted stage before version selection.
$bytes=New-Object byte[] 4096
for($i=0;$i -lt 500;$i++){[IO.File]::WriteAllBytes((Join-Path $app ('fixture\part-'+$i+'.dat')),$bytes)}
$rows=@(Get-ChildItem -LiteralPath $app -Recurse -File | ForEach-Object {[pscustomobject]@{path=$_.FullName.Substring($app.Length+1).Replace('\','/');sha256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant();bytes=$_.Length}})
@{version='1.0.1-test';files=$rows} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $root 'payload source\bundle-manifest.json')
$payload=Join-Path $root 'payload.zip'
[IO.Compression.ZipFile]::CreateFromDirectory((Join-Path $root 'payload source'),$payload)
$hash=(Get-FileHash -LiteralPath $payload -Algorithm SHA256).Hash.ToLowerInvariant()
$install=(Get-Content -LiteralPath (Join-Path $source 'packaging\windows\install-template.ps1') -Raw -Encoding UTF8).Replace('INSTALL_VERSION','1.0.1-test').Replace('PAYLOAD_SHA256',$hash)
[IO.File]::WriteAllText((Join-Path $root 'install.ps1'),$install,(New-Object Text.UTF8Encoding($true)))
[IO.File]::WriteAllText((Join-Path $root 'install.cmd'),'fixture helper')
$notices=(Get-Content -LiteralPath (Join-Path $source 'LICENSE') -Raw -Encoding UTF8)+"`r`n"+(Get-Content -LiteralPath (Join-Path $source 'LICENSE-AMIRAHCO') -Raw -Encoding UTF8)
[IO.File]::WriteAllText((Join-Path $root 'licenses.txt'),$notices)
$setup=(Get-Content -LiteralPath (Join-Path $source 'packaging\windows\Setup.cs') -Raw -Encoding UTF8).Replace('PAYLOAD_SHA256',$hash).Replace('INSTALL_VERSION','1.0.1-test')
[IO.File]::WriteAllText((Join-Path $root 'Setup.cs'),$setup)
$compiler=Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$artArgs=& (Join-Path $source 'packaging\windows\setup-art.ps1') -SourceRoot $source -StageRoot $root
$testExe=Join-Path $root 'WizardTests.exe'
& $compiler /nologo /codepage:65001 /target:exe /main:SetupWizardTests /reference:System.Windows.Forms.dll /reference:System.Drawing.dll ('/out:'+$testExe) ('/resource:'+$payload+',AmirahCo.payload.zip') ('/resource:'+(Join-Path $root 'install.ps1')+',AmirahCo.install.ps1') ('/resource:'+(Join-Path $root 'install.cmd')+',AmirahCo.install.cmd') ('/resource:'+(Join-Path $root 'licenses.txt')+',AmirahCo.licenses.txt') @artArgs (Join-Path $root 'Setup.cs') (Join-Path $source 'tests\windows-setup-wizard-tests.cs')
if($LASTEXITCODE -ne 0){throw 'Wizard test compilation failed.'}
& $testExe $root
Check ($LASTEXITCODE -eq 0) 'Compiled wizard navigation, acceptance, failure and retry checks pass'
$extract=Join-Path $root 'Extract Only Files'
# Exercise the real production entrypoint separately from the test Main.
$setupExe=Join-Path $root 'Setup.exe'
& $compiler /nologo /codepage:65001 /target:winexe /reference:System.Windows.Forms.dll /reference:System.Drawing.dll ('/out:'+$setupExe) ('/resource:'+$payload+',AmirahCo.payload.zip') ('/resource:'+(Join-Path $root 'install.ps1')+',AmirahCo.install.ps1') ('/resource:'+(Join-Path $root 'install.cmd')+',AmirahCo.install.cmd') ('/resource:'+(Join-Path $root 'licenses.txt')+',AmirahCo.licenses.txt') @artArgs (Join-Path $root 'Setup.cs')
if($LASTEXITCODE -ne 0){throw 'Setup fixture compilation failed.'}
$process=Start-Process -FilePath $setupExe -ArgumentList ('--extract-only "'+$extract+'"') -PassThru -WindowStyle Hidden -Wait
Check ($process.ExitCode -eq 0) 'Production EXE extract-only contract succeeds'
Check ((Get-FileHash -LiteralPath (Join-Path $extract 'payload.zip')).Hash -eq $hash) 'Extracted payload matches embedded hash'
$desktop=Join-Path $root 'Fixture Desktop';$menu=Join-Path $root 'Fixture Start Menu'
$installRoot=Join-Path $root "Chosen App & User's Folder"
$saved=Join-Path $root 'Saved unfinished work.txt';[IO.File]::WriteAllText($saved,'saved Stop, intake and unfinished project sentinel')
$savedHash=(Get-FileHash -LiteralPath $saved).Hash
foreach($pass in @('clean','install-over')){
 & (Join-Path $root 'install.ps1') -InstallRoot $installRoot -DesktopPath $desktop -StartMenuPath $menu -ReceiptPath (Join-Path $root ($pass+'.json')) -ReportProgress
 $receipt=Get-Content -LiteralPath (Join-Path $root ($pass+'.json')) -Raw | ConvertFrom-Json
 Check ($receipt.state -eq 'installed') ($pass+' selected path installation succeeds')
 foreach($link in @($receipt.desktopShortcut,$receipt.startMenuShortcut)){
  Check (Test-Path -LiteralPath $link) ($pass+' selected shortcut exists')
  $shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut($link)
  Check ($shortcut.Arguments -eq ('/d /c ""'+(Join-Path $receipt.application 'bin\amirahcocli.cmd')+'""')) ($pass+' shortcut quoting preserves metacharacters')
  $start=New-Object Diagnostics.ProcessStartInfo
  $start.FileName=$shortcut.TargetPath;$start.Arguments=$shortcut.Arguments;$start.UseShellExecute=$false;$start.CreateNoWindow=$true;$start.RedirectStandardOutput=$true
  $probe=[Diagnostics.Process]::Start($start);$output=$probe.StandardOutput.ReadToEnd();$probe.WaitForExit()
  try{Check ($probe.ExitCode -eq 0 -and $output.Contains('Synthetic fixture launcher')) ($pass+' actual shortcut command executes')}finally{$probe.Dispose()}
 }
 Check ((Get-FileHash -LiteralPath $saved).Hash -eq $savedHash) ($pass+' saved unfinished work preserved')
}
$links=@(Join-Path $desktop 'AmirahCo CLI Pilot.lnk';Join-Path $menu 'AmirahCo CLI Pilot.lnk')
$before=@($links | ForEach-Object {(Get-FileHash -LiteralPath $_).Hash})
& (Join-Path $root 'install.ps1') -InstallRoot $installRoot -DesktopPath $desktop -StartMenuPath $menu -NoDesktopShortcut -NoStartMenuShortcut -ReceiptPath (Join-Path $root 'no-shortcuts.json')
$receipt=Get-Content -LiteralPath (Join-Path $root 'no-shortcuts.json') -Raw | ConvertFrom-Json
Check ($null -eq $receipt.desktopShortcut -and $null -eq $receipt.startMenuShortcut) 'Unchecked shortcuts are not claimed in receipt'
for($i=0;$i -lt $links.Count;$i++){Check ((Get-FileHash -LiteralPath $links[$i]).Hash -eq $before[$i]) 'Unchecked existing shortcut remains byte-identical'}
$percent=Join-Path $root '%TEMP%'
$refused=$false
try{& (Join-Path $root 'install.ps1') -InstallRoot $percent -NoDesktopShortcut -NoStartMenuShortcut}catch{$refused=$true}
Check ($refused -and -not (Test-Path -LiteralPath $percent)) 'Script rejects shell-expanding path before creating an installation'
$collision=Join-Path $root 'Same Version Collision'
New-Item -ItemType Directory -Path $collision | Out-Null
$collisionApp=Join-Path $collision '1.0.1-test'
Copy-Item -LiteralPath (Join-Path $installRoot '1.0.1-test') -Destination $collisionApp -Recurse
$oldLauncher=Join-Path $collisionApp 'bin\amirahcocli.cmd'
[IO.File]::WriteAllText($oldLauncher,'preserve different same-version application')
$collisionHash=(Get-FileHash -LiteralPath $oldLauncher).Hash
$refused=$false;$collisionMessage=''
try{& (Join-Path $root 'install.ps1') -InstallRoot $collision -DesktopPath $desktop -StartMenuPath $menu -NoDesktopShortcut -NoStartMenuShortcut}catch{$refused=$true;$collisionMessage=$_.Exception.Message}
Check ($refused -and $collisionMessage.Contains('different or incomplete copy')) 'Same version with different bytes is refused with an actionable collision message'
Check ((Get-FileHash -LiteralPath $oldLauncher).Hash -eq $collisionHash) 'Same-version collision preserves the installed application bytes'
$upgrade=Join-Path $root 'Side by Side Upgrade'
$old=Join-Path $upgrade '1.0.0-fixture\bin'
New-Item -ItemType Directory -Path $old | Out-Null
$oldLauncher=Join-Path $old 'amirahcocli.cmd';[IO.File]::WriteAllText($oldLauncher,'preserve the older installation')
$oldHash=(Get-FileHash -LiteralPath $oldLauncher).Hash
& (Join-Path $root 'install.ps1') -InstallRoot $upgrade -NoDesktopShortcut -NoStartMenuShortcut -ReceiptPath (Join-Path $root 'upgrade.json')
Check (Test-Path -LiteralPath (Join-Path $upgrade '1.0.1-test\bin\amirahcocli.cmd')) 'New version installs beside an existing older version'
Check ((Get-FileHash -LiteralPath $oldLauncher).Hash -eq $oldHash) 'Side-by-side upgrade preserves the old application bytes'
$interrupt=Join-Path $root 'Interrupted Install';$ps=Join-Path $PSHOME 'powershell.exe'
$start=New-Object Diagnostics.ProcessStartInfo
$start.FileName=$ps;$start.Arguments='-NoProfile -ExecutionPolicy Bypass -File "'+(Join-Path $root 'install.ps1')+'" -InstallRoot "'+$interrupt+'" -NoDesktopShortcut -NoStartMenuShortcut'
$start.UseShellExecute=$false;$start.CreateNoWindow=$true
$child=[Diagnostics.Process]::Start($start);$observed=$false;$deadline=[DateTime]::UtcNow.AddSeconds(30)
try{
 while(-not $child.HasExited -and [DateTime]::UtcNow -lt $deadline){
  $stages=@(Get-ChildItem -LiteralPath $interrupt -Directory -Filter '.install-*' -ErrorAction SilentlyContinue)
  if($stages.Count -gt 0 -and (Test-Path -LiteralPath (Join-Path $stages[0].FullName 'app\fixture\part-0.dat'))){$observed=$true;$child.Kill();$child.WaitForExit();break}
  Start-Sleep -Milliseconds 10
 }
}finally{if(-not $child.HasExited){$child.Kill();$child.WaitForExit()};$child.Dispose()}
Check $observed 'Process interrupted after actual extraction started'
Check (-not (Test-Path -LiteralPath (Join-Path $interrupt '1.0.1-test'))) 'Interrupted stage was not selected as installed version'
& (Join-Path $root 'install.ps1') -InstallRoot $interrupt -DesktopPath $desktop -StartMenuPath $menu -NoDesktopShortcut -NoStartMenuShortcut -ReceiptPath (Join-Path $root 'recovered.json')
Check (Test-Path -LiteralPath (Join-Path $interrupt '1.0.1-test\bin\amirahcocli.cmd')) 'Retry after interruption verifies and installs successfully'
Check ((Get-FileHash -LiteralPath $saved).Hash -eq $savedHash) 'Interrupted install and retry preserve saved work'
@{status='passed';checks=$checks;providerRequests=0;ownerShortcutsChanged=$false;published=$false;physicalUiAcceptance=$false} | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $root 'receiving.json')
