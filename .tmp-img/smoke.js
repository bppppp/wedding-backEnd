const http = require('http')
const fs = require('fs')
const path = require('path')

const OUT = 'D:/weddingCode/wedding-backEnd/.tmp-img/shots'
fs.mkdirSync(OUT, { recursive: true })

function getJson(p) {
  return new Promise((resolve, reject) => {
    http
      .get('http://127.0.0.1:9222' + p, (r) => {
        let d = ''
        r.on('data', (c) => (d += c))
        r.on('end', () => {
          try {
            resolve(JSON.parse(d))
          } catch (e) {
            reject(e)
          }
        })
      })
      .on('error', reject)
  })
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  let tabs
  for (let i = 0; i < 25; i++) {
    try {
      tabs = await getJson('/json')
      break
    } catch (e) {
      await delay(300)
    }
  }
  const page = tabs.find((t) => t.type === 'page')
  if (!page) throw new Error('no page target')

  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    ws.addEventListener('open', res)
    ws.addEventListener('error', rej)
  })

  let id = 0
  const pending = new Map()
  const errors = []
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m)
      pending.delete(m.id)
      return
    }
    if (m.method === 'Runtime.exceptionThrown') {
      errors.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text))
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push('console: ' + m.params.args.map((a) => a.value || a.description).join(' '))
    }
  })
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const i = ++id
      pending.set(i, resolve)
      ws.send(JSON.stringify({ id: i, method, params }))
    })
  async function evaluate(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.text)
    return r.result?.result?.value
  }
  async function shot(name) {
    const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'))
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Log.enable')
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
    screenWidth: 390,
    screenHeight: 844,
  })
  await send('Page.navigate', { url: 'http://127.0.0.1:5173/' })
  await delay(2600)

  const info = await evaluate(`(() => {
    const bg = document.querySelector('.cover__bg');
    const actors = [...document.querySelectorAll('[data-actor]')];
    const c = document.querySelector('.cover__canvas');
    const r = c.getBoundingClientRect();
    return {
      title: document.title,
      bgLoaded: bg ? bg.complete && bg.naturalWidth > 0 : false,
      bgSize: bg ? bg.naturalWidth + 'x' + bg.naturalHeight : '',
      canvas: Math.round(r.width) + 'x' + Math.round(r.height) + ' @' + Math.round(r.left) + ',' + Math.round(r.top),
      actorCount: actors.length,
      actorImgs: actors.map(a => {
        const i = a.querySelector('img'); const b = a.getBoundingClientRect();
        return a.dataset.actor + ':' + (i.complete && i.naturalWidth > 0) + ' ' + Math.round(b.left) + ',' + Math.round(b.top) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height);
      }),
      tags: [...document.querySelectorAll('.actor__tag')].map(e => e.innerText.replace(/\\n/g, '/')),
      boot: !!document.getElementById('boot'),
    };
  })()`)
  console.log('INITIAL', JSON.stringify(info, null, 2))
  await shot('01-initial')

  const steps = [
    ['bride', '02-bride-wave'],
    ['groom', '03-groom-thumb'],
    ['cat', '04-cat-spin'],
    ['dog', '05-dog-pet'],
    ['heart', '06-heart'],
  ]
  for (const [key, name] of steps) {
    const sel = key === 'heart' ? '.cover__heart' : `[data-actor="${key}"]`
    await evaluate(`document.querySelector('${sel}').click()`)
    await delay(300)
    const state = await evaluate(`(() => {
      const b = document.querySelector('.cover__bubble');
      const f = document.querySelector('.fx');
      const p = [...document.querySelectorAll('.cover__patch')]
        .filter(e => parseFloat(getComputedStyle(e).opacity) > 0.1)
        .map(e => e.dataset.patch);
      return { bubble: b ? b.innerText : '', fx: f ? f.className : '', patchesOn: p };
    })()`)
    console.log(name, JSON.stringify(state))
    await shot(name)
    await delay(1500)
  }

  // 底部按钮：进入主框架
  await evaluate(`document.querySelector('.cover__enter').click()`)
  await delay(900)
  const after = await evaluate(`({ hash: location.hash, title: document.title })`)
  console.log('ENTER', JSON.stringify(after))
  await shot('07-after-enter')

  console.log('JS_ERRORS', JSON.stringify(errors))
  ws.close()
})().catch((e) => {
  console.error('SMOKE_FAILED', e)
  process.exit(1)
})
