import './mute-auto.mjs'  // テスト中は絶対に音を出さない（playwright を無音に差し替え）
import { MUTE_LAUNCH, muteContext } from './mute.mjs'
// verify.mjs の共通部品。コピーして __NS__ を置き換え、ゲーム固有のテストを足す。node verify.mjs
import { chromium, webkit } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const ROOT = import.meta.dirname
mkdirSync(ROOT + '/shots', { recursive: true })
const PORT = Number(process.env.VPORT || 5494)
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) } })
process.on('exit', () => server.kill())   // 途中で落ちても確認用サーバーを残さない（次の回がポートを握られる）
for (let i = 0; i < 100; i++) { try { await fetch(`http://localhost:${PORT}/`); break } catch (e) { await new Promise(r => setTimeout(r, 100)) } }
const URL0 = `http://localhost:${PORT}/`
let pass = 0, fail = 0
const results = []
// テストは必ず await する（しないと例外が素通りして全部 pass になる）
async function t(name, fn) {
  try { const r = await fn(); if (r === false) throw new Error('false'); pass++; results.push(`ok   ${name}${r && r !== true ? '  ' + JSON.stringify(r) : ''}`) }
  catch (e) { fail++; results.push(`FAIL ${name}  ${e.message.split('\n')[0]}`) }
}
const expect = (c, msg) => { if (!c) throw new Error(msg) }
// 日本語ロケール固定・エラー収集つきでページを開く
async function open(browser, opts = {}) {
  const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 390, height: 844 }, ...opts })
  await muteContext(ctx)
  await ctx.addInitScript(() => { try { localStorage.clear() } catch (e) {} })
  const p = await ctx.newPage(); p.errs = []
  p.on('pageerror', e => p.errs.push('pageerror ' + e.message))
  p.on('console', m => { if (m.type() === 'error') p.errs.push('console ' + m.text()) })
  p.on('requestfailed', r => { if (!/fonts\.(googleapis|gstatic)/.test(r.url())) p.errs.push('reqfail ' + r.url()) })
  await p.goto(URL0, { timeout: 120000 }); await p.waitForFunction(() => window.__jtReady && window.JT.charsReady, null, { timeout: 90000 })
  return p
}
// 横のはみ出し
const overflow = p => p.evaluate(() => {
  const W = document.documentElement.clientWidth, bad = []
  for (const el of document.querySelectorAll('main:not([hidden]) *')) {
    if (el.closest('[hidden]') || (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true }))) continue
    const r = el.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) bad.push((el.id || el.className || el.tagName) + ':' + Math.round(r.left) + '-' + Math.round(r.right))
  }
  return { sw: document.documentElement.scrollWidth, W, bad: bad.slice(0, 5) }
})
// 一画面に収まる（縦スクロール不要・ボタンが画面内）
const fit = q => q.evaluate(() => {
  const H = innerHeight, de = document.documentElement, over = []
  if (de.scrollHeight > H + 1) over.push('page:' + de.scrollHeight)
  for (const el of document.querySelectorAll('main:not([hidden]) button,main:not([hidden]) canvas')) { if (!el.offsetParent) continue; const r = el.getBoundingClientRect(); if (r.bottom > H + 1 || r.top < -1) over.push((el.id || el.className) + ':' + Math.round(r.top) + '-' + Math.round(r.bottom)) }
  return { H, over: over.slice(0, 6) }
})
// 描画の輝度の散らばり（ほぼ単色＝何も描けていない）
const variance = (p, sel) => p.evaluate(sel => {
  const c = document.querySelector(sel), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
  let s = 0, s2 = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 13) { const v = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; s += v; s2 += v * v; n++ }
  return Math.round(s2 / n - (s / n) ** 2)
}, sel)
// スマホ縦だけ（横持ち・PC は本人が言った時だけ。2026-11-03）
const SIZES = [[360, 640, 'small'], [390, 844, 'phone'], [430, 932, 'large']]

const browser = await chromium.launch(MUTE_LAUNCH)
const p = await open(browser)
await t('起動時にエラーが出ない', async () => { expect(p.errs.length === 0, p.errs.join('|')) })
await t('ブラウザの拡大が起きない（viewport・ピンチ・Ctrl+ホイール・Ctrl+プラス）', async () => {
  const r = await p.evaluate(() => {
    const vp = document.querySelector('meta[name=viewport]').content
    const g = new Event('gesturestart', { cancelable: true }); document.dispatchEvent(g)
    const w = new WheelEvent('wheel', { ctrlKey: true, deltaY: -10, bubbles: true, cancelable: true }); window.dispatchEvent(w)
    const k = new KeyboardEvent('keydown', { key: '+', ctrlKey: true, bubbles: true, cancelable: true }); window.dispatchEvent(k)
    return { vp, gesture: g.defaultPrevented, wheel: w.defaultPrevented, key: k.defaultPrevented, ta: getComputedStyle(document.documentElement).touchAction, us: getComputedStyle(document.body).userSelect }
  })
  expect(/user-scalable=no/.test(r.vp) && r.gesture && r.wheel && r.key && r.ta === 'manipulation' && r.us === 'none', JSON.stringify(r)); return r
})
await t('OGP 一式がある', async () => {
  const r = await p.evaluate(() => ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'].map(k => !!document.querySelector(`meta[property="${k}"]`)).concat(!!document.querySelector('meta[name="twitter:card"]')))
  expect(r.every(Boolean), JSON.stringify(r))
})


const st = () => p.evaluate(() => JT.state())
await t('タイトル: ロゴとシリーズ名・監督の一言', async () => { const r = await p.evaluate(() => [document.querySelector('.logo').textContent, document.querySelector('.bubble').textContent]); expect(/1日だけ職場体験/.test(r[0]) && /交通/.test(r[0]) && r[1].length > 10, r); return r[0] })
await t('出勤するとプレイ画面・旗は「止め」から', async () => { await p.click('#bStart'); await p.waitForTimeout(400); const s = await st(); const txt = await p.textContent('#flagTxt'); expect(s.mode === 'play' && s.flag === 'stop' && txt === '止め', JSON.stringify([s.mode, s.flag, txt])) })
await t('初回は操作の案内が出る（3行以内の説明＋指）', async () => { await p.waitForTimeout(1500); const r = await p.evaluate(() => [!document.querySelector('#hint').hidden, document.querySelector('#hint').textContent, !document.querySelector('#finger').hidden]); expect(r[0] && r[2], JSON.stringify(r)); return r[1] })
await t('旗ボタンのタップで 止め⇔流す が切り替わる', async () => { await p.click('#bFlag'); const a = (await st()).flag, ta = await p.textContent('#flagTxt'); await p.click('#bFlag'); const b = (await st()).flag; expect(a === 'go' && ta === '流す' && b === 'stop', [a, ta, b]); return [a, b] })
await t('スペースキーでも切り替わる', async () => { await p.keyboard.press('Space'); const a = (await st()).flag; await p.keyboard.press('Space'); const b = (await st()).flag; expect(a === 'go' && b === 'stop', [a, b]) })
await t('HUD にゲージ・メーター要素がない', async () => { const n = await p.evaluate(() => document.querySelectorAll('#vPlay progress,#vPlay meter,#vPlay [class*=bar],#vPlay [class*=gauge]').length); expect(n === 0, n) })
await t('流すと車が工事区間を右車線で抜ける（止めると停止線で止まる）', async () => {
  const r = await p.evaluate(() => { JT.dbg.start(5, { noTut: true }); JT.dbg.pause(true); JT.dbg.noSpawn(true); JT.dbg.clear(); const id = JT.dbg.spawn(-1, 'sedan'); JT.dbg.step(120, true); const z0 = JT.state().cars.find(c => c.id === id).z; JT.dbg.flag('go'); let maxX = -9; for (let i = 0; i < 300; i++) { JT.dbg.step(1, true); const c = JT.state().cars.find(c => c.id === id); if (c) maxX = Math.max(maxX, c.x) } const c = JT.state().cars.find(c => c.id === id); return { z0, maxX, z1: c && c.z, passed: JT.state().passed, crash: JT.state().crash } })
  expect(r.z0 > -4 && r.maxX > 1.5 && r.z1 < -24 && r.passed === 1 && r.crash === 0, JSON.stringify(r)); return r })
await t('向こうから来ている時に流すと「事故未遂」になる', async () => {
  const r = await p.evaluate(() => { JT.dbg.start(6, { noTut: true }); JT.dbg.pause(true); JT.dbg.noSpawn(true); JT.dbg.clear(); JT.dbg.spawn(-1, 'kei'); const b = JT.dbg.spawn(1, 'sedan', -24); JT.S.cars.find(c => c.id === b).passed = true; JT.dbg.flag('go'); JT.dbg.step(240, true); return { crash: JT.state().crash, cars: JT.state().cars.length } })
  expect(r.crash === 1, JSON.stringify(r)); return r })
await t('事故未遂のあと2台は幅寄せですれ違って抜ける（詰まりっぱなしにならない）', async () => {
  const r = await p.evaluate(() => { JT.dbg.step(60 * 12, true); return JT.state().cars.map(c => ({ dir: c.dir, z: c.z })) })
  expect(r.every(c => c.dir < 0 ? c.z < -24 : c.z > -2), JSON.stringify(r)); return r })
await t('向こうが空いてから流せば事故にならない（相方は止めて「どうぞー」）', async () => {
  const r = await p.evaluate(() => { JT.dbg.start(7, { noTut: true }); JT.dbg.pause(true); JT.dbg.noSpawn(true); JT.dbg.clear(); JT.dbg.spawn(-1, 'kei'); JT.dbg.spawn(1, 'sedan', -40); let t = 0; while ((JT.state().pflag === 'go' || JT.P.announce) && t < 1200) { JT.dbg.step(1, true); t++ } JT.dbg.flag('go'); JT.dbg.step(600, true); return { crash: JT.state().crash, passed: JT.state().passed, waitedSec: t / 60 } })
  expect(r.crash === 0 && r.passed === 1, JSON.stringify(r)); return r })
await t('3回で早退 → 明細に「早退」', async () => {
  const r = await p.evaluate(async () => { JT.dbg.start(8, { noTut: true }); JT.S.crash = 2; JT.S.time = 50; await JT.dbg.over(); await new Promise(r => setTimeout(r, 900)); return { mode: JT.S.mode, stamp: JT.S.result.slip.stamp, hours: JT.S.result.hours } })
  expect(r.mode === 'result' && r.stamp === '早退' && r.hours === 2, JSON.stringify(r)); return r })
await t('自転車は旗を無視して通る', async () => {
  const r = await p.evaluate(() => { JT.dbg.start(9, { noTut: true }); JT.dbg.pause(true); JT.dbg.noSpawn(true); JT.dbg.clear(); const id = JT.dbg.spawn(-1, 'bike'); JT.dbg.step(300, true); const c = JT.state().cars.find(c => c.id === id); return { flag: JT.state().flag, z: c && c.z } })
  expect(r.flag === 'stop' && r.z < -10, JSON.stringify(r)); return r })
await t('急ぐトラックは待たせると勝手に行く', async () => {
  const r = await p.evaluate(() => { JT.dbg.start(10, { noTut: true }); JT.dbg.pause(true); JT.dbg.noSpawn(true); JT.dbg.clear(); const id = JT.dbg.spawn(-1, 'truck'); JT.dbg.step(60 * 10, true); const c = JT.S.cars.find(c => c.id === id); return { force: c.force, z: c.z } })
  expect(r.force && r.z < -8, JSON.stringify(r)); return r })
await t('待たせすぎると苦情が数えられる', async () => {
  const r = await p.evaluate(() => { JT.dbg.start(11, { noTut: true }); JT.dbg.pause(true); JT.dbg.noSpawn(true); JT.dbg.clear(); JT.dbg.spawn(-1, 'sedan'); JT.dbg.step(60 * 26, true); return JT.state().honk })
  expect(r === 1, r) })
await t('おばあちゃん: 吹き出しをタップで答える → 飴ちゃん', async () => {
  // 実時間で出てくるのを待つと負荷で15秒を超える。時間を止めてコマで進め、吹き出しの位置を描いてから押す
  const n = await p.evaluate(() => { JT.dbg.start(12, { noTut: true }); JT.dbg.pause(true); JT.dbg.granny(); let i = 0; for (; i < 60 * 30 && JT.state().grannySt !== 'ask'; i++) JT.dbg.step(1, true); JT.dbg.render(); return i })
  expect(await p.evaluate(() => JT.state().grannySt === 'ask'), 'granny never asked after ' + n + ' steps')
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
  await p.click('.sb.granny', { force: true }); const s = await st(); await p.evaluate(() => JT.dbg.pause(false)); expect(s.candy === 1 && s.grannySt === 'thanks', JSON.stringify([s.candy, s.grannySt])) })
await t('おばあちゃん: 放っておくと苦情', async () => {
  const r = await p.evaluate(() => { JT.dbg.start(13, { noTut: true }); JT.dbg.pause(true); JT.dbg.granny(); JT.dbg.step(60 * 24, true); return JT.state().granny }); expect(r === 1, r) })
await t('1日（8:00〜16:00）通すと給料明細（時給→勤務時間→総支給→控除→手取り→ひとこと→ハンコ）', async () => {
  const r = await p.evaluate(async () => { JT.dbg.start(14, { noTut: true }); JT.dbg.auto(true); JT.dbg.pause(true); for (let i = 0; i < 150 && JT.S.mode === 'play'; i++) JT.dbg.step(60, true); for (let i = 0; i < 500 && JT.S.mode === 'resultWait'; i++) await new Promise(r => setTimeout(r, 20)); for (let i = 0; i < 60 * 10 && !(JT.S.resT > 1.3); i++) JT.dbg.step(1, true); JT.dbg.render(); JT.dbg.pause(false); const R = JT.S.result; return { mode: JT.S.mode, hours: R.hours, wage: R.slip.wage, net: R.net, stamp: R.slip.stamp, cmt: R.slip.comment, ded: R.slip.ded.map(d => d.label), x: JT.xPost(), btn: document.querySelector('#rBtns1').classList.contains('on') } })
  expect(r.mode === 'result' && r.hours === 8 && r.wage === 1300 && r.ded.length === 5 && r.stamp && r.cmt && r.btn, JSON.stringify(r)); return { net: r.net, stamp: r.stamp } })
await t('明細の絵が描けている（輝度の散らばり）', async () => { const v = await variance(p, '#slip'); expect(v > 500, v); return v })
await p.screenshot({ path: `${ROOT}/shots/result-phone.png` })
await t('X のポスト: intent/post・手取り・ハッシュタグ・公開URL', async () => { const x = await p.evaluate(() => JT.xPost()); expect(/^https:\/\/x\.com\/intent\/post\?/.test(x.href) && /手取り/.test(x.text) && /#1日だけ職場体験/.test(x.text) && x.url === 'https://tom3games.github.io/job-traffic/', JSON.stringify(x)); return x.text })
await t('ほかのバカゲー一覧（4本・居酒屋ホールを含む。データ。画面のボタンは外してある）', async () => { const r = await p.evaluate(() => JT_DATA.others.map(a => a.url)); expect(r.length === 4 && r.some(u => /job-izakaya/.test(u)), JSON.stringify(r)); return r.length })
await t('英語に切り替わる（明細も英語）', async () => { await p.click('#bLang'); await p.click('#langMenu [data-l="en"]'); const r = await p.evaluate(() => [document.documentElement.lang, JT.S.result.slip.job, JT.xPost().text]); await p.click('#bLang'); await p.click('#langMenu [data-l="ja"]'); expect(r[0] === 'en' && r[1] === 'Traffic guard' && /Take-home/.test(r[2]), r) })
// 事故未遂を台本で起こす（こっちの車が1車線にいる所へ向こうから流す）
const crashNow = () => p.evaluate(() => {
  JT.dbg.start(21, { noTut: true, empty: true }); JT.dbg.noSpawn(); JT.dbg.pause(true); JT.P.state = 'go'
  JT.dbg.spawn(1, 'sedan', -16); JT.dbg.spawn(-1, 'sedan', -9); const cars = JT.S.cars; cars[0].passed = true; cars[1].passed = true; cars[0].v = 8; cars[1].v = 8
  let i = 0; for (; i < 400 && JT.S.crash === 0; i++) JT.dbg.step(1, true)
  return { i, crash: JT.S.crash }
})
await t('事故未遂: スローになって、カメラが寄り、写真は寄った絵で撮る', async () => {
  const a = await crashNow(); expect(a.crash === 1, JSON.stringify(a))
  const r = await p.evaluate(() => {
    const cam0 = JT.camera.position.clone(), s0 = JT.dbg.slow(), t0 = JT.S.time
    JT.dbg.step(20); const k20 = JT.dbg.slow(), near = JT.S.slowPos ? JT.camera.position.distanceTo(JT.S.slowPos) : 0, gt20 = JT.S.time - t0
    JT.dbg.step(30); const s50 = JT.dbg.slow()
    JT.dbg.step(60); const s110 = JT.dbg.slow(); JT.dbg.render(); const back = JT.camera.position.distanceTo(cam0)
    return { s0, k20, near, gt20, s50, s110, back, far: cam0.distanceTo(JT.S.slowPos || cam0) }
  })
  expect(r.s0.t > 1 && r.k20.k < 0.2 && r.gt20 < 0.1 && r.s50.photo && r.s50.pri === 3 && r.s50.shot && r.s110.k === 1 && r.back < 0.5, JSON.stringify(r)); return { 体感: r.gt20, slow: r.k20.k }
})
await t('事故未遂: 監督が3Dで走ってきて怒り、戻っていく', async () => {
  await crashNow()
  const seen = await p.evaluate(() => { const out = []; for (let i = 0; i < 700; i++) { JT.dbg.step(1, true); const b = JT.dbg.boss(); if (!out.length || out[out.length - 1] !== b.st) out.push(b.st); if (b.st === 'off' && out.length > 2) break } return { out, face: JT.dbg.faces(), vis: JT.dbg.boss().vis } })
  expect(seen.out.includes('come') && seen.out.includes('stay') && seen.out.includes('back') && seen.out.at(-1) === 'off' && !seen.vis, JSON.stringify(seen)); return seen.out.join('>')
})
await t('顔: 事故未遂で驚き、2回やると泣き、居眠りの相方は寝顔', async () => {
  await crashNow()
  const r = await p.evaluate(() => { JT.dbg.step(3, true); const a = JT.dbg.faces().g; JT.S.crash = 2; JT.S.lastCrashT = -99; JT.dbg.step(3, true); const b = JT.dbg.faces().g; JT.S.crash = 0; JT.dbg.sleep(); JT.dbg.step(3, true); const c = JT.dbg.faces(); JT.P.sleepT = 0; return { a, b, c } })
  expect(r.a === 'shock' && r.b === 'cry' && r.c.p === 'sleep' && r.c.hasG && r.c.hasP && r.c.hasB, JSON.stringify(r)); return r
})
await t('身分証: 自分の表情が画面に見えている（一画面内）', async () => {
  const r = await p.evaluate(() => { const b = document.getElementById('gBadge').getBoundingClientRect(); return { w: b.width, l: b.left, b: b.bottom, H: innerHeight, vis: !document.getElementById('vPlay').hidden } })
  expect(r.vis && r.w >= 50 && r.l >= 0 && r.b <= r.H, JSON.stringify(r)); return r
})
await t('作業員のヘルメットが頭より大きい', async () => { const r = await p.evaluate(() => JT.dbg.helmet()); expect(r && r.w > 0.6, JSON.stringify(r)); return r })
await t('音: BGM と効果音が呼ばれている（鳴らさず回数で）', async () => { const r = await p.evaluate(() => ({ played: JT.Snd.played, calls: window.__soundCalls || 0 })); expect(r.played['bgm:play'] || r.played['whistle'] || r.calls > 0, JSON.stringify(r)); return Object.keys(r.played).length })
await t('音: 録音素材が読み込まれ、無音のまま（__muteOk・合成の関数なし）', async () => {
  await p.waitForFunction(() => Object.values(JT.Snd.bufs).filter(b => b && b !== 'loading').length >= 15, null, { timeout: 15000 })
  const r = await p.evaluate(() => ({ ok: window.__muteOk(), tone: typeof JT.Snd.tone, amb: !!JT.Snd.loops.amb, amb2: !!JT.Snd.loops.amb2 }))
  expect(r.ok && r.tone === 'undefined' && r.amb && r.amb2, JSON.stringify(r)); return r
})
await t('ミュートが効く', async () => { await p.click('#bMute'); const m = await p.evaluate(() => JT.Snd.muted); await p.click('#bMute'); expect(m === true, m) })
await t('通しでエラーが出ない', async () => { expect(p.errs.length === 0, p.errs.join('|')) })

await p.close()
// ---- 6サイズ × 全画面で一画面に収まる。画面の巡り方はゲームに合わせて書く
let kt = ''
for (const [w, h, name, ko] of [...SIZES, [360, 640, 'ko-small', 1], [390, 844, 'ko-phone', 1]]) {
  const q = await open(browser, { viewport: { width: w, height: h } })
  if (ko) { await q.goto(URL0 + '?lang=ko'); await q.waitForFunction(() => window.__jtReady && window.JT.charsReady, null, { timeout: 90000 }) }
  const grab = async () => { if (ko) kt += '\n' + await q.evaluate(() => [...document.querySelectorAll('main:not([hidden]), #fx, #corner')].map(e => e.innerText).join('\n')) }
  const views = {}
  await q.waitForTimeout(300); views.title = await fit(q); await grab(); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-title.png` })
  await q.click('#bHow'); views.how = await fit(q); await grab(); await q.click('#bHowBack')
  await q.click('#bStart'); await q.waitForTimeout(500); views.play = await fit(q); await grab(); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-play.png` })
  await t(`${name}: 旗ボタンが押せる大きさで画面内`, async () => { const r = await q.evaluate(() => { const b = document.querySelector('#bFlag').getBoundingClientRect(); return [b.width, b.left, b.right, b.bottom, innerWidth, innerHeight] }); expect(r[0] >= 80 && r[1] >= 0 && r[2] <= r[4] && r[3] <= r[5], r) })
  await q.evaluate(async () => { await JT.dbg.toResult(false) }); await q.waitForTimeout(400); views.result = await fit(q); await grab(); await q.screenshot({ path: `${ROOT}/shots/fit-${name}-result.png` })
  await t(`${name}: 明細が読める大きさ`, async () => { const r = await q.evaluate(() => document.querySelector('#slip').getBoundingClientRect().width); expect(r >= 200, r); return Math.round(r) })
  for (const [v, r] of Object.entries(views)) await t(`一画面に収まる ${name} ${w}x${h} ${v}`, async () => { expect(!r.over.length, JSON.stringify(r)) })
  await t(`${name}: はみ出し・エラーなし`, async () => { const o = await overflow(q); expect(o.sw <= o.W && !o.bad.length && !q.errs.length, JSON.stringify(o) + q.errs.join('|')) })
  await q.close()
}
const KANA = /[ぁ-んァ-ヶ一-龠「」（）]/
await t('韓国語の通し: タイトル・遊び方・遊ぶ画面・結果・支援リンクにかな・漢字・「」が残らない', async () => {
  // 3D の看板（工事中・ご迷惑を）は絵の中なので日本語のまま（本人の決定）。画面の文字だけ見る
  expect(kt.length > 200 && /[가-힣]/.test(kt) && /개발자/.test(kt), kt.slice(0, 200)); const m = kt.match(new RegExp(KANA.source, 'g')); expect(!m, '残り: ' + [...new Set(m)].join('')); return kt.length
})
await t('データの韓国語に抜けなし（鍵・配列の長さ・ハンコ・ほかのゲーム・かな漢字）', async () => {
  const c = await browser.newContext({ locale: 'ja-JP' }); const pg = await c.newPage(); await pg.goto(URL0 + '?lang=ko'); await pg.waitForFunction(() => window.__jtReady)
  const q = await pg.evaluate(() => { const D = JT_DATA, bad = [], cmp = (a, b, path) => { if (typeof a === 'string') { if (typeof b !== 'string' || !b) bad.push(path) } else if (Array.isArray(a)) { if (!Array.isArray(b) || a.length !== b.length) bad.push(path + '[len]'); else a.forEach((x, i) => cmp(x, b[i], path + '.' + i)) } }
    for (const k in D.T.ja) cmp(D.T.ja[k], D.T.ko[k], 'T.' + k)
    for (const r of [...D.RANKS, D.OUT_RANK]) { if (!r.st.ko || !r.cmt.ko) bad.push('rank:' + r.st.ja) }; D.others.forEach((g, i) => { if (!g.ko || !g.de_ko) bad.push('other' + i) })
    const all = JSON.stringify([D.T.ko, [...D.RANKS, D.OUT_RANK].map(r => [r.st.ko, r.cmt.ko]), D.others.map(g => [g.ko, g.de_ko])])
    return { bad, kana: (all.match(/[ぁ-んァ-ヶ一-龠「」]/g) || []).join('') } })
  await c.close(); expect(!q.bad.length && !q.kana, JSON.stringify(q)); return q
})
await t('韓国語: ?lang=ko と韓国語の端末は韓国語で開く・言語ボタンで3つから選べる・外を押すと閉じる', async () => {
  const c1 = await browser.newContext({ locale: 'ko-KR' }); await muteContext(c1); const a = await c1.newPage(); await a.goto(URL0); await a.waitForFunction(() => window.__jtReady)
  const k1 = await a.evaluate(() => [document.documentElement.lang, document.querySelector('#bStart').textContent, document.querySelector('#bLang').textContent]); await c1.close()
  const c2 = await browser.newContext({ locale: 'ja-JP' }); await muteContext(c2); const b = await c2.newPage(); await b.goto(URL0 + '?lang=ko'); await b.waitForFunction(() => window.__jtReady)
  const k2 = await b.evaluate(() => document.documentElement.lang)
  const seq = []; for (const l of ['ja', 'en', 'ko']) { await b.click('#bLang'); const open = await b.evaluate(() => !document.querySelector('#langMenu').hidden); await b.click(`#langMenu [data-l="${l}"]`); seq.push(open ? await b.evaluate(() => document.documentElement.lang) : 'noopen') }
  await b.click('#bLang'); await b.click('#bHow'); const closed = await b.evaluate(() => [document.querySelector('#langMenu').hidden, !document.querySelector('#vTitle').hidden]); if (!closed[0] || !closed[1]) seq.push('outside-tap:' + closed)
  await b.click('#bLang'); await b.waitForTimeout(100); await b.screenshot({ path: ROOT + '/shots/v-langmenu.png' })
  await c2.close()
  expect(k1[0] === 'ko' && /[가-힣]/.test(k1[1]) && /한국/.test(k1[2]) && k2 === 'ko' && seq.join() === 'ja,en,ko', JSON.stringify({ k1, k2, seq })); return { k1, seq }
})
await browser.close()
// ---- WebKit（iPhone 相当）でタッチの通し
const wb = await webkit.launch(), wp = await open(wb, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
await t('WebKit: 2本指の touchmove を止める', async () => {
  const r = await wp.evaluate(() => { const e = new Event('touchmove', { cancelable: true, bubbles: true }); Object.defineProperty(e, 'touches', { value: [{}, {}] }); document.body.dispatchEvent(e); return e.defaultPrevented })
  expect(r, r)
})
await t('WebKit: 無音のまま（__muteOk）', async () => { const r = await wp.evaluate(() => ({ ok: window.__muteOk(), ctx: JT.Snd.ctx && JT.Snd.ctx.state })); expect(r.ok && r.ctx !== 'running', JSON.stringify(r)); return r })
await t('WebKit: エラーなし', async () => { expect(wp.errs.length === 0, wp.errs.join('|')) })
await wp.evaluate(() => { const b = document.getElementById('bStart'); if (b && b.offsetParent) b.click() }); await wp.waitForTimeout(600)
// ---- ページを離れた時の音（2026-11-11 横丁へ移っても BGM が鳴り続けた。sfx.js に止める処理が無かった）。音は鳴らさず、再生中のループの数で見る
await (async (ap, other, ready, tapXY) => {
  const e0 = ap.errs.length
  await t('WebKit: 裏に回ると BGM と環境音が止まり suspend。戻っても触るまで鳴らない（bfcache の pageshow でも）', async () => {
    await ap.waitForFunction(() => Snd.playing().length >= 1, null, { timeout: 15000 })
    const r = await ap.evaluate(async () => {
      const c = Snd.ctx; let sus = 0; const os = c.suspend; c.suspend = function () { sus++; return os.call(this) }
      const before = Snd.playing().length, w0 = Snd.life.wake
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange'))
      const hid = { away: Snd.away, playing: Snd.playing().length, sus, gain: Snd.master.gain.value }
      const fx = Object.keys(Snd.files)[0], url = Object.values(Snd.loops).find(l => l && l.url).url
      const pl = fx ? Snd.play(fx) : null; Snd.loop('awayTest', url, 0.2)   // 裏にいる間の音は鳴らさない
      await new Promise(r => setTimeout(r, 400)); const quiet = Snd.playing().length
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
      await new Promise(r => setTimeout(r, 400)); const back = { away: Snd.away, playing: Snd.playing().length, gain: Snd.master.gain.value, state: c.state }
      Snd.loop('awayTest', null); c.suspend = os
      return { before, w0, hid, pl: pl === null, quiet, back }
    })
    const xy = await tapXY(ap); await ap.touchscreen.tap(xy.x, xy.y); await ap.waitForTimeout(700)
    const after = await ap.evaluate(() => ({ away: Snd.away, playing: Snd.playing().length, wake: Snd.life.wake, mute: window.__muteOk() }))
    expect(r.before >= 1 && r.hid.away && r.hid.playing === 0 && r.hid.sus >= 1 && r.hid.gain === 0 && r.pl && r.quiet === 0 && r.back.away && r.back.playing === 0 && r.back.gain === 0 && r.back.state !== 'running' && !after.away && after.playing >= 1 && after.wake === r.w0 + 1 && after.mute, JSON.stringify({ r, after }))
    return { before: r.before, hidden: r.hid.playing, back: r.back.playing, touched: after.playing }
  })
  await t('WebKit: 横丁へ移る（pagehide）と止まり、戻るで戻っても鳴っていない', async () => {
    await ap.evaluate(() => addEventListener('pagehide', () => { try { sessionStorage.setItem('awayHide', JSON.stringify({ away: Snd.away, playing: Snd.playing().length })) } catch (e) {} }))
    await ap.goto(URL0 + other); await ap.waitForTimeout(300)
    const h = JSON.parse(await ap.evaluate(() => sessionStorage.getItem('awayHide')) || '{}')
    await ap.goBack(); await ap.waitForFunction(ready, null, { timeout: 30000 }); await ap.waitForTimeout(800)
    const back = await ap.evaluate(() => ({ playing: Snd.playing().length, ctx: Snd.ctx ? Snd.ctx.state : 'none' }))
    expect(h.away && h.playing === 0 && back.playing === 0 && back.ctx !== 'running', JSON.stringify({ h, back })); return { h, back }
  })
  // 移る時に読み込み途中の音が中断されるのは数えない
  await t('WebKit: 離れる・戻るでエラーなし', async () => { const e = ap.errs.slice(e0).filter(s => !/^reqfail |__away__|status of 404/.test(s)); expect(!e.length, e.join('|')) })
})(wp, '__away__', () => window.__jtReady, p => ({ x: Math.round(p.viewportSize().width / 2), y: 6 }))
{ const kp = await open(wb, { isMobile: true, hasTouch: true, deviceScaleFactor: 2, locale: 'ko-KR', viewport: { width: 390, height: 844 } })
  await t('WebKit 韓国語: 一周してかな・漢字が残らない', async () => {
    let txt = ''; const grab = async () => { txt += '\n' + await kp.evaluate(() => [...document.querySelectorAll('main:not([hidden]), #fx, #corner')].map(e => e.innerText).join('\n')) }
    await grab(); await kp.tap('#bHow'); await grab(); await kp.tap('#bHowBack'); await kp.tap('#bStart'); await kp.waitForTimeout(500); await grab(); await kp.screenshot({ path: `${ROOT}/shots/webkit-ko-play.png` })
    await kp.evaluate(async () => { await JT.dbg.toResult(false) }); await kp.waitForTimeout(500); await grab(); await kp.screenshot({ path: `${ROOT}/shots/webkit-ko-result.png` })
    const m = txt.match(new RegExp(KANA.source, 'g')); expect(!m && /[가-힣]/.test(txt), '残り: ' + (m || []).join('') + txt.slice(0, 80)); return txt.length
  })
  await t('WebKit 韓国語: エラーなし', async () => { expect(kp.errs.length === 0, kp.errs.join('|')) }) }
await wb.close()
server.kill()
console.log(results.join('\n'))
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
