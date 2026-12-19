from pathlib import Path

root = Path(__file__).resolve().parent
template = (root / "template.html").read_text(encoding="utf-8")
fonts = (root / "fonts.css").read_text(encoding="utf-8")
style = (root / "style.css").read_text(encoding="utf-8")
script = (root / "game.js").read_text(encoding="utf-8")

out = (template
       .replace("/*FONTS*/", fonts)
       .replace("/*STYLE*/", style)
       .replace("/*SCRIPT*/", script))

dest = root.parent / "index.html"
dest.write_text(out, encoding="utf-8")
print(f"built {dest} ({dest.stat().st_size:,} bytes)")
