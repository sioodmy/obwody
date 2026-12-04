# obwody

Minimalistyczny canvas do zadań ze **Wstępu do Teorii Obwodów** — połączenie edytora schematów i symulatora obwodów (DC, AC metoda symboliczna, źródła sterowane, cewki sprzężone, stany nieustalone Laplace’a $t \ge 0$) z reaktywnym arkuszem obliczeniowym w stylu SMath / Symbolical oraz wbudowanymi wykresami.

## Uruchomienie (Nix)

```bash
nix-shell --run "npm install"
nix-shell --run "npm run dev"
```

## Testy i budowanie statyczne

```bash
nix-shell --run "npm test"
nix-shell --run "npm run build"
```

Zbudowany katalog `dist/` jest w 100% statyczny (`base: './'`), gotowy do darmowego hostingu:
- **GitHub Pages**: w repozytorium znajduje się gotowy workflow `.github/workflows/deploy.yml` (Settings → Pages → Source: GitHub Actions).
- **Cloudflare Pages**: podłącz repozytorium, komenda budowania `npm run build`, katalog wyjściowy `dist`.
