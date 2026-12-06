import { useAppStore } from '../src/app/store'
import { DEFAULT_PARSER_OPTIONS } from '../src/features/chat/constants'
const frame = document.getElementById('frame') as HTMLIFrameElement, output = document.getElementById('results')!, status = document.getElementById('status')!, route = document.getElementById('route') as HTMLSelectElement
const pause = () => new Promise<void>(resolve => { const timer = setTimeout(resolve, 50); requestAnimationFrame(() => { clearTimeout(timer); resolve() }) })
const log = (value: unknown) => { const p = document.createElement('pre'); p.textContent = JSON.stringify(value); output.append(p) }
let token = 0
async function renderRoute(path: string, width: number) {
  frame.style.width = `${width}px`; const own = ++token; await pause()
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const timer = setTimeout(() => { removeEventListener('message', receive); reject(Error('Route rendering timed out')) }, 20000)
    function receive(event: MessageEvent) { if (event.source === frame.contentWindow && event.origin === location.origin && event.data?.type === 'analytics-rendered' && event.data.token === own) { clearTimeout(timer); removeEventListener('message', receive); resolve(event.data) } }
    addEventListener('message', receive)
    frame.contentWindow!.postMessage({ type: 'synthetic-analytics', report: useAppStore.getState().report, route: path, token: own }, location.origin)
  })
}
async function generate(n: number, people: number) {
  const lines: string[] = []
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.UTC(2026, 1, 17) + i * 1000), h = d.getUTCHours()
    const body = i % 29 === 0 ? 'image omitted' : `Synthetic topic${i % 100} ${i % 13 === 0 ? 'https://example.com/synthetic' : ''} ${i % 17 === 0 ? '👩🏽‍💻 ✨' : ''}`
    lines.push(`[${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/26, ${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}\u202f${h < 12 ? 'AM' : 'PM'}] QA Person ${i % people}: ${body}`)
    if (i % 5000 === 0) await pause()
  }
  return new File([lines.join('\n')], 'synthetic-analytics.txt', { type: 'text/plain' })
}
async function profile(sizes: readonly number[], people: number) {
  const buttons = [document.getElementById('run'), document.getElementById('group')] as HTMLButtonElement[]; buttons.forEach(b => b.disabled = true); output.replaceChildren()
  try {
    for (const n of sizes) {
      status.textContent = `Generating ${n.toLocaleString()} fictional messages for ${people} labels… (${document.visibilityState})`
      const file = await generate(n, people), s = useAppStore.getState()
      s.chooseSource({ name: file.name, size: file.size, input: file, demo: true })
      useAppStore.setState({ options: { parser: { ...DEFAULT_PARSER_OPTIONS, dateConvention: 'DMY', twoDigitYear: { mode: 'confirmed-century', century: 2000 }, conversationType: { mode: 'confirmed', value: people > 2 ? 'group' : 'personal' } } } })
      await pause(); await pause()
      let frames = 0, maxGap = 0, previous = performance.now(), active = true
      const tick = (time: number) => { if (!active) return; frames++; maxGap = Math.max(maxGap, time - previous); previous = time; requestAnimationFrame(tick) }; requestAnimationFrame(tick)
      const start = performance.now(); status.textContent = `Processing ${n.toLocaleString()} synthetic messages…`; await s.run(); active = false
      if (!useAppStore.getState().report) { log({ n, error: useAppStore.getState().notices }); continue }
      log({ messages: n, people, workerMs: Math.round(performance.now() - start), animationFrames: frames, maxFrameGapMs: frames ? Math.round(maxGap) : null, visibility: document.visibilityState, mainRealmHeapMiB: Math.round(((performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1048576) })
      for (const width of [1280, 390]) for (const path of ['dashboard', 'participants', 'activity', 'words', 'media', 'dynamics']) { status.textContent = `Rendering ${path}, ${width}px, ${n.toLocaleString()} messages…`; log({ messages: n, people, ...await renderRoute(path, width) }) }
    }
    route.value = 'dashboard'; log({ localStorageEntries: localStorage.length, sessionStorageEntries: sessionStorage.length, cookiesEmpty: !document.cookie, externalResources: performance.getEntriesByType('resource').filter(e => !e.name.startsWith(location.origin)).length, browser: navigator.userAgent }); status.textContent = 'Complete. Real routes and charts, synthetic reports only. Heap excludes worker memory.'
  } catch { status.textContent = 'QA failed; check local development diagnostics.' } finally { buttons.forEach(b => b.disabled = false) }
}
document.getElementById('run')!.onclick = () => void profile([10000, 100000, 500000], 4)
document.getElementById('group')!.onclick = () => void profile([10000], 500)
route.onchange = async () => { if (useAppStore.getState().report) log(await renderRoute(route.value, frame.clientWidth)) }
for (const [id, width] of [['phone', 390], ['tablet', 768], ['desktop', 1280]] as const) document.getElementById(id)!.onclick = async () => { if (useAppStore.getState().report) log(await renderRoute(route.value, width)) }
