$startupFolder = [Environment]::GetFolderPath('Startup')
$shortcutPath = Join-Path $startupFolder 'Meus Comandos.lnk'

if (Test-Path -LiteralPath $shortcutPath) {
  Remove-Item -LiteralPath $shortcutPath -Force
  Write-Host 'Inicio automatico removido.' -ForegroundColor Green
} else {
  Write-Host 'Nenhum atalho de inicio automatico encontrado.' -ForegroundColor Yellow
}
