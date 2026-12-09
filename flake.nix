{
  description = "obwody — edytor schematów, symulator obwodów i silnik MCP";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs =
    { self, nixpkgs }:
    let
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "x86_64-darwin"
        "aarch64-darwin"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      devShells = forAllSystems (pkgs: {
        # Domyślny shell: Node 24 + binarki z node_modules/.bin (vite, tsc, vitest).
        default = import ./shell.nix { inherit pkgs; };

        # Dodatkowe narzędzia do renderowania narracji lekcji (Piper + FFmpeg).
        # piper-tts (Python) nie ma go w nixpkgs — instalujemy je w lokalnym .venv.
        audio = pkgs.mkShell {
          packages = with pkgs; [
            nodejs_24
            ffmpeg
            python3
          ];

          shellHook = ''
            export PATH="$PWD/node_modules/.bin:$PATH"
            if [ -x "$PWD/.venv/bin/python" ]; then
              export PYTHON="$PWD/.venv/bin/python"
            else
              echo "obwody audio: brak .venv — utwórz go raz:" >&2
              echo "  python3 -m venv .venv && .venv/bin/pip install piper-tts" >&2
            fi
          '';
        };

        # Shell z lokalnym llama-server (llama.cpp) do asystenta AI na M1 / 8 GB RAM.
        ai = pkgs.mkShell {
          packages = with pkgs; [
            nodejs_24
            llama-cpp
            curl
          ];

          shellHook = ''
            export PATH="$PWD/node_modules/.bin:$PATH"
          '';
        };
      });

      formatter = forAllSystems (pkgs: pkgs.nixfmt);
    };
}
