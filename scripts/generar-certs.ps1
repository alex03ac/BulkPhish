# Genera un certificado TLS autofirmado para DESARROLLO en gateway/certs/ (Windows / PowerShell).
# Requiere openssl en el PATH (viene con Git para Windows). Si no lo tienes,
# genera el certificado desde WSL o Git Bash:  ./scripts/generar-certs.sh
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

$destino = Join-Path (Get-Location) 'gateway\certs'
New-Item -ItemType Directory -Force -Path $destino | Out-Null

if (Test-Path (Join-Path $destino 'cert.pem')) {
    Write-Host 'Ya existe gateway/certs/cert.pem: no se sobrescribe. Borralo si quieres uno nuevo.'
    exit 0
}

if (-not (Get-Command openssl -ErrorAction SilentlyContinue)) {
    Write-Host 'No se encontro openssl. Instalalo (viene con Git para Windows) o genera el certificado desde WSL/Git Bash:'
    Write-Host '  ./scripts/generar-certs.sh'
    exit 1
}

openssl req -x509 -newkey rsa:2048 -nodes -days 365 `
  -keyout (Join-Path $destino 'key.pem') -out (Join-Path $destino 'cert.pem') `
  -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1'

Write-Host 'Certificado autofirmado creado en gateway/certs/ (valido 365 dias, CN=localhost).'
Write-Host 'El navegador mostrara un aviso de "sitio no confiable": es normal con un certificado autofirmado.'
