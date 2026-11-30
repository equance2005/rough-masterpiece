"""Create palette-constrained pixel references and the server's scoring targets.

Run from project root. Pillow is required only when rebuilding art assets.
The browser display and server score use the dimensions in shared/game.js.
"""
import json
import re
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
GAME = (ROOT / 'shared' / 'game.js').read_text(encoding='utf-8')
SIZE = tuple(int(re.search(rf'export const {dimension} = (\d+);', GAME)[1]) for dimension in ['WIDTH', 'HEIGHT'])
COLORS = [
    '#172a3a', '#233d60', '#315885', '#4577a0', '#669eb2', '#9db8bc', '#ced0b1', '#f2e1a0',
    '#f6f3e9', '#e6c969', '#d8a744', '#a97639', '#764d32', '#4a3d35', '#293e37', '#51654b',
    '#8d9c65', '#b3b787', '#e3b998', '#c7846b', '#a35954', '#743e4b', '#86718b', '#b7a6b1',
]
# Canvas background is reserved for unpainted cells; references never use it.
choices = [(h, tuple(bytes.fromhex(h[1:]))) for h in COLORS if h != '#f6f3e9']
targets = {}
for match in re.finditer(r"\{ id: '([^']+)'([^\n]+)", GAME):
    art_id, metadata = match.groups()
    original = ROOT / 'public' / 'art' / f'{art_id}-original.jpg'
    if not original.exists():
        raise FileNotFoundError(f'Missing original artwork: {original}')
    size = SIZE[::-1] if "orientation: 'portrait'" in metadata else SIZE
    image = ImageOps.fit(Image.open(original).convert('RGB'), size, method=Image.Resampling.LANCZOS)
    pixels = [min(choices, key=lambda item: sum((a-b)**2 for a, b in zip(rgb, item[1])))[0] for rgb in image.getdata()]
    out = Image.new('RGB', size)
    out.putdata([tuple(bytes.fromhex(h[1:])) for h in pixels])
    out.save(ROOT / 'public' / 'art' / f'{art_id}.png')
    targets[art_id] = pixels
(ROOT / 'public' / 'art' / 'targets.json').write_text(json.dumps(targets, separators=(',', ':')), encoding='utf-8')
print('Prepared references:', ', '.join(targets))
