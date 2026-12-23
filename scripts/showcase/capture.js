// Records the README showcase: opens the app with fake data (demo-preload.js), steps through each page and saves PNG frames.
// Run: npx electron scripts/showcase/capture.js   then   node scripts/showcase/make-gif.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, 'frames');
const W = 1280, H = 800;

// Frames the app like a screenshot on a soft backdrop, the same way the Claude Usage Pet showcase does.
const FRAME_CSS = `
  html { background: #56627a !important; height: 100%; }
  body { margin: 26px !important; height: calc(100vh - 52px) !important; border-radius: 12px; overflow: hidden !important;
    box-shadow: 0 18px 50px rgba(0,0,0,.45), 0 0 0 1px rgba(255,255,255,.06); }
  * { transition: none !important; animation: none !important; caret-color: transparent; }`;

const steps = [
  ['overview', "go('overview')"],
  ['storage', "go('storage'); await startScan('C:')"],
  ['storage-folder', "await showDir('C:\\\\Users\\\\alex')"],
  ['processes', "go('processes'); await refreshProcs(); expanded.add('chrome'); renderProcs()"],
  ['system-cpu', "go('system'); document.querySelector('#sy-tabs [data-tab=cpu]').click()"],
  ['system-memory', "document.querySelector('#sy-tabs [data-tab=memory]').click()"],
  ['system-graphics', "document.querySelector('#sy-tabs [data-tab=graphics]').click(); liveBusy = false; await liveTick()"],
  ['system-drives', "document.querySelector('#sy-tabs [data-tab=drives]').click()"],
  ['security', "go('security'); await new Promise((r) => setTimeout(r, 400))"],
  ['security-programs', "document.querySelector('#sec-tabs [data-pane=programs]').click()"],
  ['security-watch', "document.querySelector('#sec-tabs [data-pane=watch]').click()"],
  ['privacy', "document.querySelector('[data-privacy]').click()"],
];

app.whenReady().then(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const win = new BrowserWindow({
    width: W, height: H, useContentSize: true, frame: false, show: false, backgroundColor: '#56627a',
    // Offscreen rendering gives an exact 1280x800 page at 1x scale, whatever the monitor's scaling is.
    webPreferences: { preload: path.join(__dirname, 'demo-preload.js'), contextIsolation: true, sandbox: false, offscreen: true, zoomFactor: 1 },
  });
  await win.loadFile(path.join(__dirname, '..', '..', 'src', 'index.html'));
  await win.webContents.insertCSS(FRAME_CSS);
  console.log('page size', await win.webContents.executeJavaScript('innerWidth + "x" + innerHeight + " hidden=" + document.hidden'));
  const run = (code) => win.webContents.executeJavaScript(`(async () => { ${code} })()`);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Fill the live graphs with two minutes of fake history so they don't start empty.
  await wait(800);
  await run('for (let i = 0; i < 60; i++) { liveBusy = false; await liveTick(); }');

  for (const [name, code] of steps) {
    await run(code);
    await wait(700);
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT, `${String(steps.findIndex((s) => s[0] === name)).padStart(2, '0')}-${name}.png`), img.toPNG());
    console.log('captured', name);
  }
  app.quit();
});
