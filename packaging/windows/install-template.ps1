[CmdletBinding()]
param(
 [string]$InstallRoot=(Join-Path $env:LOCALAPPDATA 'Programs\AmirahCo CLI'),
 [string]$DesktopPath=[Environment]::GetFolderPath('Desktop'),
 [string]$StartMenuPath=(Join-Path ([Environment]::GetFolderPath('Programs')) 'AmirahCo CLI'),
 [string]$ReceiptPath,
 [switch]$NoDesktopShortcut,
 [switch]$NoStartMenuShortcut,
 [switch]$ReportProgress
)
$ErrorActionPreference='Stop'
$env:PSModulePath=Join-Path $PSHOME 'Modules'
$version='INSTALL_VERSION'
$archive=Join-Path $PSScriptRoot 'payload.zip'
$expected='PAYLOAD_SHA256'
function Send-SetupProgress([int]$Percent,[string]$Message){
 if($ReportProgress){Write-Output ('AMR_SETUP_PROGRESS|'+$Percent+'|'+$Message)}
 elseif(!$ReceiptPath){Write-Progress -Activity 'Installing AmirahCo CLI' -Status $Message -PercentComplete $Percent -Completed:($Percent -eq 100)}
}
Send-SetupProgress 5 'Verifying package checksum...'
if((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected){throw 'Installer payload verification failed. Obtain an intact package from AmirahCo.'}
$installFull=[IO.Path]::GetFullPath($InstallRoot)
if($installFull.Contains('%')){throw 'Choose an installation folder without a % character so Windows can open the application and its shortcuts reliably.'}
$versionPath=Join-Path $installFull $version
function Confirm-Payload([string]$AppPath,[object]$Manifest){
 $checked=0;$lastPercent=-1
 foreach($file in $Manifest.files){
  $target=[IO.Path]::GetFullPath((Join-Path $AppPath $file.path))
  if(-not $target.StartsWith($AppPath+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Package path is outside the application folder.'}
  if(-not (Test-Path -LiteralPath $target -PathType Leaf)){throw 'An application file is missing.'}
  if((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash.ToLowerInvariant() -ne $file.sha256){throw 'An application file did not match its manifest. Existing files were preserved.'}
  $checked++;$percent=50+[int](40*$checked/$Manifest.files.Count)
  if($percent -ne $lastPercent){Send-SetupProgress $percent 'Verifying application files...';$lastPercent=$percent}
 }
}
New-Item -ItemType Directory -Path $installFull -Force | Out-Null
Send-SetupProgress 15 'Checking archive paths and manifest...'
$stagePath=Join-Path $installFull ('.install-'+[Guid]::NewGuid().ToString('N'))
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip=[IO.Compression.ZipFile]::OpenRead($archive)
try{
 foreach($entry in $zip.Entries){
  $entryPath=[IO.Path]::GetFullPath((Join-Path $stagePath $entry.FullName))
  if(-not $entryPath.StartsWith($stagePath+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Unsafe archive path.'}
  if((($entry.ExternalAttributes -shr 16) -band 61440) -eq 40960){throw 'Linked archive entries are not accepted.'}
 }
 $manifestEntry=$zip.GetEntry('bundle-manifest.json')
 if(-not $manifestEntry){throw 'Package manifest missing.'}
 $reader=New-Object IO.StreamReader($manifestEntry.Open())
 try{$manifest=$reader.ReadToEnd() | ConvertFrom-Json}finally{$reader.Dispose()}
}finally{$zip.Dispose()}
if(Test-Path -LiteralPath $versionPath){
 try{Confirm-Payload ([IO.Path]::GetFullPath($versionPath)) $manifest}
 catch{throw ('A different or incomplete copy of '+$version+' already exists. It was left untouched. Use a newer installer or choose a different application folder. '+$_.Exception.Message)}
}
else{
 Send-SetupProgress 25 'Extracting application files...'
 New-Item -ItemType Directory -Path $stagePath | Out-Null
 [IO.Compression.ZipFile]::ExtractToDirectory($archive,$stagePath)
 $stageApp=[IO.Path]::GetFullPath((Join-Path $stagePath 'app'))
 Confirm-Payload $stageApp $manifest
 if(-not $stageApp.StartsWith($installFull+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase) -or -not $versionPath.StartsWith($installFull+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Installation path check failed.'}
 Move-Item -LiteralPath $stageApp -Destination $versionPath
}
Send-SetupProgress 92 'Creating selected shortcuts...'
$launcher=Join-Path $versionPath 'bin\amirahcocli.cmd'
$icon=Join-Path $versionPath 'assets\app-icons\amirahco-cli.ico'
if(-not (Test-Path -LiteralPath $icon -PathType Leaf)){throw 'Application icon is missing. Existing shortcuts were preserved.'}
$shortcutFolders=@()
if(-not $NoDesktopShortcut){$shortcutFolders+=$DesktopPath}
if(-not $NoStartMenuShortcut){$shortcutFolders+=$StartMenuPath}
if($shortcutFolders.Count -gt 0){$shell=New-Object -ComObject WScript.Shell}
foreach($folder in $shortcutFolders){
 New-Item -ItemType Directory -Path $folder -Force | Out-Null
 $shortcut=$shell.CreateShortcut((Join-Path $folder 'AmirahCo CLI Pilot.lnk'))
 $shortcut.TargetPath=Join-Path $env:SystemRoot 'System32\cmd.exe'
 $shortcut.Arguments='/d /c ""'+$launcher+'""'
 $shortcut.WorkingDirectory=$env:USERPROFILE
 $shortcut.IconLocation=$icon+',0'
 $shortcut.Description='Plan projects and work with an AI assistant in your terminal.'
 $shortcut.Save()
}
$desktopShortcut=$null;$startMenuShortcut=$null
if(-not $NoDesktopShortcut){$desktopShortcut=Join-Path $DesktopPath 'AmirahCo CLI Pilot.lnk'}
if(-not $NoStartMenuShortcut){$startMenuShortcut=Join-Path $StartMenuPath 'AmirahCo CLI Pilot.lnk'}
$result=[pscustomobject]@{state='installed';version=$version;application=$versionPath;desktopShortcut=$desktopShortcut;startMenuShortcut=$startMenuShortcut;shortcutIcon=$icon;existingProjectDataPreserved=$true;requiresAdministrator=$false;registryChanged=$false}
if($ReceiptPath){$result | ConvertTo-Json | Set-Content -LiteralPath $ReceiptPath}
Send-SetupProgress 100 'Installation complete.'
Write-Host ('AmirahCo CLI Pilot is installed: '+$launcher)
