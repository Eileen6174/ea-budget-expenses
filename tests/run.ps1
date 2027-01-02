param([string]$Chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe',[string]$MaybankImage,[ValidatePattern('^[0-9.,-]+$')][string]$ExpectedAmounts,
    [string]$RhbImage,[ValidatePattern('^[0-9.,-]+$')][string]$RhbAmounts)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$work = Join-Path $env:TEMP ("personal-apps-tests-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $work | Out-Null
foreach ($file in 'work.js','work-data.js','work.css','bank.js','bank.css','church.js','online.js','profiles.js','personal.css','rotation.js','tests/checks.js') {
    Copy-Item -LiteralPath (Join-Path $root $file) -Destination $work
}
Copy-Item (Join-Path $root vendor) $work -Recurse
$page = [IO.File]::ReadAllText((Join-Path $root 'index.html'))
if ($RhbImage) {
    $url = ([uri](Resolve-Path -LiteralPath $RhbImage).Path).AbsoluteUri
    $page = $page.Replace('</body>', '<script>window.rhbImage='+ (ConvertTo-Json -Compress $url) +';window.rhbAmounts="'+$RhbAmounts+'"</script></body>')
}
if ($MaybankImage) {
    $url = ([uri](Resolve-Path -LiteralPath $MaybankImage).Path).AbsoluteUri
    $page = $page.Replace('</body>', '<script>window.testImage='+ (ConvertTo-Json -Compress $url) +';window.expectedAmounts="'+$ExpectedAmounts+'"</script></body>')
}
[IO.File]::WriteAllText((Join-Path $work 'check.html'), $page.Replace('</body>','<script src="checks.js"></script></body>'))
[IO.File]::WriteAllText((Join-Path $work 'phone.html'), '<title>waiting</title><iframe width="360" height="800" src="check.html"></iframe>')
foreach ($name in 'check','phone') {
    $url = ([uri](Join-Path $work "$name.html")).AbsoluteUri
    $result = & $Chrome --headless --allow-file-access-from-files --disable-gpu --no-first-run --disable-background-networking "--user-data-dir=$work\profile-$name" --window-size=1350,920 --virtual-time-budget=600000 --dump-dom $url | Select-String '<title>'
    Write-Output $result
    if ("$result" -notmatch '<title>PASS ') {throw "Regression in $name. Inspect $work"}
}
