# Local testing only. Never expose this process through a tunnel.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$envFile = Join-Path $HOME 'Downloads\.env'
if (!(Test-Path -LiteralPath $envFile)) { throw 'Missing test environment file.' }
node "--env-file=$envFile" -e "if(new URL(process.env.SUPABASE_URL).hostname!=='splilaiowqucsdmdvdld.supabase.co')process.exit(1)"
if ($LASTEXITCODE -ne 0) {throw 'Incorrect Supabase test project.'}
if (!(Test-Path apps/web/.next/BUILD_ID)) {
  $env:PB_LOCAL_ONLY='true'
  npm run build
  if ($LASTEXITCODE -ne 0) {throw 'Build failed.'}
}
$keyFile=Join-Path $env:LOCALAPPDATA 'PropertyBook\test-identity.key';[void][IO.Directory]::CreateDirectory((Split-Path $keyFile))
if(!(Test-Path -LiteralPath $keyFile)){[IO.File]::WriteAllText($keyFile,[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N'))}
$env:NIC_HMAC_SECRET=[IO.File]::ReadAllText($keyFile)
$env:PB_TEST_ENVIRONMENT='true'
$env:PB_LOCAL_ONLY='false'
$env:SMS_PROVIDER='sandbox'
$env:EXPOSE_SANDBOX_OTP='true'
$env:NEXT_TELEMETRY_DISABLED='1'
$env:PLATFORM_MODE='FREE'
$env:ALLOW_DEV_ACCOUNT_SWITCHER='false'
$env:SESSION_SECRET=[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N');
node "--env-file=$envFile" node_modules/next/dist/bin/next start apps/web -H 127.0.0.1 -p 3101
