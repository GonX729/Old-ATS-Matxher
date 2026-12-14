// node render.cjs [out.mp4]          -> renders index.html to a 1080x1920 30fps mp4
// node render.cjs --snap 1.5,6,10    -> PNG stills at those seconds
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const FPS = 30;
const args = process.argv.slice(2);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(__dirname, 'index.html'), { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 3000))]));
  console.log('fonts:', await page.evaluate(() => [...document.fonts].map(f => f.family + ' ' + f.status).join(', ')));
  const dur = await page.evaluate(() => window.DURATION);

  if (args[0] === '--snap') {
    for (const t of args[1].split(',').map(Number)) {
      await page.evaluate(t => window.seek(t), t);
      await page.screenshot({ path: path.join(__dirname, `snap-${t}.png`) });
    }
    await browser.close();
    return;
  }

  const out = args[0] || path.join(__dirname, 'ibm-internship-reel.mp4');
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    ...(require('fs').existsSync(path.join(__dirname, 'voiceover-amrut.mp3'))
      ? ['-i', path.join(__dirname, 'voiceover-amrut.mp3'), '-af', 'apad', '-t', String(dur), '-b:a', '192k']
      : ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-shortest']),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', out],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round(dur * FPS);
  for (let i = 0; i < n; i++) {
    await page.evaluate(t => window.seek(t), i / FPS);
    const buf = await page.screenshot({ type: 'png' });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 90 === 0) console.log(`frame ${i}/${n}`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  await browser.close();
  console.log('done:', out);
})();
