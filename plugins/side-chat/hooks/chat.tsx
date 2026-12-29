import { atom, read, update } from 'claude-code'
import type { EngineInterface as Engine, On } from 'claude-code'

import type { SideChat, SideRow, SideTalk, SideView } from '../types'
import { toneOf } from './tone'
import type { Tone } from './tone'

// 右横のボタンで開け閉めするチャット欄。今の会話の内容を分かったまま、会話の本編には何も足さずに話せる。
// チャット欄には専用の入力欄があり、いつもの入力欄は本編のまま使える。
const talks = atom({ plugin: 'side-chat', key: 'talks' } as const, [], { shape: 'talks-1' })
const isChatOpen = atom({ plugin: 'side-chat', key: 'isChatOpen' } as const, false, { shape: 'open-1' })
const seat = atom({ plugin: 'side-chat', key: 'seat' } as const, 'above', { shape: 'seat-1' })
const back = atom({ plugin: 'side-chat', key: 'back' } as const, 0, { shape: 'back-1' })
const copied = atom({ plugin: 'side-chat', key: 'copied' } as const, '', { shape: 'copied-1' })
const model = atom({ plugin: 'side-chat', key: 'model' } as const, '', { shape: 'model-1' })
const isPicking = atom({ plugin: 'side-chat', key: 'isPicking' } as const, false, { shape: 'picking-1' })
// チャット欄で選べるモデル。空は本編と同じ。名前は --model に渡せる別名。
// /model の画面と同じ並び・同じ名前にする。版の数字と説明は、2026-12-27 に /model の画面（v2.1.358）から写したもの。
// 版が上がったら、/model の画面を見て、ここを書き換える（プラグインからは版の数字を読めない）。
const MODELS = [
  ['default', 'Default (recommended)', 'Use the default model'],
  ['opus', 'Opus', 'Opus 5.6 · For complex work and everyday tasks'],
  ['fable', 'Fable', 'Fable 5.2 · For your toughest challenges'],
  ['sonnet', 'Sonnet', 'Sonnet 5.6 · Most efficient for simpler tasks'],
  ['haiku', 'Haiku', 'Haiku 5.5 · Fastest for quick answers'],
] as const
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const
const effort = atom({ plugin: 'side-chat', key: 'effort' } as const, '', { shape: 'effort-1' })

// 本編のモデルの名前（claude-fable-5-2 など）から、/model の行を探す。
const rowOf = (name: string) => MODELS.find(row => row[0] !== 'default' && name.toLowerCase().includes(row[0]))
// 「Fable 5.2」のような、版つきの名前。
const titleOf = (row: (typeof MODELS)[number] | undefined, fallback: string) => row ? (row[2].includes(' · ') ? row[2].split(' · ')[0] : row[1]) : fallback

const draft = atom({ plugin: 'side-chat', key: 'draft' } as const, { id: '', text: '' }, { shape: 'draft-1' })
const PANE = 'side-chat'

// 答えを、文章の部分とコードの部分に分ける。コードの部分には、コピーのボタンを付ける。
const splitAnswer = (answer: string) => {
  const out: { text: string; code?: string; language?: string }[] = []
  let from = 0
  for (const hit of answer.matchAll(/```([^\n`]*)\n([\s\S]*?)```/g)) {
    const at = hit.index ?? 0
    const before = answer.slice(from, at).trim()
    if (before) {
      out.push({ text: before })
    }
    out.push({ text: hit[0], code: (hit[2] ?? '').replace(/\n$/, ''), language: (hit[1] ?? '').trim() })
    from = at + hit[0].length
  }
  const rest = answer.slice(from).trim()
  if (rest) {
    out.push({ text: rest })
  }
  return out
}

const copy = async ($: Engine, id: string, text: string, surface?: string) => {
  const got = await $.ui.copy({ text, ...(surface ? { surface } : {}) } as any)
  await update($, copied, () => (got.isCopied ? id : `no:${id}`))
}
// 色は、右横に出している武将のドット絵の色から決める（tone.ts）。
// 明るい画面か暗い画面かは、設定のテーマの値で決める。auto のときは分からないので、明るい画面として扱う。
let source: { art: readonly string[]; colors: Record<string, string> } = { art: [], colors: {} }
let cached: { at: number; isDark: boolean } | undefined
const toneNow = async ($: Engine): Promise<Tone> => {
  const now = await $.clock.now()
  if (!cached || now - cached.at > 5000) {
    const theme = String((await $.config.list().catch(() => [])).find(row => row.key === 'theme')?.value ?? '')
    cached = { at: now, isDark: theme.toLowerCase().includes('dark') }
  }
  return toneOf(source.art, source.colors, cached.isDark)
}
// 今の話の、履歴での id。空は、まだ履歴に残していない話。
const chatId = atom({ plugin: 'side-chat', key: 'chatId' } as const, '', { shape: 'id-1' })
const TALK: SideView = { kind: 'talk', isAll: false, rows: [], deleting: '', note: '' }
const view = atom({ plugin: 'side-chat', key: 'view' } as const, TALK, { shape: 'view-1' })

// 履歴は $.store に、話ごとに1つのキーで残す。Claude Code を終了しても消えず、ほかの画面とも共通。
const KEY = 'chat:'

// 本編のあとに付けて送る文。1回ごとに独立しているので、チャット欄のこれまでのやり取りも毎回入れる。
const promptOf = (past: readonly SideTalk[], question: string) => [
  'ここからは、本編とは別のチャット欄での雑談や質問です。本編の作業は進めず、チャット欄の質問だけに答えてください。',
  '本編の内容は背景として知っていて構いません。質問が本編と関係なければ、無理に結び付けないでください。',
  'チャット欄のこれまでのやり取りには、別の画面で、別の本編をもとに話したものが混ざっていることがあります。',
  'ツールは使えません。確かめられないことは、そう伝えてください。質問と同じ言語で、短く分かりやすく答えてください。',
  ...past.filter(talk => talk.answer && !talk.isFailed).flatMap(talk => [`<チャット欄の質問>${talk.question}</チャット欄の質問>`, `<チャット欄の答え>${talk.answer}</チャット欄の答え>`]),
  `<今の質問>${question}</今の質問>`,
].join('\n')

// いちばん新しいやり取りが見えるようにする。
// チャット欄の表示がいちばん下にあるか。上に戻して読んでいる間は false で、その間は答えが届いても下へ送らない。
let isAtEnd = true
const follow = ($: Engine) => { if (isAtEnd) void toEnd($) }

const toEnd = async ($: Engine) => {
  isAtEnd = true
  await update($, back, () => 0)
  if ((await read($, seat)) === 'side') {
    await $.ui.scroll({ to: 'end', in: PANE }).catch(() => {})
  }
}

// 今の話を履歴に残す。返事の来ていない質問は残さない。
const save = async ($: Engine) => {
  const done = (await read($, talks)).filter(talk => talk.answer !== undefined)
  if (done.length === 0) {
    return
  }
  const now = await $.clock.now()
  const id = (await read($, chatId)) || `${now}`
  await update($, chatId, () => id)
  const here = await $.session.id()
  const before = (await $.store.get(KEY + id)) as SideChat | undefined
  const chat: SideChat = { id, sessions: [...new Set([...(before?.sessions ?? []), here])], updatedAt: now, talks: done }
  try {
    await $.store.set(KEY + id, chat)
    await update($, view, now => ({ ...now, note: '' }))
  } catch {
    await update($, view, now => ({ ...now, note: '履歴に残せませんでした。いらない話を消してから、もう一度話してください。' }))
  }
}

// 返事のたびに save しているので、まだ一度も残していないときだけ残す。
const saveOnce = async ($: Engine) => {
  if (!(await read($, chatId))) {
    await save($)
  }
}

const showList = async ($: Engine, isAll: boolean) => {
  const here = await $.session.id()
  const rows: SideRow[] = []
  for (const key of await $.store.keys()) {
    const chat = key.startsWith(KEY) ? ((await $.store.get(key)) as SideChat | undefined) : undefined
    if (chat) {
      rows.push({ id: chat.id, title: chat.talks[0]?.question ?? '', updatedAt: chat.updatedAt, isHere: chat.sessions.includes(here) })
    }
  }
  rows.sort((a, b) => b.updatedAt - a.updatedAt)
  await update($, view, () => ({ ...TALK, kind: 'list' as const, isAll, rows }))
}

const startNew = async ($: Engine) => {
  await update($, talks, () => [])
  await update($, chatId, () => '')
  await update($, view, () => TALK)
}

const openChat = async ($: Engine, id: string) => {
  const chat = (await $.store.get(KEY + id)) as SideChat | undefined
  if (chat) {
    await update($, talks, () => chat.talks)
    await update($, chatId, () => id)
    await update($, view, () => TALK)
    void toEnd($)
  }
}

// 1回目の押しで確かめ、2回目で消す。
const remove = async ($: Engine, id: string) => {
  const now = await read($, view)
  if (now.deleting !== id) {
    await update($, view, one => ({ ...one, deleting: id }))
    return
  }
  await $.store.delete(KEY + id)
  if ((await read($, chatId)) === id) {
    await update($, talks, () => [])
    await update($, chatId, () => '')
  }
  await showList($, now.isAll)
}

// 答えを待っている質問を止めるためのもの。停止のボタンから使う。
let stopper: AbortController | undefined
const stop = () => stopper?.abort()

// 本編の会話を付けて聞き、届いた分から draft に入れて、少しずつ見せる。
// 本編の会話を付けて聞けないときの印。Claude Code を起動した直後や、会話を再開した直後は、
// 本編でまだ1回もやり取りしていないので、付ける元がない（model.stream: nothing to read）。
const NO_MAIN = '\n\n（本編の会話は、まだ読めていません。本編で一度やり取りすると、チャット欄でも本編の内容を分かったうえで答えます）'

const answerOf = async ($: Engine, past: readonly SideTalk[], talk: SideTalk): Promise<Pick<SideTalk, 'answer' | 'isFailed'>> => {
  // 選んだモデルが本編と同じなら、モデルを指定しない（本編のキャッシュを使える）。
  const chosen = await read($, model)
  const level = (await read($, effort)) as (typeof EFFORTS)[number] | ''
  const mainModel = await $.session.model()
  const isSame = !chosen || rowOf(mainModel)?.[0] === chosen
  const prompt = promptOf(past, talk.question)
  // withMain が false のときは、本編の会話を付けずに聞く。そのときはモデルの指定が要る。
  const once = async (withMain: boolean): Promise<Pick<SideTalk, 'answer' | 'isFailed'>> => {
    let text = ''
    stopper = new AbortController()
    const reply = withMain
      ? $.model.stream({ from: {}, prompt, maxTokens: 16000, ...(level ? { effort: level } : {}), ...(isSame ? {} : { model: chosen }) }, { signal: stopper.signal })
      : $.model.stream({ model: chosen || rowOf(mainModel)?.[0] || mainModel, prompt, maxTokens: 16000, ...(level ? { effort: level } : {}) }, { signal: stopper.signal })
    await update($, draft, () => ({ id: talk.id, text: '' }))
    for await (const piece of reply) {
      text += piece.text
      const shown = text
      await update($, draft, () => ({ id: talk.id, text: shown }))
      follow($)
    }
    const result: any = await reply.result
    const tail = withMain ? '' : NO_MAIN
    if (result.isAnswered) {
      return { answer: `${result.text}${tail}` }
    }
    if (result.reason === 'aborted') {
      return text ? { answer: `${text}\n\n（途中で止めました）${tail}` } : { answer: '止めました。', isFailed: true }
    }
    return { answer: `答えを受け取れませんでした（${result.reason}）。もう一度送ってください。`, isFailed: true }
  }
  try {
    try {
      return await once(true)
    } catch (error) {
      if (!String(error).includes('nothing to read')) {
        throw error
      }
      return await once(false)
    }
  } catch (error) {
    return { answer: `答えを受け取れませんでした。もう一度送ってください。（${String(error)}）`, isFailed: true }
  } finally {
    stopper = undefined
    await update($, draft, () => ({ id: '', text: '' }))
  }
}

// チャット欄の入力欄から送られた質問を、本編に足さずに聞く。返事を待つ間に送られた分は、順番に答える。
// 入力欄に打ってある文と、入力欄の番号。送信のボタンで送ったら番号を変えて、空の入力欄に描き直す。
let typed = ''
let generation = 0

let isAsking = false
// 答えのない質問を、古い順に答える。
const drain = async ($: Engine) => {
  if (isAsking) {
    return
  }
  isAsking = true
  try {
    for (;;) {
      const all = await read($, talks)
      const index = all.findIndex(talk => talk.answer === undefined)
      const talk = all[index]
      if (!talk) {
        break
      }
      const got = await answerOf($, all.slice(0, index), talk)
      await update($, talks, now => now.map(one => (one.id === talk.id ? { id: one.id, question: one.question, ...got } : one)))
      await save($)
      follow($)
      // 答えにボタンが増えても、続けて打てるように入力欄へ戻す（本編で打っている間は何もしない）。
      if ((await read($, seat)) === 'side') {
        // 描き直しが落ち着いてから戻す。すぐに戻すと、そのあとの描き直しでまた外れる。
        await $.clock.sleep(250).catch(() => {})
        await $.ui.focus({ requestId: PANE, key: `ask-${generation}` }).catch(() => {})
      }
    }
  } finally {
    isAsking = false
  }
}

const ask = async ($: Engine, value: string) => {
  const question = value.trim()
  if (!question) {
    return
  }
  const id = `${await $.clock.now()}`
  await update($, copied, () => '')
  await update($, talks, all => [...all, { id, question }])
  void toEnd($)
  await drain($)
}

// 時間帯のあいさつ。
const greeting = (ms: number) => {
  const hour = new Date(ms).getHours()
  return hour < 5 ? 'こんばんは' : hour < 11 ? 'おはようございます' : hour < 18 ? 'こんにちは' : 'こんばんは'
}

const two = (n: number) => `${n}`.padStart(2, '0')
const dateOf = (ms: number) => {
  const d = new Date(ms)
  return `${d.getMonth() + 1}/${d.getDate()} ${two(d.getHours())}:${two(d.getMinutes())}`
}
// 全角を2文字分と数えて、1行に収まるように切る。
const cut = (text: string, columns: number) => {
  let used = 0
  let out = ''
  for (const letter of text.replace(/\s+/g, ' ')) {
    used += /[\u0020-\u007e]/.test(letter) ? 1 : 2
    if (used > columns - 2) {
      return `${out}…`
    }
    out += letter
  }
  return out
}

// 画面で何文字分の幅になるか（全角は2文字分）。
const sizeOf = (text: string) => Math.max(...text.split('\n').map(line => [...line].reduce((sum, letter) => sum + (/[\u0020-\u007e]/.test(letter) ? 1 : 2), 0)))

// 長い文を、幅に合わせて行に分ける（全角は2文字分）。入力欄の上に出すときに使う。
const wrap = (text: string, columns: number) => text.replace(/\*\*|`/g, '').split('\n').flatMap(line => {
  const out: string[] = []
  let now = ''
  let used = 0
  for (const letter of line) {
    const size = /[\u0020-\u007e]/.test(letter) ? 1 : 2
    if (used + size > columns) {
      out.push(now)
      now = ''
      used = 0
    }
    now += letter
    used += size
  }
  return [...out, now]
})

// チャット欄を開く場所は、本人が決める。右（会話の右）か、下（会話のすぐ下、入力欄の上）。
// 決めた場所は保存して、次に開くときもそこに開く。画面の幅を変えても、こちらからは場所を変えない。
const PLACE = 'place'
const placeOf = async ($: Engine) => ((await $.store.get(PLACE).catch(() => undefined)) === 'below' ? 'above' as const : 'side' as const)

// 右に開くときは、下地を transparent にして、Claude Code が塗る灰色をなくす（本編と同じ背景の色になる）。
const open = async ($: Engine, isAsked = true) => {
  const where = await placeOf($)
  if (where === 'side') {
    const got = await $.ui.open({ id: PANE, title: 'チャット', ...(isAsked ? { focus: true as const } : {}), columns: 54, backgroundColor: 'transparent' })
    if (!got.isPlaced) {
      await $.ui.close({ id: PANE })
      return
    }
  }
  await update($, seat, () => where)
  await update($, isChatOpen, () => true)
  await toEnd($)
}

// 開く場所を、右と下で入れ替える。開いたまま、その場で移す。
const swap = async ($: Engine) => {
  const next = (await read($, seat)) === 'side' ? 'below' : 'right'
  await $.store.set(PLACE, next)
  if (next === 'below') {
    await $.ui.close({ id: PANE }).catch(() => {})
  }
  await open($)
}

const close = async ($: Engine) => {
  await update($, isChatOpen, () => false)
  if ((await read($, seat)) === 'side') {
    await $.ui.close({ id: PANE })
  }
}

// 見出し、履歴の一覧、入力欄、ボタン。右に出すときも、入力欄の上に出すときも同じものを使う。
const partsOf = async ($: Engine, e: any, width: number) => {
  const { Box, Text, Button, Input } = $.ui.resolve(e) as any
  const tone = await toneNow($)
  const list = await read($, talks)
  const now = await read($, view)
  const isWaiting = list.some(talk => talk.answer === undefined)
  // ボタンは [ ] で囲み、武将の色で描く。
  const button = (key: string, label: string, run: () => Promise<void>) => <Button key={key} plain onPress={() => void run()}><Text color={tone.accent}>{`[ ${label} ]`}</Text></Button>
  const picking = await read($, isPicking)
  const main = rowOf(await $.session.model())
  const chosen = (await read($, model)) || main?.[0] || ''
  const level = await read($, effort)
  const isList = now.kind === 'list' && !picking
  const others = now.rows.filter(row => !row.isHere).length
  const modelName = `${titleOf(MODELS.find(row => row[0] === chosen), chosen || 'model')}${level ? ` · ${level}` : ''}`
  const plain = button
  const back = async () => { await update($, isPicking, () => false); await update($, view, () => TALK); await toEnd($) }
  // いちばん上の行は、履歴とモデル選択の画面でだけ出す。チャットの画面では、新規と履歴を入力欄の下に置く。
  const header = isList || picking ? (
    <Box width={width} flexDirection="row" gap={2} flexShrink={0}>
      {plain('back', '← チャットに戻る', back)}
      <Text bold wrap="truncate-end">{picking ? 'Select model' : '履歴'}</Text>
    </Box>
  ) : null
  const isFocused = e.props.isFocused === true
  // 入力欄。枠の中の右下に、モデルの名前（押すと選べる）と、送信のボタンを置く。待っている間は停止のボタンになる。
  const send = async () => {
    const value = typed
    typed = ''
    generation += 1
    await ask($, value)
  }
  // 枠の中のいちばん下の行。左に新規と履歴と開く場所の切り替え、右にモデルと送信。
  // 幅が足りないときは、まず名前を短くし（「＋ 新規」を「＋」に、モデルの名前から effort を外す）、それでも足りなければ2行に分ける。
  // ボタン1つの幅は、名前の幅に [ ] と空白の4文字を足したもの。ボタンの間は1文字あける。
  const room = width - 4
  const sizeOfButtons = (labels: string[]) => labels.reduce((sum, label) => sum + sizeOf(label) + 4, 0) + labels.length - 1
  const sendLabel = isWaiting ? '■ 停止' : '↑'
  const shortModel = titleOf(MODELS.find(row => row[0] === chosen), chosen || 'model')
  const placeLabel = (await read($, seat)) === 'side' ? '下に開く' : '右に開く'
  const isFull = sizeOfButtons(['＋ 新規', '履歴', placeLabel]) + 2 + sizeOfButtons([`${modelName} ▾`, sendLabel]) <= room
  const isOneRow = isFull || sizeOfButtons(['＋', '履歴', placeLabel]) + 2 + sizeOfButtons([`${shortModel} ▾`, sendLabel]) <= room
  const modelLabel = isFull || sizeOfButtons([`${modelName} ▾`, sendLabel]) <= room && !isOneRow ? `${modelName} ▾` : `${shortModel} ▾`
  const newLabel = isFull || !isOneRow ? '＋ 新規' : '＋'
  // いちばん狭い幅では、モデルと送信も1行に入らない。そのときは、モデルと送信を別の行にする。
  const isStacked = !isOneRow && sizeOfButtons([`${shortModel} ▾`, sendLabel]) > room
  const chatButtons = (
    <Box flexDirection="row" gap={1} flexShrink={0}>
      {plain('new', newLabel, async () => { await saveOnce($); await startNew($) })}
      {plain('list', '履歴', async () => { await saveOnce($); await showList($, true) })}
      {plain('place', placeLabel, () => swap($))}
    </Box>
  )
  const modelButton = plain('model', modelLabel, async () => { await update($, isPicking, () => true) })
  const sendButton = isWaiting
    ? <Button key="stop" plain onPress={() => stop()}><Text>[ ■ 停止 ]</Text></Button>
    : <Button key="send" plain onPress={() => void send()}><Text bold color={tone.accent}>[ ↑ ]</Text></Button>
  // 別の行にするときは、どちらの行も右端にそろえる。
  const sendButtons = isStacked ? (
    <Box flexDirection="column" width={room} flexShrink={0}>
      <Box flexDirection="row" justifyContent="flex-end">{modelButton}</Box>
      <Box flexDirection="row" justifyContent="flex-end">{sendButton}</Box>
    </Box>
  ) : (
    <Box flexDirection="row" gap={1} flexShrink={0}>
      {modelButton}
      {sendButton}
    </Box>
  )
  const field = (
    <Box width={width} flexDirection="column" flexShrink={0}>
      {/* 上に戻して読んでいる間だけ、入力欄のすぐ上の中央に出す（本編の Jump to bottom と同じ位置）。 */}
      {isAtEnd ? null : (
        <Box width={width} flexDirection="row" justifyContent="center">
          <Button key="jump" plain onPress={() => void toEnd($)}><Text bold color={tone.accent}>{'[ ↓ Jump to bottom ]'}</Text></Button>
        </Box>
      )}
      <Box width={width} flexDirection="column" borderStyle="bold" borderColor={tone.accent} paddingX={1}>
        <Input key={`ask-${generation}`} rows={2} placeholder={list.length === 0 ? '今日はどのようなお手伝いをしましょうか？' : 'Claude に返信…'} submitLabel="送信" value="" autoFocus onInput={(value: string) => { typed = value }} onSubmit={(value: string) => { typed = ''; void ask($, value) }} />
        {isOneRow ? (
          <Box flexDirection="row" justifyContent="space-between">
            {chatButtons}
            {sendButtons}
          </Box>
        ) : (
          <Box flexDirection="column">
            {chatButtons}
            <Box flexDirection="row" justifyContent="flex-end">{sendButtons}</Box>
          </Box>
        )}
      </Box>
    </Box>
  )
  const rows = now.rows.filter(row => now.isAll || row.isHere)
  const history = (limit: number) => (
    <Box flexDirection="column">
      {rows.length === 0 ? <Text dimColor>まだ履歴はありません。</Text> : null}
      {rows.slice(0, limit).map(row => (
        <Box key={row.id} flexDirection="row" gap={1}>
          <Text dimColor>{dateOf(row.updatedAt).padStart(11)}</Text>
          <Box flexGrow={1}><Button key={`open:${row.id}`} plain label={cut(row.title, width - 32)} onPress={() => void openChat($, row.id)} /></Box>
          {button(`remove:${row.id}`, now.deleting === row.id ? '本当に消す' : '消す', () => remove($, row.id))}
        </Box>
      ))}
      {rows.length > limit ? <Text dimColor>{`ほかに${rows.length - limit}件あります。`}</Text> : null}
    </Box>
  )
  const pick = (name: string) => async () => { await update($, model, () => name); await update($, isPicking, () => false); await toEnd($) }
  const models = (
    <Box flexDirection="column">
      <Text dimColor>チャット欄で使うモデルを選びます。本編のモデルは変わりません。</Text>
      {MODELS.map(([name, label, about], index) => (
        <Box key={`model:${name}`} flexDirection="row" gap={1}>
          <Text color={tone.accent}>{chosen === name ? '❯' : ' '}</Text>
          <Box width={27} flexShrink={0}><Button key={`pick:${name}`} plain label={`${index + 1}. ${label}${chosen === name ? ' ✔' : ''}`} onPress={() => void pick(name)()} /></Box>
          <Text dimColor wrap="truncate-end">{about}</Text>
        </Box>
      ))}
      <Box flexDirection="row" gap={1} marginTop={1}>
        <Text>◐ effort</Text>
        {(['', ...EFFORTS] as const).map(one => (
          <Button key={`effort:${one}`} plain label={`${level === one ? '●' : '○'} ${one || '本編と同じ'}`} onPress={() => void update($, effort, () => one)} />
        ))}
      </Box>
    </Box>
  )
  return { list, now, isList, picking, models, header, field, history, button, tone }
}
const EMPTY = '今の会話を分かったまま、別の話ができます。ここでの話は、本編には渡らず、チャット欄の履歴に残ります。'

export const registerChat = (on: On, from: { art: readonly string[]; colors: Record<string, string> }) => {
  source = from
  // 返事を待つ間にプラグインが読み直されると、その返事は届かない。待ったままにしない。
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    if ((await read($, talks)).some(talk => talk.answer === undefined)) {
      await update($, talks, all => all.map(talk => (talk.answer === undefined ? { ...talk, answer: '返事を受け取る前に中断しました。もう一度送ってください。', isFailed: true } : talk)))
    }
    return result
  })

  on('ui.message', async ($, e, next) => {
    if (e.element !== 'chat') {
      return next(e)
    }
    await ((await read($, isChatOpen)) ? close($) : open($))
    return {}
  })

  // 枠の ✕ などで閉じられたときも、ドット絵の下のボタンを「話す」に戻す。
  // 使っている人が枠の ✕ で閉じると、Claude Code は次から 144 桁以上の画面でないと右に出さなくなる。
  // それを避けるために、✕ は一度断って、プラグインの側から閉じる（110 桁から右に出せるまま）。
  on('ui.close', async ($, e, next) => {
    if (e.id === PANE && e.origin.kind === 'person' && (await read($, seat)) === 'side') {
      $.clock.after(30, () => { void close($) })
      return { deny: 'チャット欄を閉じます' }
    }
    return next(e)
  })

  // 使っている人がチャット欄を動かしたら、いちばん下にいるかを覚える。
  on('ui.scroll', { requestId: PANE }, async ($, e, next) => {
    const was = isAtEnd
    isAtEnd = e.offset >= e.contentRows - e.bodyRows
    const result = await next(e)
    if (result.deny) {
      isAtEnd = was
    }
    return result
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Markdown } = $.ui.resolve(e)
    // チャット欄の中に面は塗らない（上の行・下の行・左端は本体が描くので、上から面を塗ると縁に下地が残る）。
    // 「右に開く」のまま画面が狭い（110文字未満）と、Claude Code が入力欄の上へ移す。そこにはチャットを描かず、
    // 右に開けないことと、下に開くボタンだけを出す。こちらから勝手に下へは移さない。
    if ((e.props as any).placement === 'inline') {
      return (
        <Box flexDirection="row" gap={1}>
          <Text dimColor>右に開く幅がありません。画面を広げると、右に開きます。</Text>
          <Button key="below" plain onPress={() => void swap($)}><Text color="suggestion">[ 下に開く ]</Text></Button>
        </Box>
      )
    }
    const width = e.props.bodyColumns - 1
    const rows = (e.props as any).scroll?.bodyRows ?? Math.max(6, (e.viewport?.rows ?? 30) - 7)
    const { list, now, isList, picking, models, header, field, history, tone } = await partsOf($, e, width)
    const done = await read($, copied)
    const writing = await read($, draft)
    const isEmpty = !isList && !picking && list.length === 0
    const copyButton = (id: string, text: string) => (
      <Button key={`copy:${id}`} plain onPress={(press: any) => void copy($, id, text, press?.surface)}>
        <Text color={tone.accent}>{`[ ${done === id ? 'コピーしました' : done === `no:${id}` ? 'コピーできません' : 'コピー'} ]`}</Text>
      </Button>
    )
    const frame = (body: any) => <Box flexDirection="column" width={width} height="100%" minHeight={rows}>{body}</Box>
    // 何も話していないときは、あいさつと案内のすぐ下に入力欄を置く。
    if (isEmpty) {
      return frame(
        <Box flexDirection="column" width={width}>
          <Box flexDirection="column" alignItems="center" marginTop={Math.max(1, Math.floor((rows - 10) / 3))} marginBottom={1}>
            <Text bold color={tone.star}>{`✻ ${greeting(await $.clock.now())}`}</Text>
            <Text dimColor>今の会話を分かったまま、別の話ができます。</Text>
            <Text dimColor>ここでの話は、本編には渡りません。</Text>
          </Box>
          {field}
        </Box>,
      )
    }
    return frame(
      <Box flexDirection="column" width={width} flexGrow={1}>
        {header}
        <Box flexDirection="column" overflowY="scroll" flexGrow={1}>
          {picking ? models : null}
          {isList ? history(200) : null}
          {isList || picking ? null : list.map((talk, at) => (
            <Box key={talk.id} flexDirection="column" marginTop={at === 0 ? 0 : 1}>
              <Box flexDirection="row" backgroundColor={tone.soft} width={width}>
                <Text backgroundColor={tone.soft} dimColor>{'❯ '}</Text>
                <Box width={width - 2}><Text backgroundColor={tone.soft}>{talk.question}</Text></Box>
              </Box>
              <Box flexDirection="row">
                <Text color={tone.accent}>{'● '}</Text>
                <Box flexDirection="column" width={width - 2}>
                  {(talk.answer ?? (writing.id === talk.id ? writing.text : '')) === '' ? <Text color={tone.star}>✻ 考えています…</Text> : splitAnswer(talk.answer ?? writing.text).map((part, index) => part.code === undefined
                    ? <Markdown key={`text:${talk.id}:${index}`} text={part.text} dimColor={talk.isFailed} />
                    : (
                      <Box key={`code:${talk.id}:${index}`} flexDirection="column" borderStyle="bold" borderColor={tone.line} paddingX={1} width={width - 2}>
                        <Box flexDirection="row" justifyContent="space-between">
                          <Text dimColor>{part.language || 'コード'}</Text>
                          {copyButton(`${talk.id}:${index}`, part.code)}
                        </Box>
                        <Markdown key={`body:${talk.id}:${index}`} text={part.text} />
                      </Box>
                    ))}
                  {talk.answer === undefined && writing.id === talk.id && writing.text ? <Text color={tone.star}>✻</Text> : null}
                </Box>
              </Box>
            </Box>
          ))}
        </Box>
        {now.note ? <Text color="warning">{now.note}</Text> : null}
        {isList || picking ? null : field}
      </Box>,
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (!(await read($, isChatOpen)) || (await read($, seat)) !== 'above' || e.props.hasSurvey) {
      return next(e)
    }
    const { Box, Text, Button } = $.ui.resolve(e)
    const width = e.props.bodyColumns
    const { list, now, isList, picking, models, header, field, history, button, tone } = await partsOf($, e, width)
    const writing = await read($, draft)
    // 見出しと入力欄が流れないように、やり取りは残りの行に収まる分だけ出す。
    const room = Math.max(3, e.props.maxRows - (isList ? 2 : 6) - (now.note ? 1 : 0))
    // 右に開いたときと同じ見せ方：発言は ❯ と帯、答えは左に ●。
    const lines = list.flatMap(talk => {
      const answer = talk.answer ?? (writing.id === talk.id && writing.text ? writing.text : '✻ 考えています…')
      return [
        ...wrap(talk.question, width - 3).map((text, at) => ({ text: `${at === 0 ? '❯ ' : '  '}${text}`, kind: 'question' })),
        ...wrap(answer, width - 3).map((text, at) => ({ text, kind: talk.answer === undefined || talk.isFailed ? 'dim' : 'answer', mark: at === 0 })),
        { text: '', kind: 'blank' },
      ]
    }).slice(0, -1)
    const most = Math.max(0, lines.length - room)
    const up = Math.min(await read($, back), most)
    const shown = lines.slice(Math.max(0, lines.length - room - up), lines.length - up)
    const move = (by: number) => async () => { await update($, back, () => Math.min(most, Math.max(0, up + by))) }
    return (
      <Box flexDirection="column" width={width}>
        {header}
        {picking ? models : null}
        {isList ? history(room) : null}
        {!isList && !picking && list.length === 0 ? <Text dimColor>{EMPTY}</Text> : null}
        {isList || picking ? null : shown.map(line => line.kind === 'question'
          ? <Box width={width} backgroundColor={tone.soft}><Text backgroundColor={tone.soft}>{line.text}</Text></Box>
          : line.kind === 'blank' ? <Text> </Text>
          : <Box flexDirection="row"><Text color={tone.accent}>{(line as any).mark ? '● ' : '  '}</Text><Text dimColor={line.kind === 'dim'}>{line.text || ' '}</Text></Box>)}
        {now.note ? <Text color="warning">{now.note}</Text> : null}
        {isList || picking ? null : field}
        <Box flexDirection="row" gap={1}>
          {!isList && up < most ? button('up', '↑ 前を見る', move(room - 1)) : null}
          {!isList && up > 0 ? button('down', '↓ 次を見る', move(1 - room)) : null}
        </Box>
      </Box>
    )
  })
}
