const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const output = path.resolve(process.env.QA_OUTPUT_DIR || path.resolve(root, '../outputs/audiobook-player'));
const mime = {'.html':'text/html','.css':'text/css','.js':'text/javascript','.mp3':'audio/mpeg','.png':'image/png','.jpg':'image/jpeg'};
(async () => {
  fs.mkdirSync(output, {recursive:true});
  const browser = await chromium.launch({channel:'msedge'});
  const results = [];
  try {
    for (const viewport of [{width:1920,height:900},{width:390,height:844}]) {
      const page = await browser.newPage({viewport,reducedMotion:'reduce'});
      if (!process.env.QA_URL) await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== 'http://preview.test') return route.abort();
        const file = path.resolve(root, '.' + url.pathname);
        if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404});
        const bytes = fs.readFileSync(file);
        const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range || '');
        if (range) {
          const start = Number(range[1]), end = range[2] ? Math.min(Number(range[2]), bytes.length-1) : bytes.length-1;
          return route.fulfill({status:206,contentType:mime[path.extname(file)],headers:{'Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${bytes.length}`},body:bytes.subarray(start,end+1)});
        }
        return route.fulfill({contentType:mime[path.extname(file)] || 'application/octet-stream',headers:{'Accept-Ranges':'bytes'},body:bytes});
      });
      await page.goto(process.env.QA_URL || 'http://preview.test/children.html', {waitUntil:'load'});
      const audio = page.locator('[data-audiobook="joy"] audio');
      await audio.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => document.querySelector('audio').readyState >= 2);
      const measurements = await page.evaluate(() => {
        const player = document.querySelector('[data-audiobook="joy"]');
        const a = player.querySelector('audio'), label = player.querySelector('p');
        return {duration:a.duration,preload:a.preload,gap:a.getBoundingClientRect().top-label.getBoundingClientRect().bottom,
          overflow:document.documentElement.scrollWidth>innerWidth,error:a.error?.code || null};
      });
      assert.ok(measurements.duration > 64 && measurements.duration < 67);
      assert.ok(measurements.gap >= 0 && measurements.gap <= 6);
      assert.equal(measurements.overflow,false);
      assert.equal(measurements.error,null);
      await audio.click({position:{x:22,y:24}});
      await page.waitForFunction(() => document.querySelector('audio').currentTime > 1 && !document.querySelector('audio').paused);
      await audio.evaluate(a => { a.pause(); a.currentTime = a.duration - 1; });
      await page.waitForFunction(() => !document.querySelector('audio').seeking);
      await audio.evaluate(a => a.play());
      await page.waitForFunction(() => document.querySelector('audio').ended);
      const signal = await page.evaluate(async () => {
        const bytes = await (await fetch(document.querySelector('audio').src)).arrayBuffer();
        const context = new OfflineAudioContext(1,1,44100);
        const decoded = await context.decodeAudioData(bytes);
        const channel = decoded.getChannelData(0);
        let energy = 0;
        for (const sample of channel) energy += sample * sample;
        return {duration:decoded.duration,channels:decoded.numberOfChannels,rms:Math.sqrt(energy/channel.length)};
      });
      assert.ok(signal.rms > .001, 'sample is unexpectedly silent');
      await page.screenshot({path:path.join(output,`${viewport.width}.png`)});
      results.push({viewport,...measurements,signal,playbackAdvanced:true,seekAndEnd:true});
      await page.close();
    }
    fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(results,null,2));
    console.log(JSON.stringify(results,null,2));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
