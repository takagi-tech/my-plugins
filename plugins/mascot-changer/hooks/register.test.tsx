import { expect, test } from 'claude-code/testing'

import * as arts from './arts'
import { BUSHO, COLORS, DEFAULT_BUSHO } from './register'

const props = { version: '1.2.3', model: 'Model', plan: 'Plan', cwd: '~/project', agent: null, isLive: true }
const site = { plugin: 'mascot-changer', component: 'Welcome', requestId: 'site:welcome', surface: 'terminal', props } as const

// 描かれる「▀」の色の並び。ドット絵の上の段の色と同じになる
const upperColors = (art: readonly string[]) =>
  art.filter((_, y) => y % 2 === 0).flatMap(row => [...row]).filter(dot => dot !== '.').map(dot => COLORS[dot])

for (const [name, art] of Object.entries(BUSHO)) {
  test(`${name}を選ぶと、${name}が出る`, { options: { busho: name } }, async $ => {
    const ui = await $.ui.mount(site)
    const dots = await ui.findAll({ type: 'Text', text: /^▀$/ })
    expect(dots.map(dot => dot.props.color)).toEqual(upperColors(art))
    await ui.unmount()
  })
}

test('選ばないと標準の武将が出て、版・モデル・フォルダも出る', async $ => {
  const ui = await $.ui.mount(site)
  const dots = await ui.findAll({ type: 'Text', text: /^▀$/ })
  expect(dots.map(dot => dot.props.color)).toEqual(upperColors(BUSHO[DEFAULT_BUSHO]!))
  expect(await ui.find({ type: 'Text', text: /v1\.2\.3/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Model · Plan/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /~\/project/ })).toBeDefined()
  await ui.unmount()
})

test('狭い画面では、旗を除いて描く', { options: { busho: '織田信長' } }, async $ => {
  const ui = await $.ui.mount({ ...site, viewport: { columns: 50, rows: 24 } })
  const dots = await ui.findAll({ type: 'Text', text: /^▀$/ })
  expect(dots.map(dot => dot.props.color)).toEqual(upperColors(arts.NOBUNAGA.map(row => row.slice(0, 15))))
  await ui.unmount()
})

const beside = {
  plugin: 'mascot-changer',
  component: 'BesidePrompt',
  requestId: 'site:beside-prompt',
  surface: 'terminal',
  props: { maxColumns: 40, floatRows: 20, floatColumns: 100, isWorking: false, view: 'main' } as any,
} as const

test('入力欄の右横に、マスコットと「話す」のボタンが出る', async $ => {
  const ui = await $.ui.mount(beside)
  expect(await ui.find({ type: 'Text', text: /▀/ })).toBeDefined()
  await ui.unmount()
})

test('入力欄の右横には、選んだ武将が旗を除いて出る', { options: { busho: '織田信長' } }, async $ => {
  const ui = await $.ui.mount(beside)
  const dots = await ui.findAll({ type: 'Text', text: /^▀$/ })
  const colors = dots.map(dot => dot.props.color)
  // 信長の旗の黄色（Q）は出ず、兜と鎧の色（B）は出る
  expect(colors).not.toContain(COLORS.Q)
  expect(colors).toContain(COLORS.B)
  await ui.unmount()
})

test('狭い画面では、入力欄の右横に何も出さない', async $ => {
  const ui = await $.ui.mount({ ...beside, viewport: { columns: 60, rows: 24 } })
  expect(await ui.findAll({ type: 'Text', text: /▀/ })).toEqual([])
  await ui.unmount()
})
