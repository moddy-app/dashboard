#!/usr/bin/env python3
"""Installe Google Sans variable dans le dashboard (fichiers + @font-face).

Source : la version variable de Google Fonts (OFL), empaquetée par Fontsource.
On prend les fichiers « full », qui portent les trois axes :

  wght 400-700    la graisse, continue
  opsz 17-18      la taille optique : 17 est le dessin « Text » (plus large, plus
                  aéré), 18 le dessin « Display ». Le navigateur choisit seul
                  d'après la taille du texte (`font-optical-sizing: auto`).
  GRAD -50-200    l'épaisseur du trait sans changer la largeur (thème sombre)

Usage :
    npm pack @fontsource-variable/google-sans && tar xzf fontsource-*.tgz
    python3 scripts/build-fonts.py package
"""

from __future__ import annotations

import re
import shutil
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent.parent / "app"
SUBSETS = [
    "cyrillic-ext", "cyrillic", "greek-ext", "greek",
    "vietnamese", "symbols", "latin-ext", "latin",
]
HEADER = """/* Google Sans variable : généré par scripts/build-fonts.py, ne pas éditer à la main.
   Un fichier par (style, plage Unicode), toutes graisses comprises : le navigateur
   ne télécharge que les plages réellement affichées. */
"""


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    package = Path(sys.argv[1])
    out = APP / "public" / "fonts"
    for old in out.glob("google-sans-*.woff2"):
        old.unlink()

    css = [HEADER]
    for style, sheet in (("normal", "full.css"), ("italic", "full-italic.css")):
        source = (package / sheet).read_text()
        for subset in SUBSETS:
            name = f"google-sans-{subset}-full-{style}.woff2"
            block = next(b for b in source.split("@font-face") if name in b)
            unicode_range = re.search(r"unicode-range:\s*([^;]+);", block).group(1)
            target = f"google-sans-{subset}{'-italic' if style == 'italic' else ''}.woff2"
            shutil.copyfile(package / "files" / name, out / target)
            css.append(
                "@font-face {\n"
                '  font-family: "Google Sans";\n'
                f"  font-style: {style};\n"
                "  font-weight: 400 700;\n"
                "  font-display: swap;\n"
                f'  src: url("/fonts/{target}") format("woff2");\n'
                f"  unicode-range: {unicode_range};\n"
                "}"
            )
    (APP / "src" / "fonts.css").write_text("\n".join(css) + "\n")
    total = sum(f.stat().st_size for f in out.glob("google-sans-*.woff2"))
    print(f"{len(css) - 1} fichiers, {total // 1024} Ko")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
