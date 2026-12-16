// Contact sheets for the smallest requested device. UI and shared files
// come from the same result, no upload and no live sharing.
const pw = require('playwright')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const dir = '.work/finale/'
const engine = process.argv[2]
fs.mkdirSync(dir, { recursive: true })
async function run() {
  const browser = await pw[engine].launch(
    engine === 'webkit' && process.env.WK ? { executablePath: process.env.WK } : {},
  )
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 568 },
      isMobile: true,
      hasTouch: true,
    })
    await page.route('**/src/app.js', async (route) => {
      const src = await (await route.fetch()).text()
      await route.fulfill({
        contentType: 'text/javascript',
        body:
          src.replaceAll('requestAnimationFrame(frame)', '') +
          `
        window.proof = id => {
          show('home')
          const select=document.querySelector('#language')
          select.value=id
          select.dispatchEvent(new Event('change'))
          started()
          round={end:{spins:1234,score:234567}}
          result()
        }
      `,
      })
    })
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { value: () => true })
      Object.defineProperty(navigator, 'share', { value: (data) => (window.sent = data) })
      localStorage.setItem('head-spinner.name', 'LOCAL_ONLY')
    })
    await page.goto('http://127.0.0.1:3000/')
    await page.waitForSelector('#play:enabled')
    const languages = await page.evaluate(() => [...language.options].map((o) => o.value))
    for (const [i, id] of languages.entries()) {
      await page.evaluate((lang) => proof(lang), id)
      await page.waitForSelector('#result .share:enabled')
      const suffix = engine + '-' + String(i).padStart(2, '0')
      await page.screenshot({ path: dir + 'ui-' + suffix + '.png' })
      const [text, uri] = await page.evaluate(async () => {
        window.sent = null
        document.querySelector('#result .share').click()
        const { files, text } = sent
        return [
          text,
          await new Promise((resolve) => {
            const fr = new FileReader()
            fr.onload = () => resolve(fr.result.split(',')[1])
            fr.readAsDataURL(files[0])
          }),
        ]
      })
      assert(text.includes('1234') && text.includes('234567') && !text.includes('LOCAL_ONLY'))
      assert(text.includes('https://chameleonjp.com/head_spinner/'))
      fs.writeFileSync(dir + 'image-' + suffix + '.png', Buffer.from(uri, 'base64'))
      console.log(id, text.replaceAll('\n', ' / '))
    }
  } finally {
    await browser.close()
  }
}
run()
