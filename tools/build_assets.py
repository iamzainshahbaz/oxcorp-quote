"""Rebuild js/assets.js (embedded fonts and logos). Run from the project folder: python3 tools/build_assets.py"""
import base64, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
files = {
    'Carlito-Regular.ttf': 'fonts/Carlito-Regular.ttf', 'Carlito-Bold.ttf': 'fonts/Carlito-Bold.ttf',
    'Carlito-Italic.ttf': 'fonts/Carlito-Italic.ttf', 'Carlito-BoldItalic.ttf': 'fonts/Carlito-BoldItalic.ttf',
    'logo-white.png': 'img/logo-white.png', 'logo-dark.png': 'img/logo-dark.png',
}
out = ['/* Embedded fonts and logos (base64). Needed when index.html is opened directly from the PC (file://),\n   because the browser blocks fetch() of local files. Generated from fonts/ and img/. */', 'window.EMBED = {']
for k, p in files.items():
    out.append(f"  '{k}': '{base64.b64encode((root / 'public' / p).read_bytes()).decode()}',")
out.append('};\n')
(root / 'public' / 'js' / 'assets.js').write_text('\n'.join(out))
print('js/assets.js updated')
