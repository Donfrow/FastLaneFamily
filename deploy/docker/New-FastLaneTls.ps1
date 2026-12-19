param(
    [Parameter(Mandatory = $true)]
    [Alias('LanAddress')]
    [System.Net.IPAddress]$NetworkAddress,
    [ValidateRange(1, 65535)]
    [Alias('LanPort')]
    [int]$NetworkPort = 17442,
    [string]$OpenSslPath = 'C:\Program Files\Git\usr\bin\openssl.exe'
)

$ErrorActionPreference = 'Stop'
if ($NetworkAddress.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork -or
    [System.Net.IPAddress]::IsLoopback($NetworkAddress) -or $NetworkAddress.Equals([System.Net.IPAddress]::Any)) {
    throw 'Supply the IPv4 address of the private network interface.'
}

$tlsDirectory = Join-Path $PSScriptRoot 'tls'
$caCertificate = Join-Path $tlsDirectory 'ca.crt'
$caKey = Join-Path $tlsDirectory 'ca.key'
$leafCertificate = Join-Path $tlsDirectory 'leaf.crt'
$leafKey = Join-Path $tlsDirectory 'leaf.key'
$leafRequest = Join-Path $tlsDirectory 'leaf.csr'
$leafExtensions = Join-Path $tlsDirectory 'leaf.ext'
$composeEnv = Join-Path $PSScriptRoot '.env'
$networkConfig = @("FASTLANE_NETWORK_IP=$NetworkAddress", "FASTLANE_NETWORK_PORT=$NetworkPort")
if (Test-Path -LiteralPath $composeEnv) {
    $existingNetwork = @(Get-Content -LiteralPath $composeEnv | Where-Object { $_ -match '^FASTLANE_NETWORK_(IP|PORT)=' })
    if ($existingNetwork.Count -eq 0) {
        $existingNetwork = @(Get-Content -LiteralPath $composeEnv |
            Where-Object { $_ -match '^FASTLANE_LAN_(IP|PORT)=' } |
            ForEach-Object { $_ -replace '^FASTLANE_LAN_', 'FASTLANE_NETWORK_' })
    }
    if ($existingNetwork.Count -ne 2 -or (Compare-Object ($networkConfig | Sort-Object) ($existingNetwork | Sort-Object))) {
        throw "The existing $composeEnv describes a different network endpoint."
    }
}

function Invoke-OpenSsl {
    & $OpenSslPath @args
    if ($LASTEXITCODE -ne 0) { throw "OpenSSL failed ($LASTEXITCODE) while running $($args[0])." }
}

if (-not (Test-Path -LiteralPath $tlsDirectory)) {
    New-Item -ItemType Directory -Path $tlsDirectory | Out-Null
    $caArguments = @('req', '-x509', '-new', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256',
        '-noenc', '-sha256', '-days', '730', '-keyout', $caKey, '-out', $caCertificate,
        '-subj', '/CN=FastLaneFamily Private Network CA', '-addext', 'basicConstraints=critical,CA:TRUE,pathlen:0',
        '-addext', 'keyUsage=critical,keyCertSign,cRLSign')
    Invoke-OpenSsl @caArguments
    $requestArguments = @('req', '-new', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256',
        '-noenc', '-sha256', '-keyout', $leafKey, '-out', $leafRequest, '-subj', "/CN=$NetworkAddress")
    Invoke-OpenSsl @requestArguments
    @(
        'basicConstraints=critical,CA:FALSE'
        'keyUsage=critical,digitalSignature'
        'extendedKeyUsage=serverAuth'
        "subjectAltName=IP:$NetworkAddress,IP:127.0.0.1"
    ) | Set-Content -Encoding ASCII -LiteralPath $leafExtensions
    $signArguments = @('x509', '-req', '-in', $leafRequest, '-CA', $caCertificate, '-CAkey', $caKey,
        '-CAcreateserial', '-out', $leafCertificate, '-days', '365', '-sha256', '-extfile', $leafExtensions)
    Invoke-OpenSsl @signArguments
}

if (-not (Test-Path -LiteralPath $leafKey -PathType Leaf)) {
    throw "Missing FastLaneFamily TLS leaf key in $tlsDirectory."
}
Invoke-OpenSsl verify -CAfile $caCertificate -purpose sslserver -verify_ip "$NetworkAddress" $leafCertificate
Invoke-OpenSsl verify -CAfile $caCertificate -purpose sslserver -verify_ip '127.0.0.1' $leafCertificate
if (-not (Test-Path -LiteralPath $composeEnv)) {
    $networkConfig | Set-Content -Encoding ASCII -LiteralPath $composeEnv
}
Write-Output "FastLaneFamily endpoint: https://${NetworkAddress}:$NetworkPort/network"
Write-Output "Public CA certificate for controllers: $caCertificate"
