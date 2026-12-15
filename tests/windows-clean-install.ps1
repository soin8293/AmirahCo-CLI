[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][string]$ReleaseDirectory,
 [Parameter(Mandatory=$true)][string]$FixtureRoot,
 [switch]$KeepFixture,
 [string]$PreviousReleaseDirectory
)
$ErrorActionPreference='Stop'
$env:PSModulePath=Join-Path $PSHOME 'Modules'
function Clear-CompletedWindowsFixture([string]$Root){
 $full=[IO.Path]::GetFullPath($Root).TrimEnd('\')
 $marker=Join-Path $full '.amr-clean-install-fixture'
 if(-not (Test-Path -LiteralPath $marker -PathType Leaf) -or (Get-Content -LiteralPath $marker -Raw) -ne 'amirahco-clean-install-v1'){throw 'Refusing cleanup without the test ownership marker.'}
 if((Get-Item -LiteralPath $full -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Fixture root is a reparse point.'}
 $paths=@('Extracted Installer Files','Extracted Previous Installer Files','Installed Programs') | ForEach-Object {Join-Path $full $_}
 foreach($path in $paths){
  if(-not [IO.Path]::GetFullPath($path).StartsWith($full+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Fixture cleanup escaped its root.'}
  if(Test-Path -LiteralPath $path){
   if((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Fixture payload is a reparse point.'}
   if(@(Get-ChildItem -LiteralPath $path -Recurse -Force -Attributes ReparsePoint -ErrorAction Stop).Count){throw 'Fixture payload contains a reparse point.'}
  }
 }
 foreach($path in $paths){if(Test-Path -LiteralPath $path){Remove-Item -LiteralPath $path -Recurse -Force -ErrorAction Stop}}
}
if(Test-Path -LiteralPath $FixtureRoot){throw 'Use a new fixture folder; existing work is never removed.'}
if(-not $FixtureRoot.Contains(' ')){throw 'The fixture path must contain spaces.'}
$release=[IO.Path]::GetFullPath($ReleaseDirectory)
$fixture=[IO.Path]::GetFullPath($FixtureRoot)
New-Item -ItemType Directory -Path $fixture | Out-Null
[IO.File]::WriteAllText((Join-Path $fixture '.amr-clean-install-fixture'),'amirahco-clean-install-v1')
$checks=New-Object 'System.Collections.Generic.List[string]'
function Check([bool]$Condition,[string]$Name){if(-not $Condition){throw $Name};$checks.Add($Name)}
function Invoke-CommandLine([string]$Command,[string]$Arguments){
 $start=New-Object Diagnostics.ProcessStartInfo
 $start.FileName=$Command;$start.Arguments=$Arguments
 $start.UseShellExecute=$false;$start.CreateNoWindow=$true
 $start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true
 $process=[Diagnostics.Process]::Start($start)
 $output=$process.StandardOutput.ReadToEnd();$errorOutput=$process.StandardError.ReadToEnd()
 $process.WaitForExit()
 if($process.ExitCode -ne 0){throw ('Command failed: '+$output+$errorOutput)}
 return $output
}
try {
 $packages=@{}
 foreach($line in Get-Content -LiteralPath (Join-Path $release 'SHA256SUMS.txt')){
  if($line -match '^([a-fA-F0-9]{64})\s+\*?(.+)$'){
   $file=Join-Path $release $Matches[2]
   Check ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -eq $Matches[1]) ('Package checksum: '+$Matches[2])
   $packages[[IO.Path]::GetExtension($file)]=$file
  }
 }
 Check ($packages.ContainsKey('.exe') -and $packages.ContainsKey('.zip')) 'Both release formats verified'
 $extract=Join-Path $fixture 'Extracted Installer Files'
 $setup=Start-Process -FilePath $packages['.exe'] -ArgumentList ('--extract-only "'+$extract+'"') -WindowStyle Hidden -Wait -PassThru
 Check ($setup.ExitCode -eq 0) 'Published EXE extracts into a spaced path'
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 $zip=[IO.Compression.ZipFile]::OpenRead($packages['.zip'])
 try {
  Check ($zip.Entries.Count -eq 4) 'Outer ZIP has exactly four entries for the r14 updater'
  $reader=New-Object IO.StreamReader($zip.GetEntry('README.txt').Open())
  try{$readme=$reader.ReadToEnd()}finally{$reader.Dispose()}
  if($packages['.exe'] -match '-r(\d+)-Windows' -and [int]$Matches[1] -ge 18){
   $stream=[Reflection.Assembly]::LoadFrom($packages['.exe']).GetManifestResourceStream('AmirahCo.licenses.txt')
   $reader=New-Object IO.StreamReader($stream)
   try{$notices=$reader.ReadToEnd()}finally{$reader.Dispose()}
   Check ($notices.Length -gt 0 -and $readme.Contains($notices)) 'ZIP README includes the complete EXE notices'
  }
  foreach($name in @('payload.zip','install.ps1','install.cmd')){
   $entry=$zip.GetEntry($name)
   Check ($null -ne $entry) ('ZIP includes '+$name)
   $stream=$entry.Open();$sha=[Security.Cryptography.SHA256]::Create()
   try{$digest=[BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','')}finally{$stream.Dispose();$sha.Dispose()}
   Check ($digest -eq (Get-FileHash -LiteralPath (Join-Path $extract $name)).Hash) ('EXE and ZIP match: '+$name)
  }
 } finally {$zip.Dispose()}
 $install=Join-Path $fixture 'Installed Programs\AmirahCo CLI'
 $desktop=Join-Path $fixture 'Desktop Shortcuts'
 $menu=Join-Path $fixture 'Start Menu\AmirahCo CLI'
 $work=Join-Path $fixture 'My Coding Project'
 $profile=Join-Path $fixture 'Clean User Profile'
 New-Item -ItemType Directory -Path $work,$profile | Out-Null
 $sentinel=Join-Path $work 'unfinished work.txt'
 [IO.File]::WriteAllText($sentinel,'Synthetic unfinished work; preserve exactly.')
 $before=(Get-FileHash -LiteralPath $sentinel).Hash
 $env:OPENCLAUDE_CONFIG_DIR=$profile
 $env:XDG_STATE_HOME=Join-Path $fixture 'Saved Project State'
 $env:LOCALAPPDATA=Join-Path $fixture 'Local App Data'
 $env:APPDATA=Join-Path $fixture 'Roaming App Data'
 $cmd=Join-Path $env:SystemRoot 'System32\cmd.exe'
 $previous=$null;$previousHashes=@{}
 if($PreviousReleaseDirectory){
  $prior=[IO.Path]::GetFullPath($PreviousReleaseDirectory);$priorExe=$null
  foreach($line in Get-Content -LiteralPath (Join-Path $prior 'SHA256SUMS.txt')){
   if($line -match '^([a-fA-F0-9]{64})\s+\*?(.+\.exe)$'){
    $priorExe=Join-Path $prior $Matches[2]
    Check ((Get-FileHash -LiteralPath $priorExe -Algorithm SHA256).Hash -eq $Matches[1]) 'Previous installer checksum matches'
   }
  }
  Check ($null -ne $priorExe) 'Previous release includes a verified EXE'
  $priorExtract=Join-Path $fixture 'Extracted Previous Installer Files'
  $priorSetup=Start-Process -FilePath $priorExe -ArgumentList ('--extract-only "'+$priorExtract+'"') -WindowStyle Hidden -Wait -PassThru
  Check ($priorSetup.ExitCode -eq 0) 'Previous installer extracts successfully'
  $priorReceipt=Join-Path $fixture 'previous-install.json'
  & (Join-Path $priorExtract 'install.ps1') -InstallRoot $install -DesktopPath $desktop -StartMenuPath $menu -ReceiptPath $priorReceipt
  $previous=Get-Content -LiteralPath $priorReceipt -Raw | ConvertFrom-Json
  Check ($previous.state -eq 'installed') 'Previous release is actually installed before upgrade'
  foreach($file in @('package.json','dist\cli.mjs')){$path=Join-Path $previous.application $file;$previousHashes[$path]=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash}
 }
 if($previous -and $previous.version -eq '1.0.1-pilot.14'){
  $update=Join-Path $extract 'Update test'
  New-Item -ItemType Directory -Path $update | Out-Null
  Copy-Item -LiteralPath $packages['.zip'] -Destination (Join-Path $update 'package.zip')
  $identity=& (Join-Path $PSScriptRoot '..\packaging\windows\inspect-update.ps1') -Archive $packages['.zip'] | ConvertFrom-Json
  $target=$identity.version+'-pilot.'+$identity.policy.sequence
  $adapter=Join-Path $previous.application 'bin\windows-update-install.ps1'
  $arguments=@{UpdateRoot=$update;InstallRoot=$install;VersionDirectory=$target;DesktopPath=$desktop;StartMenuPath=$menu}
  $links=@($previous.desktopShortcut,$previous.startMenuShortcut)
  $beforeLinks=@($links | ForEach-Object {(Get-FileHash -LiteralPath $_).Hash})
  & $adapter @arguments -Mode Stage
  Check (Test-Path -LiteralPath (Join-Path $update 'Stage.json')) 'r14 staged the actual update ZIP'
  Check (($links | ForEach-Object {(Get-FileHash -LiteralPath $_).Hash}) -join ',' -eq ($beforeLinks -join ',')) 'Staging preserves both active shortcuts'
  & $adapter @arguments -Mode Commit
  $selection=Get-Content -LiteralPath (Join-Path $update 'Commit.json') -Raw | ConvertFrom-Json
  Check ($selection.version -eq $target) 'r14 activated the expected version'
  $shell=New-Object -ComObject WScript.Shell
  foreach($path in $links){
   Check ($shell.CreateShortcut($path).Arguments.Contains($selection.application+'\bin\amirahcocli.cmd')) 'r14 selected the new shortcut target'
  }
  Check ((Get-FileHash -LiteralPath $sentinel).Hash -eq $before) 'In-app update preserves unfinished work'
 }
 foreach($pass in @('clean','install-over')){
  $receipt=Join-Path $fixture ($pass+'-install.json')
  & (Join-Path $extract 'install.ps1') -InstallRoot $install -DesktopPath $desktop -StartMenuPath $menu -ReceiptPath $receipt
  $installed=Get-Content -Raw -LiteralPath $receipt | ConvertFrom-Json
  Check ($installed.state -eq 'installed') ($pass+' install completed')
  $launcher=Join-Path $installed.application 'bin\amirahcocli.cmd'
  Push-Location $work
  try {
   $version=Invoke-CommandLine $cmd ('/d /s /c ""'+$launcher+'" --version"')
   Check ($version -match '1.0.1 \(AmirahCo CLI\)') ($pass+' CMD launcher runs from spaced working directory')
   $help=Invoke-CommandLine $cmd ('/d /s /c ""'+$launcher+'" --help"')
   Check ($help -match '--provider-env-file') ($pass+' native help loads')
   $shell=New-Object -ComObject WScript.Shell
   foreach($linkPath in @($installed.desktopShortcut,$installed.startMenuShortcut)){
    $link=$shell.CreateShortcut($linkPath)
    Check ($link.Arguments -eq ('/d /c ""'+$launcher+'""')) ($pass+' shortcut quoting: '+(Split-Path $linkPath -Parent))
    Check ($link.IconLocation -eq ($installed.shortcutIcon+',0')) ($pass+' emerald icon binding: '+(Split-Path $linkPath -Parent))
    $arguments=$link.Arguments.Substring(0,$link.Arguments.Length-1)+' --version"'
    $output=Invoke-CommandLine $link.TargetPath $arguments
    Check ($output -match 'AmirahCo CLI') ($pass+' actual shortcut command executes: '+(Split-Path $linkPath -Parent))
   }
  } finally {Pop-Location}
  Check ((Get-FileHash -LiteralPath $sentinel).Hash -eq $before) ($pass+' unfinished work preserved')
  if($previous){
   Check ($previous.application -ne $installed.application) ($pass+' new version uses a distinct application directory')
   foreach($path in $previousHashes.Keys){Check ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -eq $previousHashes[$path]) ($pass+' older application file preserved: '+(Split-Path $path -Leaf))}
  }
 }
 $result=@{status='passed';checks=$checks;providerRequests=0;ownerShortcutsChanged=$false;physicalFreshDeviceAcceptance=$false;interactiveUiAcceptance=$false}
 if($KeepFixture){$result.fixturePayloads='retained'}else{Clear-CompletedWindowsFixture $fixture;$result.fixturePayloads='removed'}
} catch {
 $failure=$_
 $result=@{status='failed';checks=$checks;error=$_.Exception.Message}
 if($KeepFixture){$result.fixturePayloads='retained'}else{
  try{Clear-CompletedWindowsFixture $fixture;$result.fixturePayloads='removed'}catch{$result.cleanupError=$_.Exception.Message}
 }
 $result | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $fixture 'receiving.json')
 throw $failure
}
$result | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $fixture 'receiving.json')
Write-Output ('Clean Windows receiving passed: '+$checks.Count+' checks. Receipt: '+(Join-Path $fixture 'receiving.json'))
