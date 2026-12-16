param(
    [Parameter(Mandatory=$true)][string]$OutputDirectory,
    [switch]$Test
)
$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$null = New-Item -ItemType Directory -Path $OutputDirectory -Force
$service = Join-Path $OutputDirectory 'CardReset.TestHost.exe'
$core = Join-Path $PSScriptRoot 'ResetApi.cs'
$entry = Join-Path $PSScriptRoot 'Program.cs'
& $compiler /nologo /warnaserror+ /utf8output /codepage:65001 "/out:$service" /reference:System.Web.Extensions.dll $core $entry
if ($LASTEXITCODE) { exit $LASTEXITCODE }
if ($Test) {
    $suite = Join-Path $OutputDirectory 'CardReset.Tests.exe'
    $cases = Join-Path $PSScriptRoot '../tests/BehaviorTests.cs'
    & $compiler /nologo /warnaserror+ /codepage:65001 "/out:$suite" $core $cases
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
    & $suite
    $unitResult = $LASTEXITCODE
    $env:CARD_RESET_TEST_EXE = (Resolve-Path $service).Path
    node --test (Join-Path $PSScriptRoot '../tests/http.test.cjs')
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
    exit $unitResult
}
