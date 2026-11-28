param([int]$Port = 5173)
$ErrorActionPreference = 'Stop'
$proj = $PSScriptRoot

Write-Host "1) Servidor de desarrollo..."
$listening = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if (-not $listening) {
  Start-Process -FilePath 'npm.cmd' -ArgumentList 'run', 'dev' -WorkingDirectory $proj -WindowStyle Hidden
  Start-Sleep -Seconds 7
  Write-Host "   Servidor iniciado (host habilitado)."
} else {
  Write-Host "   Servidor ya corriendo en el puerto $Port."
}

$ip = $null
try { $ip = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -eq 'Dhcp' } | Select-Object -First 1).IPAddress } catch {}
if (-not $ip) { $ip = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1).IPAddress }

Write-Host "2) Tunel HTTPS (ngrok)..."
Start-Process ngrok -ArgumentList 'http', $Port -WindowStyle Hidden | Out-Null
Start-Sleep -Seconds 6
$r = Invoke-RestMethod 'http://127.0.0.1:4040/api/tunnels' -TimeoutSec 5
$url = ($r.tunnels | Where-Object { $_.proto -eq 'https' } | Select-Object -First 1).public_url

Write-Host ""
Write-Host "================ PREVIEW EN EL CELULAR ================"
Write-Host "  HTTPS (instalar como app): $url"
if ($ip) { Write-Host "  LAN (solo navegador): http://$ip`:$Port" }
Write-Host ""
Write-Host "En el telefono (mismo Wi-Fi):"
Write-Host "  1) Abri Chrome y entra a la URL https de arriba."
Write-Host "  2) Menu (tres puntos) > 'Agregar a pantalla de inicio'."
Write-Host "  3) Confirma: se abre como app a pantalla completa."
Write-Host ""
Write-Host "El tunel queda activo mientras ngrok corra. Para cerrarlo:"
Write-Host "    Get-Process ngrok | Stop-Process"
Write-Host "========================================================"
