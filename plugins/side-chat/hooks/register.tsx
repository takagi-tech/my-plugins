import { atom, read } from 'claude-code'
import type { Register } from 'claude-code'

import * as arts from './arts'
import { registerChat } from './chat'

// 設定で選ぶ名前と、arts.ts のドット絵の対応
export const BUSHO: Record<string, readonly string[]> = {
  真田幸村: arts.YUKIMURA,
  豊臣秀吉: arts.HIDEYOSHI,
  織田信長: arts.NOBUNAGA,
  徳川家康: arts.IEYASU,
  上杉謙信: arts.KENSHIN,
  武田信玄: arts.SHINGEN,
  北条氏康: arts.UJIYASU,
  黒田官兵衛: arts.KANBEI,
  明智光秀: arts.MITSUHIDE,
  直江兼続: arts.KANETSUGU,
  伊達政宗: arts.MASAMUNE,
  真田昌幸: arts.MASAYUKI,
  前田利家: arts.TOSHIIE,
  本多忠勝: arts.TADAKATSU,
  井伊直政: arts.NAOMASA,
  石田三成: arts.MITSUNARI,
  加藤清正: arts.KIYOMASA,
  黒田長政: arts.NAGAMASA,
  島津義弘: arts.YOSHIHIRO,
  毛利元就: arts.MOTONARI,
  立花宗茂: arts.MUNESHIGE,
  大谷吉継: arts.YOSHITSUGU,
  今川義元: arts.YOSHIMOTO,
}
export const DEFAULT_BUSHO = '真田幸村'

// 画面の幅がこれより狭いときは、旗を除いて武将だけを描く
const BUSHO_WIDTH = 15
const NARROW_COLUMNS = 60
// 入力欄の右横のマスコットの大きさ。1 で、文字で描いたときと同じ大きさ。画像を出せるターミナルだけで効く。
const SIDE_SCALE = 0.72
// 画面の幅がこれより狭いときは、入力欄を広く使うために右横のマスコットを出さない。
const SIDE_COLUMNS = 70
// 右横のマスコットの行数の上限。下にボタンの1行を足しても、入力欄の下の2行に収まるようにする。
const SIDE_ROWS = 5
// チャット欄を右に開いている間の、行数の上限。チャット欄は入力欄の上の線のすぐ上まで届き、そこに出た行は切られる。
// 線から下は5行（線・入力欄・線・下の2行）なので、4行にして1行下げ、ボタンの1行と合わせて収める。
const SIDE_ROWS_DOCKED = 4

export const COLORS: Record<string, `#${string}`> = {
  G: '#d9a21b', // 角と飾り
  R: '#b3202a', // 兜と鎧
  D: '#7d141c', // 兜の影
  S: '#f0c9a0', // 顔
  K: '#1a1a1a', // 目
  F: '#8f1820', // 旗
  C: '#ffd257', // 六文銭
  P: '#4a3426', // 旗の竿
  Y: '#e0a92a', // 金の飾り、瓢箪
  W: '#fff0b0', // 瓢箪の光
  N: '#5a3a1c', // 秀吉の兜
  O: '#c8641e', // 秀吉の鎧
  M: '#5b3a26', // ひげ
  B: '#2b2d38', // 信長と家康の兜と鎧
  Q: '#f0c02e', // 永楽通宝の旗
  E: '#1f4a38', // 緑の兜と鎧
  A: '#6cc0dc', // 光秀の水色
  H: '#dbe6ee', // 白い頭巾、白い毛、白い旗
  J: '#9fb0bf', // 白い部分の影
  I: '#22344f', // 紺の兜と旗
  L: '#ffffff', // 桔梗、梅鉢
  T: '#b5452c', // 官兵衛の兜
  U: '#7a2340', // 梅鉢の旗
  V: '#3f7fb0', // 青い鎧
  X: '#b4bcc6', // 白いひげ
  Z: '#d7342b', // 日の丸
}

for (const [name, art] of Object.entries(arts)) {
  const isEven = art.length % 2 === 0 && art.every(row => row.length === art[0]?.length)
  if (!isEven || [...art.join('')].some(dot => dot !== '.' && !COLORS[dot])) {
    throw new Error(`arts.ts の ${name} の形か色が正しくない`)
  }
}

// 旗と竿を外して、武将だけにする。体は左の 15 列、下の 14 段までに収まっている。
function withoutFlag(art: readonly string[]) {
  const body = art.slice(-14).map(line => {
    const left = line.slice(0, 15)
    // 竿を持つ腕（手 S と竿 P が並ぶ段）は、左側に合わせて短くする。
    return line.slice(12).includes('SP') ? left.slice(0, 12) + [...left.slice(0, 3)].reverse().join('') : left
  })
  const top = body.findIndex(line => /[^.]/.test(line))
  return body.slice(top - top % 2)
}

// ドット絵を、文字の行に変える。1文字に縦2ドットを入れる。
const draw = (Text: any, art: readonly string[]) => {
  const cell = (top: string, bottom: string) => {
    const upper = COLORS[top]
    const lower = COLORS[bottom]
    if (upper && lower) {
      return <Text color={upper} backgroundColor={lower}>▀</Text>
    }
    if (upper) {
      return <Text color={upper}>▀</Text>
    }
    if (lower) {
      return <Text color={lower}>▄</Text>
    }
    return <Text> </Text>
  }
  return art.filter((_, y) => y % 2 === 0).map((line, i) => (
    <Text>{[...line].map((dot, x) => cell(dot, art[i * 2 + 1]?.[x] ?? '.'))}</Text>
  ))
}

// ドット絵のデータから画像を作る。文字の大きさに合わせ、1ドットを整数の画素にして、ぼやけないようにする。
const paint = (art: readonly string[], cell: { width: number; height: number }, maxRows: number) => {
  const dotWidth = Math.max(1, Math.round(cell.width * SIDE_SCALE))
  const dotHeight = Math.max(1, Math.min(Math.round(cell.height / 2 * SIDE_SCALE), Math.floor(maxRows * cell.height / art.length)))
  const dots = art[0]?.length ?? 0
  const columns = Math.ceil(dots * dotWidth / cell.width)
  const rows = Math.ceil(art.length * dotHeight / cell.height)
  const width = Math.round(columns * cell.width)
  const height = Math.round(rows * cell.height)
  const pixels = new Uint8Array(width * height * 4)
  const left = width - dots * dotWidth
  art.forEach((line, y) => [...line].forEach((dot, x) => {
    const color = COLORS[dot]
    if (!color) {
      return
    }
    const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16))
    for (let py = y * dotHeight; py < (y + 1) * dotHeight; py++) {
      for (let px = left + x * dotWidth; px < left + (x + 1) * dotWidth; px++) {
        pixels.set([...rgb, 255], (py * width + px) * 4)
      }
    }
  }))
  return { columns, rows, source: { rgba: (pixels as any).toBase64() as string, width, height } }
}
let painted: { key: string; image: ReturnType<typeof paint> } | undefined

// チャット欄が開いているか。chat.tsx が書き、ここでは読むだけ（読む元は、使うファイルの中に書く決まり）。
const isChatOpen = atom({ plugin: 'side-chat', key: 'isChatOpen' } as const, false, { shape: 'open-1' })
const seat = atom({ plugin: 'side-chat', key: 'seat' } as const, 'above', { shape: 'seat-1' })

export const register: Register = (on, options) => {
  const name = BUSHO[String(options.busho)] ? String(options.busho) : DEFAULT_BUSHO
  const full = BUSHO[name]!
  const narrow = full.map(row => row.slice(0, BUSHO_WIDTH))
  // 入力欄の右横に出すのは、起動画面と同じ武将の、旗を除いたドット絵。
  const sideArt = withoutFlag(full)

  on('ui.render', { component: 'Welcome' }, ($, e, next) => {
    if (e.surface !== 'terminal') {
      return next(e)
    }

    const { Box, Text } = $.ui.resolve(e)
    const { version, model, plan, cwd, agent } = e.props

    const art = (e.viewport?.columns ?? 80) < NARROW_COLUMNS ? narrow : full
    const rows = draw(Text, art)
    const session = [model, plan, agent].filter(Boolean).join(' · ')

    return (
      <Box flexDirection="row" gap={2}>
        <Box flexDirection="column" flexShrink={0}>{rows}</Box>
        <Box flexDirection="column" justifyContent="center">
          <Text wrap="truncate-end"><Text bold>Claude Code</Text><Text dimColor> v{version}</Text></Text>
          {session ? <Text dimColor wrap="truncate-end">{session}</Text> : null}
          {cwd ? <Text dimColor wrap="truncate-end">{cwd}</Text> : null}
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || (e.viewport?.columns ?? 80) < SIDE_COLUMNS) {
      return next(e)
    }

    const { Box, Text, Image, Client } = $.ui.resolve(e)
    const { value: cell } = await $.state.get({ plugin: 'engine', key: 'cellPixels' } as const)
    // 画像を出せるのは Ghostty と、Ghostty を元にした cmux。再開した会話では TERM_PROGRAM が空のことがあるので、
    // Ghostty と cmux が入れる別の環境変数（GHOSTTY_RESOURCES_DIR、CMUX_BUNDLE_ID）でも見分ける。
    // $.env.get の名前は、その場に文字で書く決まり（変数では渡せない）。
    const isGhostty = async () => (await $.env.get('TERM_PROGRAM')) === 'ghostty' || Boolean(await $.env.get('GHOSTTY_RESOURCES_DIR')) || Boolean(await $.env.get('CMUX_BUNDLE_ID'))
    const canShowImage = cell && (await isGhostty()) && !(await $.env.get('TMUX'))
    const isOpen = await read($, isChatOpen)
    const place = await read($, seat)
    const isAbove = isOpen && place === 'above'
    const isDocked = isOpen && place === 'side'
    if (canShowImage) {
      const maxRows = isDocked ? SIDE_ROWS_DOCKED : SIDE_ROWS
      const key = `${name}x${cell.width}x${cell.height}x${maxRows}`
      if (painted?.key !== key) {
        painted = { key, image: paint(sideArt, cell, maxRows) }
      }
    }
    const image = canShowImage ? painted?.image : undefined
    const width = image?.columns ?? sideArt[0]?.length ?? 0
    // 文字で描いたドット絵は大きさを変えられない。チャット欄を右に開いている間は、頭から4行ぶんだけを描き、足もとはボタンの後ろに隠す（頭が切れるより良い）。
    const rows = image?.rows ?? (isDocked ? SIDE_ROWS_DOCKED : sideArt.length / 2)
    // マスコットの幅をもらえないほど画面が狭いときは、ボタンだけを出す（チャット欄を開く手段を残す）。
    if (e.props.maxColumns < width) {
      if (e.props.maxColumns < 8) {
        return next(e)
      }
      return <Box width={8} height={1}><Client key="chat" module="./button.tsx" width={8} height={1} props={{ label: isOpen ? ' 閉じる ' : '  話す  ', color: 'inverseText', background: 'inactive' }} /></Box>
    }

    // 幅だけを取り、ドット絵は入力欄の上の線を基準に置く。下端を基準にすると、入力欄の下の行数で高さが変わる。
    // ボタンは、いつもドット絵のすぐ下に置く。文字のドット絵は画像より1行高いので、その分だけドット絵を上に出す。
    // -rows（下にボタンがあるときは -rows - 1）は、ドット絵の上端を線の1行上に置く値。6行のドット絵は、入力欄の下に2行以上ないと足もとが切れる。
    // チャット欄が開いている間は、入力欄の上にチャット欄が入るので、画面の下端を基準にする。
    const button = <Box width={width} height={1} justifyContent="center"><Client key="chat" module="./button.tsx" width={8} height={1} props={{ label: isOpen ? ' 閉じる ' : '  話す  ', color: 'inverseText', background: 'inactive' }} /></Box>
    return (
      <Box width={width} height={1}>
        <Box position="absolute" {...(isAbove ? { bottom: 0 } : { anchor: 'above' as const, bottom: isDocked ? -rows - 2 : image ? -rows - 1 : -rows })} left={0} width={width} flexDirection="column">
          {image ? <Image source={image.source} columns={image.columns} rows={image.rows} alt={name} /> : draw(Text, isDocked ? sideArt.slice(0, SIDE_ROWS_DOCKED * 2) : sideArt)}
          {button}
        </Box>
      </Box>
    )
  })

  registerChat(on, { art: sideArt, colors: COLORS })
}
