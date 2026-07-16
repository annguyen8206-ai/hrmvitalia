from pathlib import Path

path = Path("public/api/index.php")
text = path.read_text(encoding="utf-8")
markers = ("Ã", "Â", "áº", "á»", "Ä", "Æ")

for line_no, line in enumerate(text.splitlines(), 1):
    if any(marker in line for marker in markers):
        print(f"{line_no}: {ascii(line)}")
