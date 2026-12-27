#!/usr/bin/env python3
"""小窓（話すボタンで開くチャット）を、実物の Claude Code で動かして確かめる。

使い方:  python3 tools/e2e/chat_e2e.py          （全部）
         python3 tools/e2e/chat_e2e.py wide     （広い画面だけ） / narrow（狭い画面だけ）
         KEEP=1 を付けると、作業フォルダと画面の写しを消さずに残す。

仕組み: 一時フォルダに空の HOME と設定フォルダを作り、tmux の中で claude を起動する。
        API は、このファイルの中の代わりのサーバー（決まった答えを少しずつ返す）に向ける。
        使っている人の設定・履歴・保存場所には触らない。要るもの: tmux、claude（~/.local/bin/claude）。
        tmux の中なので、マスコットは文字で出る（画像の位置はここでは確かめられない）。
"""
import http.server, json, os, re, shutil, socket, subprocess as sp, sys, tempfile, threading, time, unicodedata

PLUGIN = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CLAUDE = os.environ.get('CLAUDE_BIN', os.path.expanduser('~/.local/bin/claude'))
ROOT = tempfile.mkdtemp(prefix='mascot-e2e-')
REQUESTS = []   # 代わりのサーバーが受けた要求（小窓の質問か、本編か）
RESULTS = []


def answer_of(question, messages):
    if question is None:
        return '本編の返事です。'
    text = ''
    if '長文' in question:
        text += ''.join(f'第{i}段の長い説明です。ここに中身が入ります。\n\n' for i in range(1, 15))
    if 'コードを' in question:
        text += '次のコマンドで動きます。\n\n```bash\ngit status --short\necho done\n```\n\n'
    return text + f'「{question}」への答えです。'


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_HEAD(self): self.send_response(200); self.end_headers()
    def do_GET(self): self.send_response(404); self.end_headers()

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get('content-length', 0))).decode()
        if 'count_tokens' in self.path:
            self.send_response(404); self.end_headers(); return
        data = json.loads(body)
        messages = json.dumps(data.get('messages', []), ensure_ascii=False)
        found = re.findall('<今の質問>(.*?)</今の質問>', messages)
        question = found[-1] if found else None
        REQUESTS.append({'question': question, 'model': data.get('model'), 'has_main': '本編の話です' in messages, 'has_cat': '猫' in messages})
        time.sleep(.5)
        try:
            self.send_response(200); self.send_header('content-type', 'text/event-stream'); self.end_headers()
            def ev(kind, **k):
                self.wfile.write(f'event: {kind}\ndata: {json.dumps(dict(type=kind, **k))}\n\n'.encode())
            ev('message_start', message=dict(id='msg_1', type='message', role='assistant', model='claude-opus-5-6', content=[], stop_reason=None, stop_sequence=None, usage=dict(input_tokens=9, output_tokens=1)))
            ev('content_block_start', index=0, content_block=dict(type='text', text=''))
            text = answer_of(question, messages)
            for k in range(0, len(text), 6):
                ev('content_block_delta', index=0, delta=dict(type='text_delta', text=text[k:k + 6])); self.wfile.flush(); time.sleep(.05)
            ev('content_block_stop', index=0)
            ev('message_delta', delta=dict(stop_reason='end_turn', stop_sequence=None), usage=dict(output_tokens=2)); ev('message_stop')
        except OSError:
            pass


def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); return port


class Screen:
    """tmux の中の claude を1つ。"""
    def __init__(self, name, columns, port):
        self.name, self.sock = name, f'mascot-e2e-{os.getpid()}-{name}'
        home, cfg, work = (os.path.join(ROOT, name, d) for d in ('home', 'cfg', 'home/my-app'))
        for d in (home, cfg, work): os.makedirs(d, exist_ok=True)
        json.dump({'hasCompletedOnboarding': True, 'numStartups': 3, 'lastReleaseNotesSeen': '99.0.0', 'hasSeenAutoDefaultNotice': True, 'hasResetAutoModeOptInForDefaultOffer': True}, open(os.path.join(cfg, '.claude.json'), 'w'))
        settings = os.path.join(ROOT, name, 'settings.json')
        json.dump({'tui': 'fullscreen', 'statusLine': {'type': 'command', 'command': "printf 'status0'"}}, open(settings, 'w'))
        self.log = os.path.join(ROOT, name, 'debug.log')
        env = f"env -i HOME={home} CLAUDE_CONFIG_DIR={cfg} ANTHROPIC_BASE_URL=http://127.0.0.1:{port} ANTHROPIC_AUTH_TOKEN=dummy CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 PATH={os.environ['PATH']} LANG=ja_JP.UTF-8 TERM=xterm-256color COLORTERM=truecolor"
        self.tm('-f', '/dev/null', 'new-session', '-d', '-s', 'a', '-x', str(columns), '-y', '34', f"cd {work} && {env} {CLAUDE} --settings {settings} --plugin-dir {PLUGIN} --debug-file {self.log}")
        time.sleep(2.5)
        if 'Trust this folder' in self.text():   # 初めてのフォルダの確認。選ばれているのは「No, exit」なので、1つ下を選ぶ。
            self.key('Down'); self.key('Enter'); time.sleep(1.5)
        self.wait('status0', 25); time.sleep(2)

    def tm(self, *a): return sp.run(['tmux', '-L', self.sock, *a], capture_output=True, text=True).stdout
    def text(self): return self.tm('capture-pane', '-p', '-t', 'a')
    def has(self, t): return t in self.text()
    def key(self, k): self.tm('send-keys', '-t', 'a', k); time.sleep(.8)
    def type(self, t, enter=True):
        self.tm('send-keys', '-t', 'a', '-l', t); time.sleep(.3)
        if enter: self.tm('send-keys', '-t', 'a', 'Enter'); time.sleep(.3)
    def wait(self, t, seconds=15, gone=False):
        end = time.time() + seconds
        while time.time() < end:
            if (t in self.text()) != gone: time.sleep(.25); return True
            time.sleep(.15)
        return False
    def click(self, t, last=False):
        rows = [(y, l) for y, l in enumerate(self.text().split('\n')) if t in l]
        if not rows: return False
        y, line = rows[-1 if last else 0]
        x = sum(2 if unicodedata.east_asian_width(c) in 'WF' else 1 for c in line[:line.rindex(t)]) + 2
        for c in 'Mm': self.tm('send-keys', '-t', 'a', '-l', f'\x1b[<0;{x};{y + 1}{c}'); time.sleep(.08)
        time.sleep(.7); return True
    def wheel_up(self, x, y, times=8):
        for _ in range(times): self.tm('send-keys', '-t', 'a', '-l', f'\x1b[<64;{x};{y}M'); time.sleep(.05)
        time.sleep(.6)
    def refused(self):
        try: lines = open(self.log, errors='replace').read().split('\n')
        except OSError: return []
        return [l[:200] for l in lines if re.search(r'hook skipped|refuses|mascot-changer.*hook failed', l)]
    def close(self):
        if os.environ.get('KEEP'): open(os.path.join(ROOT, self.name, 'last-screen.txt'), 'w').write(self.text())
        self.tm('kill-server')


def check(name, ok, screen=None):
    RESULTS.append((name, bool(ok)))
    print(('ok  ' if ok else 'NG  ') + name, flush=True)
    if not ok and screen: print('\n'.join('    | ' + l for l in screen.text().split('\n')[-34:]))


def wide(port):
    s = Screen('wide', 170, port)
    try:
        check('広い画面: 起動して、マスコットの下に「話す」が出る', s.has('話す'), s)
        s.key('Right')
        check('→ で小窓が右に開く（あいさつと入力欄）', s.wait('閉じる') and s.has('✻') and s.has('履歴'), s)
        s.type('はじめの質問')
        check('本編で話す前でも答える（本編を読めていない旨を添える）', s.wait('はじめの質問」への答え') and s.wait('本編の会話は、まだ読めていません'), s)
        s.key('Left')
        check('← で閉じる（入力欄が空のとき）', s.wait('話す') and not s.has('閉じる'), s)
        s.type('本編の話です'); s.wait('本編の返事です'); time.sleep(1)
        s.click('話す', True); s.wait('閉じる'); time.sleep(1)
        s.type('猫のコードを見せて')
        ok = s.wait('見せて」への答え'); time.sleep(1.2)
        check('本編で話したあとは、本編の会話を付けて聞く', ok and REQUESTS and [r for r in REQUESTS if r['question'] == '猫のコードを見せて'][-1]['has_main'], s)
        check('コードは枠に入り、コピーのボタンが付く', s.has('git status --short') and s.has('[ コピー ]') and s.has('┏'), s)
        s.type('長文をください'); s.wait('第11段')
        s.wheel_up(150, 10)
        check('答えの途中で上に戻すと、Jump to bottom が出る', s.wait('Jump to bottom', 5), s)
        time.sleep(4)   # 答えが届ききるまで待つ
        check('答えが届ききっても、下に飛ばされない', s.has('Jump to bottom') and not s.has('ください」への答え'), s)
        s.click('Jump to bottom')
        check('Jump to bottom を押すと、いちばん下へ行って消える', s.wait('ください」への答え', 5) and not s.has('Jump to bottom'), s)
        s.type('abc', enter=False); s.key('Left')
        check('入力欄に文字があるときの ← では閉じない', s.has('閉じる'), s)
        for _ in range(4): s.key('BSpace')
        s.click('▾ ]')
        check('モデルの名前を押すと、モデル選択に変わる', s.wait('チャットに戻る', 5), s)
        s.click('チャットに戻る'); s.wait('履歴', 5)
        s.click('履歴')
        check('履歴の一覧が出る', s.wait('チャットに戻る', 5) and s.has('消す'), s)
        s.click('チャットに戻る'); s.wait('履歴', 5)
        s.click('新規')
        check('新規で、空の小窓になる', s.wait('✻', 5) and not s.has('見せて」への答え'), s)
        s.key('Left'); s.wait('話す')
        s.type('本編の二回目'); time.sleep(3)
        main = [r for r in REQUESTS if r['question'] is None and r['has_main']]
        check('小窓の話は、本編の要求に入らない', main and not any(r['has_cat'] for r in main), s)
        check('Claude Code に断られた描画・失敗したフックがない', not s.refused()); [print('    ' + l) for l in s.refused()[:5]]
    finally:
        s.close()


def narrow(port):
    s = Screen('narrow', 90, port)
    try:
        s.type('本編の話です'); s.wait('本編の返事です'); time.sleep(1)
        check('狭い画面: 「話す」で、入力欄の上に小窓が出る', s.click('話す', True) and s.wait('閉じる'), s)
        if s.has('右側に開く'): s.click('右側に開く'); time.sleep(1)
        s.click('お手伝い') or s.click('返信')
        s.type('狭い画面の質問')
        check('狭い画面: 質問に答える', s.wait('狭い画面の質問」への答え'), s)
        check('狭い画面: 断られた描画・失敗したフックがない', not s.refused()); [print('    ' + l) for l in s.refused()[:5]]
    finally:
        s.close()


if __name__ == '__main__':
    port = free_port()
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    which = sys.argv[1:] or ['wide', 'narrow']
    try:
        if 'wide' in which: wide(port)
        if 'narrow' in which: narrow(port)
    finally:
        server.shutdown()
        if os.environ.get('KEEP'): print('作業フォルダ:', ROOT)
        else: shutil.rmtree(ROOT, ignore_errors=True)
    bad = [n for n, ok in RESULTS if not ok]
    print(f'\n{len(RESULTS) - len(bad)} 件 ok、{len(bad)} 件 NG')
    sys.exit(1 if bad else 0)
