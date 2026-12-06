import { Profiler } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../src/App'
import { useAppStore } from '../src/app/store'
import type { AnalyticsReport } from '../src/features/analytics/types'
import '../src/index.css'
const root = createRoot(document.getElementById('root')!)
let sequence = 0
const nextFrame = () => new Promise<void>(resolve => { const timer = setTimeout(resolve, 50); requestAnimationFrame(() => { clearTimeout(timer); resolve() }) })
window.addEventListener('message', async event => {
  if (event.source !== parent || event.origin !== location.origin || event.data?.type !== 'synthetic-analytics') return
  const { report, route, token } = event.data as { report: AnalyticsReport; route: string; token: number }
  if (!report || report.version !== '1.0' || !['dashboard', 'participants', 'activity', 'words', 'media', 'dynamics'].includes(route)) return
  useAppStore.getState().reset(); useAppStore.setState({ status: 'ready', report })
  let renderMs = 0, commits = 0
  const start = performance.now(), own = ++sequence
  root.render(<MemoryRouter key={own} initialEntries={[`/app/${route}`]}><Profiler id="AnalyticsRoute" onRender={(_id, _phase, duration) => { renderMs += duration; commits++ }}><AppRoutes/></Profiler></MemoryRouter>)
  for (let i = 0; i < 600; i++) { await nextFrame(); if (own !== sequence) return; if (document.getElementById('route-heading') && document.querySelector('.analytics-heading')) break }
  await nextFrame(); await nextFrame()
  parent.postMessage({ type: 'analytics-rendered', token, route, renderMs: Number(renderMs.toFixed(2)), commits, elapsedMs: Math.round(performance.now() - start), viewport: innerWidth, scrollWidth: document.documentElement.scrollWidth, overflow: document.documentElement.scrollWidth > innerWidth, domNodes: document.querySelectorAll('*').length, chartPaths: document.querySelectorAll('.recharts-wrapper path').length, heading: document.getElementById('route-heading')?.textContent, authored: report.overview.totalMessages, visibility: document.visibilityState }, location.origin)
})
