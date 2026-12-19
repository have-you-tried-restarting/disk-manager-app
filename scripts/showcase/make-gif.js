// Turns the captured frames into docs/showcase.gif with ffmpeg (must be on PATH).
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const frames = path.join(__dirname, 'frames');
const out = path.join(__dirname, '..', '..', 'docs', 'showcase.gif');
const HOLD = 2.2; // seconds per page
const WIDTH = 960;

const files = fs.readdirSync(frames).filter((f) => f.endsWith('.png')).sort();
if (!files.length) throw new Error('No frames. Run capture.js first.');
// The concat demuxer needs the last file listed twice for its duration to count.
const list = files.map((f) => `file '${path.join(frames, f).replace(/\\/g, '/')}'\nduration ${HOLD}`).join('\n') + `\nfile '${path.join(frames, files.at(-1)).replace(/\\/g, '/')}'\n`;
const listFile = path.join(frames, 'list.txt');
fs.writeFileSync(listFile, list);
fs.mkdirSync(path.dirname(out), { recursive: true });

execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', listFile,
  '-vf', `fps=10,scale=${WIDTH}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=192:stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle`,
  '-loop', '0', out], { stdio: 'inherit' });
console.log(`${out} (${(fs.statSync(out).size / 1024 / 1024).toFixed(1)} MB, ${files.length} pages)`);
