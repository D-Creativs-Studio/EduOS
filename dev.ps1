<#
EduOS on this laptop, in Docker.

  .\dev up        Start everything: backend, PostgreSQL, Redis, Celery
                  worker, Celery Beat and the frontend.
  .\dev stop      Stop it all. Everything is kept, so the next "up" is fast.
  .\dev clean     Stop it all and give the disk space back to Windows: removes
                  EduOS's containers and images and Docker's build cache, then
                  shrinks Docker's disk file. Your database is kept.
  .\dev clean -DeleteData
                  The same, and also deletes the local database.

  .\dev status    What is running.
  .\dev logs [service]   Follow the logs (backend, worker, beat, frontend, db, redis).
  .\dev test      Run the backend tests on PostgreSQL.
  .\dev seed      Add the sample school (Academia Elite School).
  .\dev admin     Create your admin account (you choose the password).
  .\dev manage <command>  Any Django command, e.g. .\dev manage makemigrations
#>
param(
    [Parameter(Position = 0)] [string] $Command = "help",
    [Parameter(Position = 1, ValueFromRemainingArguments = $true)] [string[]] $Rest = @(),
    [switch] $DeleteData
)

# Windows PowerShell treats any message a program writes to stderr as an
# error when this is "Stop", so exit codes are checked by hand instead.
$ErrorActionPreference = "Continue"
Set-Location -Path $PSScriptRoot

function Write-Step([string] $Text) { Write-Host "==> $Text" -ForegroundColor Cyan }
function Write-Done([string] $Text) { Write-Host $Text -ForegroundColor Green }
function Write-Warn([string] $Text) { Write-Host $Text -ForegroundColor Yellow }

function Test-DockerRunning {
    docker info --format "{{.ServerVersion}}" 2>&1 | Out-Null
    return ($LASTEXITCODE -eq 0)
}

function Start-DockerDesktop {
    if (Test-DockerRunning) { return }
    Write-Step "Starting Docker Desktop"
    # Installed for everyone (Program Files) or just for this user (AppData).
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA "Programs\DockerDesktop\Docker Desktop.exe"),
        (Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe")
    )
    $exe = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $exe) { throw "Couldn't find Docker Desktop. Open it once by hand, then try again." }
    Start-Process -FilePath $exe | Out-Null
    for ($i = 0; $i -lt 90; $i++) {
        Start-Sleep -Seconds 2
        if (Test-DockerRunning) { Write-Done "Docker is ready."; return }
    }
    throw "Docker Desktop didn't start within 3 minutes. Open it once by hand, then try again."
}

function Get-DockerDisks {
    $root = Join-Path $env:LOCALAPPDATA "Docker\wsl"
    if (-not (Test-Path $root)) { return @() }
    return @(Get-ChildItem -Path $root -Recurse -Filter *.vhdx -ErrorAction SilentlyContinue)
}

function Get-DiskSizeGB {
    $total = 0
    foreach ($disk in Get-DockerDisks) { $total += (Get-Item $disk.FullName).Length }
    return [math]::Round($total / 1GB, 2)
}

function Invoke-Compose {
    docker compose @args
    if ($LASTEXITCODE -ne 0) { throw "docker compose $($args -join ' ') failed." }
}

function Wait-Backend {
    Write-Step "Waiting for the backend"
    for ($i = 0; $i -lt 90; $i++) {
        try {
            $r = Invoke-WebRequest -Uri "http://127.0.0.1:8000/api/health" -UseBasicParsing -TimeoutSec 3
            if ($r.StatusCode -eq 200) { return $true }
        } catch { }
        Start-Sleep -Seconds 2
    }
    return $false
}

function Invoke-Up {
    Start-DockerDesktop
    Write-Step "Building and starting EduOS (the first time downloads about 1 GB)"
    Invoke-Compose up -d --build
    if (Wait-Backend) {
        Write-Done ""
        Write-Done "EduOS is running:"
        Write-Done "  Frontend      http://localhost:5173"
        Write-Done "  Backend API   http://localhost:8000/api/health"
        Write-Done "  Admin panel   http://localhost:8000/admin/"
        Write-Host ""
        Write-Host "First time? Run .\dev seed and .\dev admin. When you're done: .\dev stop (or .\dev clean)."
    } else {
        Write-Warn "The backend didn't answer yet. See what it says with: .\dev logs backend"
    }
}

function Invoke-Stop {
    if (-not (Test-DockerRunning)) { Write-Done "Docker isn't running, so EduOS is already stopped."; return }
    Write-Step "Stopping EduOS (everything is kept)"
    Invoke-Compose stop
    Write-Done "Stopped. Start again with .\dev up."
}

function Invoke-Clean {
    $before = Get-DiskSizeGB
    Write-Host "Docker's disk file is $before GB now."

    if ($DeleteData) {
        $answer = Read-Host "This deletes the local EduOS database (not your code). Type DELETE to go on"
        if ($answer -ne "DELETE") { Write-Warn "Nothing deleted."; return }
    }

    if (Test-DockerRunning) {
        Write-Step "Removing EduOS's containers and images"
        if ($DeleteData) { Invoke-Compose down --rmi all --volumes --remove-orphans }
        else { Invoke-Compose down --rmi all --remove-orphans }

        Write-Step "Clearing Docker's build cache (only speeds up builds; safe to remove)"
        docker builder prune --all --force 2>&1 | Out-Null

        Write-Step "Telling Docker's disk which space is now free"
        docker run --rm --privileged --pid=host alpine:3 nsenter -t 1 -m -- fstrim -av 2>&1 | Out-Null
        docker image rm alpine:3 2>&1 | Out-Null
    } else {
        Write-Warn "Docker isn't running, so there were no containers to remove. Shrinking the disk file only."
    }

    Write-Step "Closing Docker Desktop and WSL so the disk file can be shrunk"
    Get-Process -Name "Docker Desktop", "com.docker.backend", "com.docker.build" -ErrorAction SilentlyContinue | Stop-Process -Force
    Start-Sleep -Seconds 3
    wsl --shutdown 2>&1 | Out-Null
    Start-Sleep -Seconds 5

    $disks = Get-DockerDisks
    if ($disks.Count -eq 0) { Write-Warn "No Docker disk file found."; return }
    $script = Join-Path $env:TEMP "eduos-compact.txt"
    $lines = @()
    foreach ($disk in $disks) {
        $lines += "select vdisk file=`"$($disk.FullName)`""
        $lines += "attach vdisk readonly"
        $lines += "compact vdisk"
        $lines += "detach vdisk"
    }
    Set-Content -Path $script -Value $lines -Encoding ASCII

    Write-Step "Shrinking the disk file (Windows asks for administrator permission)"
    try {
        $p = Start-Process -FilePath "diskpart.exe" -ArgumentList "/s `"$script`"" -Verb RunAs -Wait -PassThru -WindowStyle Hidden
        if ($p.ExitCode -ne 0) { Write-Warn "Windows couldn't shrink the disk file (diskpart exit $($p.ExitCode))." }
    } catch {
        Write-Warn "Skipped shrinking: administrator permission wasn't given."
    } finally {
        Remove-Item -Path $script -ErrorAction SilentlyContinue
    }

    $after = Get-DiskSizeGB
    $saved = [math]::Round($before - $after, 2)
    Write-Done ""
    Write-Done "Docker's disk file: $before GB before, $after GB now ($saved GB given back to Windows)."
    if (-not $DeleteData) { Write-Host "Your EduOS database was kept." }
    Write-Host "Docker Desktop is closed. .\dev up starts it again (and downloads the images again)."
}

switch ($Command.ToLower()) {
    "up"     { Invoke-Up }
    "stop"   { Invoke-Stop }
    "down"   { Invoke-Stop }
    "clean"  { Invoke-Clean }
    "status" { Start-DockerDesktop; Invoke-Compose ps }
    "logs"   { Start-DockerDesktop; docker compose logs -f --tail 100 @Rest }
    "test"   { Start-DockerDesktop; Invoke-Compose run --rm backend python manage.py test @Rest }
    "seed"   { Start-DockerDesktop; Invoke-Compose exec backend python manage.py seed_demo @Rest }
    "admin"  { Start-DockerDesktop; docker compose exec backend python manage.py createsuperuser }
    "manage" { Start-DockerDesktop; Invoke-Compose exec backend python manage.py @Rest }
    default  { Get-Content $PSCommandPath -TotalCount 20 | Select-Object -Skip 1 | Out-Host }
}
