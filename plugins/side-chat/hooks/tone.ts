// チャット欄の色を、出している武将のドット絵の色から決める。
// ドット絵でいちばん多く使っている色（白・黒・灰色に近い色、顔と目は除く）を主の色にして、
// 画面の背景の色に少しだけ混ぜた薄い色を、チャット欄の背景にする。

export type Tone = {
  /** チャット欄の下地の色。色を計算するための値で、面としては塗らない。 */
  bg: string
  /** 発言の帯の背景（背景より少し濃い色）。 */
  soft: string
  /** ボタンと枠の色（主の色を、背景の上で読める濃さにしたもの）。 */
  accent: string
  /** 印（✻）の色（主の色と色合いの離れた、もう1つの色）。 */
  star: string
  /** コードの枠などの、薄い線の色。 */
  line: string
}

// チャット欄の下地の色。チャット欄は transparent で開くので、ターミナルの背景の色になる。プラグインからは読めない。
// 明るい画面は、Claude Code の明るいテーマの画面から拾った色。暗い画面は仮の値。
const LIGHT = '#fffef1'
const DARK = '#1e1e1e'
// 下地に混ぜる主の色の割合。0 は、下地の色のまま（面を塗らない）。
const STRENGTH = 0
// ドット絵の文字のうち、顔と目。色を決めるときは数えない。
const SKIP = new Set(['.', 'S', 'K'])

const rgb = (hex: string) => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16))
const hexOf = (parts: number[]) => `#${parts.map(value => Math.round(Math.max(0, Math.min(255, value))).toString(16).padStart(2, '0')).join('')}`
const mix = (a: string, b: string, share: number) => {
  const other = rgb(b)
  return hexOf(rgb(a).map((value, at) => value * share + (other[at] ?? 0) * (1 - share)))
}
const lum = (color: string) => {
  const [r = 0, g = 0, b = 0] = rgb(color).map(value => {
    const part = value / 255
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
const hsl = (color: string) => {
  const [r = 0, g = 0, b = 0] = rgb(color).map(value => value / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const light = (max + min) / 2
  const spread = max - min
  const sat = spread === 0 ? 0 : spread / (1 - Math.abs(2 * light - 1))
  const hue = spread === 0 ? 0 : max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4
  return { hue: hue * 60, sat, light }
}
// 字として読める濃さになるまで、背景と反対の色へ少しずつ寄せる。
const readable = (color: string, bg: string, target: number) => {
  const toward = lum(bg) > 0.5 ? '#000000' : '#ffffff'
  let out = color
  for (let step = 0; step < 20 && contrast(out, bg) < target; step++) {
    out = mix(toward, out, 0.12)
  }
  return out
}

export const toneOf = (art: readonly string[], colors: Record<string, string>, isDark: boolean): Tone => {
  const counts = new Map<string, number>()
  for (const dot of art.join('')) {
    const color = colors[dot]
    if (color && !SKIP.has(dot)) {
      counts.set(color, (counts.get(color) ?? 0) + 1)
    }
  }
  const sorted = [...counts].sort((a, b) => b[1] - a[1]).map(([color]) => color)
  const vivid = sorted.filter(color => {
    const { sat, light } = hsl(color)
    return sat > 0.25 && light > 0.12 && light < 0.85
  })
  const main = vivid[0] ?? sorted[0] ?? '#8f8d84'
  const second = vivid.find(color => {
    const gap = Math.abs(hsl(color).hue - hsl(main).hue)
    return Math.min(gap, 360 - gap) > 25
  }) ?? main
  const base = isDark ? DARK : LIGHT
  const bg = mix(main, base, STRENGTH)
  return { bg, soft: mix(main, base, STRENGTH + 0.1), accent: readable(main, bg, 4.5), star: readable(second, bg, 3), line: mix(main, base, 0.38) }
}
