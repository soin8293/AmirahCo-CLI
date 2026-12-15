param([string]$SourceRoot,[string]$StageRoot)
$art=Get-Content -LiteralPath (Join-Path $SourceRoot 'src\components\LogoV2\elricMatrixMask.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$mask=($art.sizes | Where-Object columns -eq 72).mask
if($mask.Count -ne 26 -or @($mask | Where-Object {$_ -notmatch '^[0-9 ]{72}$'}).Count){throw 'Invalid Elric mask.'}
$file=Join-Path $StageRoot 'elric-mask.txt'
[IO.File]::WriteAllLines($file,[string[]]$mask,[Text.Encoding]::ASCII)
'/resource:'+$file+',AmirahCo.Elric'
# Use the embedded PNG directly. Framework Icon.ToBitmap misreads PNG-compressed frames.
$ico=[IO.File]::ReadAllBytes((Join-Path $SourceRoot 'assets\terminal-icons\amirahco-white-on-emerald.ico'))
$png=Join-Path $StageRoot 'logo.png'
$frame=6
while($frame -lt 6+16*[BitConverter]::ToUInt16($ico,4) -and $ico[$frame] -ne 96){$frame+=16}
if($frame -ge 6+16*[BitConverter]::ToUInt16($ico,4)){throw 'Missing 96px logo.'}
$start=[BitConverter]::ToUInt32($ico,$frame+12)
$length=[BitConverter]::ToUInt32($ico,$frame+8)
[IO.File]::WriteAllBytes($png,$ico[$start..($start+$length-1)])
'/resource:'+$png+',AmirahCo.Logo'
Join-Path $SourceRoot 'packaging\windows\SetupStyle.cs'
