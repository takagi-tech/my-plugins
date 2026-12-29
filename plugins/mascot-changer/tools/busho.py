#!/usr/bin/env python3
"""武将のドット絵の道具。
  list          武将の一覧
  preview       見本の画像 preview.png を作り直す（Pillow が必要）
  check         ドット絵の形・色・控えとの一致と、名簿・設定の選択肢・フックの対応がそろっているかを確かめる
  check --draw  上に加えて、全員が実際に描けるかを Claude Code で確かめる
  lock          新しいドット絵を控えに足す（控えにあるドット絵が変わっていたら止まる）
"""
import hashlib, json, os, re, shutil, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
at = lambda *p: os.path.join(ROOT, *p)
read = lambda p: open(p, encoding='utf-8').read()
REG, LOCK = at('hooks', 'register.tsx'), at('tools', 'lock.json')

def load():
    arts = {n: re.findall(r"'([^']+)'", b) for n, b in re.findall(r"export const (\w+) = \[\n(.*?)\n\]", read(at('hooks', 'arts.ts')), re.S)}
    cols = dict(re.findall(r"^  ([A-Z]): '(#[0-9a-f]{6})'", read(REG), re.M))
    return arts, cols, json.loads(read(at('tools', 'busho.json')))

def digest(art, cols):
    # 色も含めた見た目そのものの控え
    return hashlib.sha256('\n'.join(','.join(cols.get(c, '') for c in r) for r in art).encode()).hexdigest()[:16]

def choices():
    # plugin.json の選択肢と、register.tsx の「名前: arts.ドット絵」の対応
    opts = json.loads(read(at('.claude-plugin', 'plugin.json')))['userConfig']['busho']['options']
    table = re.search(r'const BUSHO[^{]*\{\n(.*?)\n\}', read(REG), re.S).group(1)
    return opts, re.findall(r'(\S+): arts\.(\w+),', table)

def problems(arts, cols, book, need_lock=True):
    out, names = [], [x['名前'] for g in book.values() for x in g]
    for n in sorted(set(arts) ^ set(names)): out.append(f'{n}: arts.ts と busho.json の片方にしかない')
    if len(names) != len(set(names)): out.append('busho.json に同じ名前が2回ある')
    for n, a in arts.items():
        if len({len(r) for r in a}) != 1: out.append(f'{n}: 行の長さがそろっていない')
        if len(a) % 2: out.append(f'{n}: 段の数が奇数')
        bad = {c for r in a for c in r if c != '.' and c not in cols}
        if bad: out.append(f'{n}: 色が決まっていない文字 {sorted(bad)}')
    opts, table = choices(); roster = [(x['表示名'], x['名前']) for x in book['武将']]
    if opts != [a for a, _ in roster]: out.append('plugin.json の選択肢が、busho.json の名簿と違う')
    if table != roster: out.append('register.tsx の BUSHO が、busho.json の名簿と違う')
    lock = json.loads(read(LOCK)) if os.path.exists(LOCK) else {}
    for n, h in lock.items():
        if n not in arts: out.append(f'{n}: 控えにあるドット絵が消えている')
        elif digest(arts[n], cols) != h: out.append(f'{n}: 控えと見た目が違う')
    if need_lock: out += [f'{n}: 控えにない（lock で足す）' for n in arts if n not in lock]
    return out

def claude():
    # 端末アプリが別の claude を挟むことがあるので、本体を先に探す
    own = os.path.expanduser('~/.local/bin/claude')
    return own if os.path.exists(own) else shutil.which('claude')

def draw():
    r = subprocess.run([claude(), 'plugin', 'test', ROOT], capture_output=True, text=True)
    return [] if r.returncode == 0 else ['描けない武将がいる\n' + (r.stdout + r.stderr)[-1500:]]

def preview(arts, cols, book, out):
    from PIL import Image, ImageDraw, ImageFont
    def font(s):
        # 公開する画像なので、文字は SIL Open Font License のフォントで描く（BIZ UDゴシック、なければ Noto Sans JP）
        import glob
        found = [(p, 1) for p in sorted(glob.glob('/System/Library/AssetsV2/com_apple_MobileAsset_Font*/*/AssetData/BIZ_UDGothic.ttc'))]
        for pat in ('~/Library/Fonts/NotoSansJP*', '/Library/Fonts/NotoSansJP*', '/usr/share/fonts/**/NotoSansCJK*'):
            found += [(p, 0) for p in sorted(glob.glob(os.path.expanduser(pat), recursive=True))]
        return ImageFont.truetype(found[0][0], s, index=found[0][1]) if found else ImageFont.load_default(s)
    k, C, L = 10, 4, 50; W = 46 * k
    rows = lambda g: [g[i:i + C] for i in range(0, len(g), C)]
    high = lambda r: (max(len(arts[x['名前']]) for x in r) + 3) * k + L
    im = Image.new('RGB', (W * C + 20, sum(high(r) for g in book.values() for r in rows(g)) + 90 * len(book)), '#fffef0')
    d, y = ImageDraw.Draw(im), 0
    for title, g in book.items():
        d.text((20, y + 22), f'{title} {len(g)}人', font=font(36), fill='#8f1820'); d.line((20, y + 76, im.width - 20, y + 76), fill='#8f1820', width=3); y += 90
        for r in rows(g):
            h = high(r)
            for i, x in enumerate(r):
                a = arts[x['名前']]; ox, oy = 20 + i * W, y + h - L - len(a) * k
                for yy, l in enumerate(a):
                    for xx, c in enumerate(l):
                        if c != '.': im.paste(cols[c], (ox + xx * k, oy + yy * k, ox + xx * k + k, oy + yy * k + k))
                d.text((ox, y + h - L + 10), x['表示名'], font=font(24), fill='#1a1a1a')
            y += h
    im.save(out)

def main():
    a = sys.argv[1:] or ['']; arts, cols, book = load()
    if a[0] == 'list':
        for g, xs in book.items():
            print(f'\n{g}（{len(xs)}）')
            for x in xs: print(f"  {x['表示名']}  {x['旗']}（{x['種類']}）")
    elif a[0] == 'preview': preview(arts, cols, book, at('preview.png')); print(at('preview.png'))
    elif a[0] == 'lock':
        p = problems(arts, cols, book, need_lock=False)
        if p: sys.exit('\n'.join(p))
        json.dump({n: digest(v, cols) for n, v in arts.items()}, open(LOCK, 'w'), indent=1); print('控え:', len(arts), '枚')
    elif a[0] == 'check':
        p = problems(arts, cols, book)
        if '--draw' in a and not p: p = draw()
        if p: sys.exit('\n'.join(p))
        print(f"問題なし（{len(arts)}人{'、全員描けた' if '--draw' in a else ''}）")
    else: sys.exit(__doc__)
if __name__ == '__main__': main()
