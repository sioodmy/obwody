# Fine-tuning lokalnego modelu `obwody` (`Qwen3-1.7B`)

Ten katalog zawiera pełny pipeline do wytrenowania ultra-lekkiego modelu `Qwen3-1.7B` (`Q4_K_M`, ~1.1 GB RAM — idealny pod Apple M1 8 GB RAM) z pełną obsługą narzędzi `obwody`, streamowanego `<think>` i lokalnej bazy wiedzy.

## 1. Wygenerowanie zweryfikowanego datasetu (u siebie)

Dataset powstaje przez uruchomienie **prawdziwego silnika `obwody`** — każda liczba, równanie LaTeX i trajektoria self-correction jest w 100% zweryfikowana:

```bash
npm run knowledge:index   # indeksuje knowledge/*.txt (opcjonalnie: npm run knowledge:scrape -- <url>)
npm run ai:dataset        # generuje training/data/train.jsonl i eval.jsonl
```

## 2. Trening jednym poleceniem na Windowsie (RTX 4060 8 GB)

Na komputerze z Windows i kartą RTX 4060 otwórz **PowerShell** i wklej **jedną komendę**:

```powershell
irm https://raw.githubusercontent.com/sioodmy/obwody/main/training/run.ps1 | iex
```

*(Jeśli repozytorium jest już sklonowane lokalnie na Windowsie, możesz po prostu odpalić: `powershell -ExecutionPolicy Bypass -File .\training\run.ps1`.)*

Skrypt sam:
1. zainstaluje `uv` (bez ręcznego stawiania Pythona/Conda),
2. pobierze PyTorch CUDA 12.4 + Transformers/PEFT/TRL/BitsAndBytes,
3. wytrenuje `Qwen3-1.7B` QLoRA w ~12–20 min (zużycie ~5.5 GB VRAM),
4. scali wagi i skwantyzuje model do **`obwody-qwen3-1.7b-Q4_K_M.gguf` (~1.1 GB)**,
5. wystawi **link w sieci lokalnej + link `https://...trycloudflare.com`** i wypisze gotową komendę do wklejenia na M1!

## 3. Uruchomienie na Apple M1 Linux (8 GB RAM)

Po zakończeniu treningu wklej na swoim M1 wypisany link:

```bash
./scripts/obwody-ai https://<twoj-link>.trycloudflare.com/obwody-qwen3-1.7b-Q4_K_M.gguf
```

Chcesz przetestować czat AI **od razu, jeszcze przed treningiem** na bazowym `Qwen3-1.7B`?

```bash
./scripts/obwody-ai --base
```

Następnie w aplikacji `obwody` kliknij **Czat AI** (`Ctrl+I`) w górnym pasku!
