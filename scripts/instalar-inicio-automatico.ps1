$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$vbsPath = Join-Path $PSScriptRoot 'iniciar-meus-comandos.vbs'
$startupFolder = [Environment]::GetFolderPath('Startup')
$shortcutPath = Join-Path $startupFolder 'Meus Comandos.lnk'

if (-not (Test-Path -LiteralPath $vbsPath)) {
  Write-Host 'ERRO: Arquivo iniciar-meus-comandos.vbs nao encontrado.' -ForegroundColor Red
  exit 1
}

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = $vbsPath
$shortcut.WorkingDirectory = $projectRoot
$shortcut.Description = 'Inicia Meus Comandos e abre no navegador'
$shortcut.Save()

Write-Host ''
Write-Host 'Inicio automatico instalado com sucesso!' -ForegroundColor Green
Write-Host "Atalho criado em: $shortcutPath"
Write-Host ''
Write-Host 'Ao ligar o PC e fazer login, o sistema vai:'
Write-Host '  1. Aguardar o MongoDB'
Write-Host '  2. Subir o servidor (se ainda nao estiver rodando)'
Write-Host '  3. Abrir http://localhost:3000 no navegador'
Write-Host ''
Write-Host 'Logs em: logs\startup.log'
Write-Host 'Para remover: scripts\remover-inicio-automatico.ps1'
Write-Host ''
