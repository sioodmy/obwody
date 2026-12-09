<#
.SYNOPSIS
  One-liner Windows RTX 4060 trainer for obwody Qwen3-1.7B + instant download link!

.DESCRIPTION
  Paste ONE command in PowerShell on Windows (with RTX 4060 / NVIDIA GPU):
    irm https://raw.githubusercontent.com/sioodmy/obwody/main/training/run.ps1 | iex

  What it does automatically:
    1. Checks NVIDIA GPU (nvidia-smi)
    2. Installs uv (fast Python/CUDA package manager) if missing
    3. Clones or updates obwody into $HOME\obwody-train (or uses current folder if already inside repo)
    4. Installs PyTorch CUDA 12.4 + Transformers/PEFT/TRL/BitsAndBytes/GGUF in isolated venv
    5. Runs QLoRA fine-tuning of Qwen3-1.7B (~12-20 min on RTX 4060 8GB)
    6. Converts & quantizes to obwody-qwen3-1.7b-Q4_K_M.gguf (~1.1 GB, ideal for M1 8GB RAM!)
    7. Starts a local LAN HTTP server + zero-account Cloudflare Quick Tunnel and prints
       the exact link & curl command to paste on your M1 Linux laptop!
#>

$ErrorActionPreference = "Stop"

$RepoUrl = if ($env:OBWODY_REPO) { $env:OBWODY_REPO } else { "https://github.com/sioodmy/obwody.git" }
$WorkDir = if (Test-Path ".\training\train_qwen3.py") { (Get-Location).Path } else { Join-Path $HOME "obwody-train" }
$ModelName = "obwody-qwen3-0.6b-Q4_K_M.gguf"
$ServePort = 8765

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  obwody — Qwen3-1.7B Fine-Tune & GGUF Builder (RTX 4060)   " -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Verify NVIDIA GPU
if (-not (Get-Command nvidia-smi -ErrorAction SilentlyContinue)) {
    throw "Nie wykryto nvidia-smi. Zainstaluj sterowniki NVIDIA na Windowsie i spróbuj ponownie."
}
Write-Host "[1/7] Wykryto GPU:" -ForegroundColor Green
nvidia-smi --query-gpu=name,memory.total --format=csv,noheader

# 2. Ensure uv is installed
if (-not (Get-Command uv -ErrorAction SilentlyContinue)) {
    Write-Host "[2/7] Instaluję uv (szybki manager Pythona)..." -ForegroundColor Yellow
    irm https://astral.sh/uv/install.ps1 | iex
    $env:Path = "$HOME\.local\bin;$HOME\.cargo\bin;$env:Path"
} else {
    Write-Host "[2/7] uv już zainstalowany." -ForegroundColor Green
}

# 3. Clone or update repo if needed
if (-not (Test-Path (Join-Path $WorkDir "training\train_qwen3.py"))) {
    Write-Host "[3/7] Pobieram repozytorium do $WorkDir ..." -ForegroundColor Yellow
    if (Get-Command git -ErrorAction SilentlyContinue) {
        if (Test-Path $WorkDir) {
            Push-Location $WorkDir
            git pull --ff-only
            Pop-Location
        } else {
            git clone --depth 1 $RepoUrl $WorkDir
        }
    } else {
        # Zero-git fallback: download GitHub main zip directly!
        $zipUrl = ($RepoUrl -replace '\.git$', '') + "/archive/refs/heads/main.zip"
        $zipPath = Join-Path $env:TEMP "obwody-main.zip"
        Invoke-WebRequest -Uri $zipUrl -OutFile $zipPath
        $extractTmp = Join-Path $env:TEMP "obwody-extract"
        if (Test-Path $extractTmp) { Remove-Item $extractTmp -Recurse -Force }
        Expand-Archive -Path $zipPath -DestinationPath $extractTmp -Force
        $inner = Get-ChildItem $extractTmp -Directory | Select-Object -First 1
        if (Test-Path $WorkDir) { Remove-Item $WorkDir -Recurse -Force }
        Move-Item $inner.FullName $WorkDir
    }
} else {
    Write-Host "[3/7] Używam lokalnego repozytorium: $WorkDir" -ForegroundColor Green
}

Set-Location $WorkDir

# 4. Ensure dataset exists
$TrainJsonl = Join-Path $WorkDir "training\data\train.jsonl"
if (-not (Test-Path $TrainJsonl)) {
    if (Get-Command npm -ErrorAction SilentlyContinue) {
        Write-Host "[4/7] Generuję zweryfikowany dataset (npm run ai:dataset)..." -ForegroundColor Yellow
        npm install --no-audit --no-fund
        npm run ai:dataset
    } else {
        throw "Brak pliku training/data/train.jsonl oraz brak Node.js. Wygeneruj i wrzuć training/data/train.jsonl do repo."
    }
} else {
    $lineCount = (Get-Content $TrainJsonl | Measure-Object -Line).Lines
    Write-Host "[4/7] Dataset gotowy: $lineCount zweryfikowanych rozmów." -ForegroundColor Green
}

# 5. Setup Python 3.11 + CUDA PyTorch venv via uv
$VenvDir = Join-Path $WorkDir ".venv-train"
$PyExe = Join-Path $VenvDir "Scripts\python.exe"
if (-not (Test-Path $PyExe)) {
    Write-Host "[5/7] Tworzę środowisko Python 3.11 + PyTorch CUDA 12.4..." -ForegroundColor Yellow
    uv venv --python 3.11 $VenvDir
    uv pip install --python $PyExe --index-url https://download.pytorch.org/whl/cu124 torch torchvision
    uv pip install --python $PyExe transformers peft trl bitsandbytes accelerate datasets gguf sentencepiece protobuf huggingface_hub
} else {
    Write-Host "[5/7] Środowisko .venv-train już gotowe." -ForegroundColor Green
}

# 6. Run QLoRA fine-tuning + FP16 merge
Write-Host "[6/7] Rozpoczynam fine-tuning Qwen3-0.6B na RTX 4060 (~5-10 min)..." -ForegroundColor Yellow
& $PyExe "training\train_qwen3.py"
if ($LASTEXITCODE -ne 0) { throw "Trening zakończył się błędem (exit $LASTEXITCODE)." }

# 7. Convert merged HF -> F16 GGUF -> Q4_K_M GGUF
Write-Host "[7/7] Konwersja i kwantyzacja do $ModelName (~400 MB)..." -ForegroundColor Yellow
$ToolsDir = Join-Path $WorkDir "training\tools"
$OutDir = Join-Path $WorkDir "training\out"
$MergedDir = Join-Path $OutDir "merged_hf"
$F16Gguf = Join-Path $OutDir "obwody-qwen3-0.6b-f16.gguf"
$Q4Gguf = Join-Path $OutDir $ModelName
New-Item -ItemType Directory -Force -Path $ToolsDir | Out-Null

$ConvertPy = Join-Path $ToolsDir "convert_hf_to_gguf.py"
if (-not (Test-Path $ConvertPy)) {
    Write-Host "  -> Pobieram convert_hf_to_gguf.py z llama.cpp..." -ForegroundColor DarkGray
    Invoke-WebRequest -Uri "https://raw.githubusercontent.com/ggml-org/llama.cpp/master/convert_hf_to_gguf.py" -OutFile $ConvertPy
}

& $PyExe $ConvertPy $MergedDir --outfile $F16Gguf --outtype f16
if ($LASTEXITCODE -ne 0) { throw "Konwersja do F16 GGUF nie powiodła się." }

$QuantExe = Get-ChildItem -Path $ToolsDir -Filter "llama-quantize.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $QuantExe) {
    Write-Host "  -> Pobieram llama-quantize.exe z najnowszego wydania llama.cpp..." -ForegroundColor DarkGray
    $rel = Invoke-RestMethod -Uri "https://api.github.com/repos/ggml-org/llama.cpp/releases/latest" -Headers @{ "User-Agent" = "obwody-trainer" }
    $asset = $rel.assets | Where-Object { $_.name -match "win-cpu-x64\.zip$" -or $_.name -match "win-avx2-x64\.zip$" } | Select-Object -First 1
    if (-not $asset) {
        $asset = $rel.assets | Where-Object { $_.name -match "win.*x64\.zip$" } | Select-Object -First 1
    }
    if (-not $asset) { throw "Nie znaleziono paczki llama.cpp dla Windows x64." }
    $llamaZip = Join-Path $ToolsDir "llama-bin.zip"
    Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $llamaZip
    Expand-Archive -Path $llamaZip -DestinationPath (Join-Path $ToolsDir "llama-bin") -Force
    $QuantExe = Get-ChildItem -Path (Join-Path $ToolsDir "llama-bin") -Filter "llama-quantize.exe" -Recurse | Select-Object -First 1
}

& $QuantExe.FullName $F16Gguf $Q4Gguf Q4_K_M
if ($LASTEXITCODE -ne 0) { throw "Kwantyzacja Q4_K_M nie powiodła się." }
Remove-Item $F16Gguf -Force -ErrorAction SilentlyContinue

# Prepare clean publish folder with index.html + model + Modelfile
$PubDir = Join-Path $OutDir "share"
New-Item -ItemType Directory -Force -Path $PubDir | Out-Null
Copy-Item $Q4Gguf (Join-Path $PubDir $ModelName) -Force
if (Test-Path (Join-Path $OutDir "Modelfile")) {
    Copy-Item (Join-Path $OutDir "Modelfile") (Join-Path $PubDir "Modelfile") -Force
}

$SizeMB = [math]::Round((Get-Item (Join-Path $PubDir $ModelName)).Length / 1MB, 1)
$IndexHtml = @"
<!doctype html><html><head><meta charset="utf-8"><title>obwody GGUF</title>
<style>body{font-family:system-ui,sans-serif;max-width:640px;margin:60px auto;padding:0 20px;line-height:1.6}
a.btn{display:inline-block;padding:12px 20px;background:#1d4ed8;color:#fff;text-decoration:none;border-radius:8px;font-weight:600}
code{background:#f3f2ee;padding:3px 6px;border-radius:4px}</style></head>
<body><h1>obwody — wytrenowany model gotowy!</h1>
<p>Plik: <strong>$ModelName</strong> ($SizeMB MB)</p>
<p><a class="btn" href="/$ModelName">Pobierz $ModelName</a></p>
<p>Na swoim M1 Linuxie uruchom po prostu:</p>
<pre><code>./scripts/obwody-ai &lt;TEN_LINK&gt;/$ModelName</code></pre>
</body></html>
"@
Set-Content -Path (Join-Path $PubDir "index.html") -Value $IndexHtml -Encoding UTF8

# Determine LAN IP
$LanIp = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -notmatch "Loopback|vEthernet|WSL" -and $_.IPAddress -notlike "169.254.*" } | Select-Object -First 1 -ExpandProperty IPAddress)
if (-not $LanIp) { $LanIp = "127.0.0.1" }

# Start lightweight HTTP server in background
$ServerProc = Start-Process -FilePath $PyExe -ArgumentList "-m", "http.server", "$ServePort", "--bind", "0.0.0.0", "--directory", $PubDir -PassThru -WindowStyle Hidden

# Download cloudflared.exe for zero-account instant public HTTPS link
$CfExe = Join-Path $ToolsDir "cloudflared.exe"
$TunnelUrl = $null
$CfProc = $null
try {
    if (-not (Test-Path $CfExe)) {
        Write-Host "  -> Pobieram cloudflared.exe do wystawienia linku HTTPS..." -ForegroundColor DarkGray
        Invoke-WebRequest -Uri "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $CfExe
    }
    $CfLog = Join-Path $ToolsDir "cloudflared.log"
    if (Test-Path $CfLog) { Remove-Item $CfLog -Force }
    $CfProc = Start-Process -FilePath $CfExe -ArgumentList "tunnel", "--url", "http://127.0.0.1:$ServePort", "--logfile", $CfLog -PassThru -WindowStyle Hidden
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 500
        if (Test-Path $CfLog) {
            $content = Get-Content $CfLog -Raw -ErrorAction SilentlyContinue
            if ($content -match "(https://[a-z0-9-]+\.trycloudflare\.com)") {
                $TunnelUrl = $Matches[1]
                break
            }
        }
    }
} catch {
    Write-Host "  (Pominięto tunel Cloudflare — użyj linku LAN poniżej)" -ForegroundColor DarkYellow
}

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  GOTOWE! Model: $ModelName ($SizeMB MB)" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
Write-Host "  Link w sieci lokalnej (najszybszy na tym samym Wi-Fi):" -ForegroundColor Cyan
Write-Host "    http://${LanIp}:${ServePort}/${ModelName}" -ForegroundColor White
Write-Host ""
if ($TunnelUrl) {
    Write-Host "  Publiczny link HTTPS (działa z dowolnej sieci):" -ForegroundColor Cyan
    Write-Host "    ${TunnelUrl}/${ModelName}" -ForegroundColor White
    Write-Host ""
    Write-Host "  Wklej tę jedną komendę na swoim M1 Linuxie (pobierze i odpali AI!):" -ForegroundColor Yellow
    Write-Host "    ./scripts/obwody-ai ${TunnelUrl}/${ModelName}" -ForegroundColor White
} else {
    Write-Host "  Wklej tę jedną komendę na swoim M1 Linuxie:" -ForegroundColor Yellow
    Write-Host "    ./scripts/obwody-ai http://${LanIp}:${ServePort}/${ModelName}" -ForegroundColor White
}
Write-Host ""
Write-Host "  Lokalny plik na Windowsie: $Q4Gguf" -ForegroundColor DarkGray
Write-Host "  Naciśnij ENTER po pobraniu modelu, aby zamknąć serwer..." -ForegroundColor Yellow
Read-Host

if ($CfProc -and -not $CfProc.HasExited) { Stop-Process -Id $CfProc.Id -Force -ErrorAction SilentlyContinue }
if ($ServerProc -and -not $ServerProc.HasExited) { Stop-Process -Id $ServerProc.Id -Force -ErrorAction SilentlyContinue }
