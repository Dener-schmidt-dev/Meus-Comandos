$ErrorActionPreference = 'Stop'

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$NodeExe = 'C:\Program Files\nodejs\node.exe'
if (-not (Test-Path -LiteralPath $NodeExe)) {
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  if ($nodeCmd) { $NodeExe = $nodeCmd.Source }
}
$Port = 3000
$Url = 'http://localhost:3000'
$LogDir = Join-Path $ProjectRoot 'logs'
$LogFile = Join-Path $LogDir 'startup.log'

function Write-Log([string]$Message) {
  if (-not (Test-Path -LiteralPath $LogDir)) {
    New-Item -ItemType Directory -Path $LogDir | Out-Null
  }
  $line = '[{0}] {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
  Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8
}

function Test-Port([int]$TargetPort) {
  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $client.Connect('127.0.0.1', $TargetPort)
    $open = $client.Connected
    $client.Close()
    return $open
  } catch {
    return $false
  }
}

function Ensure-MongoDB {
  $svc = Get-Service -Name 'MongoDB' -ErrorAction SilentlyContinue
  if (-not $svc) { return }

  if ($svc.Status -eq 'Running') { return }

  $attempts = 0
  while ($svc.Status -ne 'Running' -and $attempts -lt 24) {
    Start-Sleep -Milliseconds 500
    $svc.Refresh()
    $attempts++
  }

  if ($svc.Status -ne 'Running') {
    Start-Service MongoDB -ErrorAction SilentlyContinue
    $attempts = 0
    while ($svc.Status -ne 'Running' -and $attempts -lt 20) {
      Start-Sleep -Milliseconds 500
      $svc.Refresh()
      $attempts++
    }
    if ($svc.Status -eq 'Running') {
      Write-Log 'MongoDB iniciado pelo script de startup'
    }
  }
}

try {
  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  Write-Log 'Startup automatico iniciado'

  Ensure-MongoDB

  if (Test-Port $Port) {
    Start-Process $Url
    Write-Log ("Navegador aberto (servidor ja rodando) em {0}ms" -f $sw.ElapsedMilliseconds)
    exit 0
  }

  if (-not $NodeExe -or -not (Test-Path -LiteralPath $NodeExe)) {
    Write-Log 'ERRO: Node.js nao encontrado'
    exit 1
  }

  $serverScript = Join-Path $ProjectRoot 'server.js'
  Start-Process -FilePath $NodeExe -ArgumentList "`"$serverScript`"" -WorkingDirectory $ProjectRoot -WindowStyle Hidden
  Write-Log ("Servidor Node disparado em {0}ms" -f $sw.ElapsedMilliseconds)

  Start-Process $Url
  Write-Log ("Navegador aberto em {0}ms" -f $sw.ElapsedMilliseconds)

  $waited = 0
  while (-not (Test-Port $Port) -and $waited -lt 120) {
    Start-Sleep -Milliseconds 250
    $waited++
  }

  if (Test-Port $Port) {
    Write-Log ("Servidor confirmado em {0}ms total" -f $sw.ElapsedMilliseconds)
  } else {
    Write-Log ("AVISO: Servidor ainda nao respondeu apos {0}ms" -f $sw.ElapsedMilliseconds)
  }
} catch {
  Write-Log "ERRO: $($_.Exception.Message)"
  exit 1
}
