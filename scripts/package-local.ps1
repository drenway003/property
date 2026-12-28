# Run after a standalone Next build. Keep the package outside the working tree.
param([string]$Root=(Split-Path -Parent $PSScriptRoot),[string]$Destination=(Join-Path $env:TEMP ("property-book-"+[guid]::NewGuid())))
$ErrorActionPreference='Stop'
$web=Join-Path $Root 'apps/web'
$source=Join-Path $web '.next/standalone'
if(!(Test-Path -LiteralPath "$source/apps/web/server.js")){throw 'Build with PB_LOCAL_ONLY=false first.'}
if((Get-Item "$source/node_modules").LinkType){throw 'Use npm ci in a clean checkout without linked node_modules.'}
if(Test-Path -LiteralPath $Destination){throw 'Choose a fresh destination.'}
function Copy-ReleaseFiles([string]$From,[string]$To){
  robocopy $From $To /E /XJ /R:1 /W:1 /XF .env* *.pem *.key | Out-Null
  if($LASTEXITCODE -ge 8){throw 'Package copy failed.'}
}
Copy-ReleaseFiles $source $Destination
Copy-ReleaseFiles "$web/.next/static" "$Destination/apps/web/.next/static"
if(Test-Path "$web/public"){Copy-ReleaseFiles "$web/public" "$Destination/apps/web/public"}
if(Get-ChildItem $Destination -Recurse -Force -File -Filter '.env*'){throw 'Environment file detected.'}
if(!(Test-Path "$Destination/node_modules/next/dist/server/next.js")){throw 'Next.js runtime is missing.'}
if(!(Test-Path "$Destination/apps/web/.next/static")){throw 'Web assets are missing.'}
Write-Output $Destination
