import puppeteer from 'puppeteer-core'
const [route, out, w = 1500, h = 900, scheme = 'light', script = ''] = process.argv.slice(2)
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' })
const p = await b.newPage()
await p.setViewport({ width: +w, height: +h })
await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }])
p.on('pageerror', (e) => console.log('PAGEERROR', e.message))
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()) })
await p.goto((process.env.E2E_BASE || 'http://localhost:5179/') + '#/' + route)
await new Promise((r) => setTimeout(r, 1500))
if (script) { await p.evaluate(script); await new Promise((r) => setTimeout(r, 1500)) }
await p.screenshot({ path: out })
await b.close()
