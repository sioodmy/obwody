# Używane zarówno przez `nix-shell`, jak i przez flake (`nix develop`).
{
  pkgs ? import <nixpkgs> { },
}:

pkgs.mkShell {
  packages = with pkgs; [
    nodejs_24
  ];

  shellHook = ''
    export PATH="$PWD/node_modules/.bin:$PATH"
    if [ ! -d node_modules ]; then
      echo "obwody: brak node_modules — uruchom \`npm install\`" >&2
    fi
  '';
}
