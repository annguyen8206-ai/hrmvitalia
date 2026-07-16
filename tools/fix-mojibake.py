from pathlib import Path

PATHS = [Path("public/api/index.php")]

CP1252_SPECIALS = {
    "\u20ac": 0x80,
    "\u201a": 0x82,
    "\u0192": 0x83,
    "\u201e": 0x84,
    "\u2026": 0x85,
    "\u2020": 0x86,
    "\u2021": 0x87,
    "\u02c6": 0x88,
    "\u2030": 0x89,
    "\u0160": 0x8A,
    "\u2039": 0x8B,
    "\u0152": 0x8C,
    "\u017d": 0x8E,
    "\u2018": 0x91,
    "\u2019": 0x92,
    "\u201c": 0x93,
    "\u201d": 0x94,
    "\u2022": 0x95,
    "\u2013": 0x96,
    "\u2014": 0x97,
    "\u02dc": 0x98,
    "\u2122": 0x99,
    "\u0161": 0x9A,
    "\u203a": 0x9B,
    "\u0153": 0x9C,
    "\u017e": 0x9E,
    "\u0178": 0x9F,
}

MARKERS = ("Ã", "Â", "áº", "á»", "Ä", "Æ", "Å")


def encodable_byte(ch: str) -> int | None:
    code = ord(ch)
    if code <= 0xFF:
        return code
    return CP1252_SPECIALS.get(ch)


def fix_run(run: str) -> str:
    if not any(marker in run for marker in MARKERS):
        return run
    data = bytearray()
    for ch in run:
        value = encodable_byte(ch)
        if value is None:
            return run
        data.append(value)
    try:
        fixed = bytes(data).decode("utf-8")
    except UnicodeDecodeError:
        return run
    return fixed


def fix_text(text: str) -> tuple[str, int]:
    out: list[str] = []
    run: list[str] = []
    changed = 0

    def flush() -> None:
        nonlocal changed
        if not run:
            return
        original = "".join(run)
        fixed = fix_run(original)
        if fixed != original:
            changed += 1
        out.append(fixed)
        run.clear()

    for ch in text:
        if encodable_byte(ch) is not None:
            run.append(ch)
        else:
            flush()
            out.append(ch)
    flush()
    return "".join(out), changed


def main() -> None:
    total = 0
    for path in PATHS:
        original = path.read_text(encoding="utf-8")
        fixed, changed = fix_text(original)
        if fixed != original:
            path.write_text(fixed, encoding="utf-8", newline="")
        total += changed
        print(f"{path}: fixed {changed} runs")
    print(f"total fixed runs: {total}")


if __name__ == "__main__":
    main()
