const path = require('path');
const os = require('os');

// Folders the app must never send to the Recycle Bin, even if the user clicks it.
function isProtected(target) {
  const p = path.resolve(target).toLowerCase().replace(/[\\/]+$/, '');
  if (/^[a-z]:$/.test(p)) return true; // a whole drive
  const home = os.homedir().toLowerCase();
  const sysDrive = (process.env.SystemDrive || 'C:').toLowerCase();
  const exact = [
    `${sysDrive}\\users`, home, `${home}\\appdata`, `${home}\\appdata\\local`, `${home}\\appdata\\roaming`,
    `${home}\\appdata\\locallow`, `${home}\\desktop`, `${home}\\documents`, `${home}\\downloads`,
    `${sysDrive}\\programdata`, `${sysDrive}\\program files`, `${sysDrive}\\program files (x86)`,
  ];
  if (exact.includes(p) || /^[a-z]:\\(pagefile|hiberfil|swapfile)\.sys$/.test(p)) return true;
  const inside = [`${sysDrive}\\windows`, `${sysDrive}\\$recycle.bin`, `${sysDrive}\\system volume information`];
  return inside.some((root) => p === root || p.startsWith(root + '\\'));
}

// Names that commonly belong to bundleware, scareware "optimizers" and browser hijackers.
const PUP_RULES = [
  [/driver ?(booster|easy|updater|support|genius|reviver)/i, 'Driver updater: these often bundle extra software and are rarely needed'],
  [/(pc|system|registry|speed) ?(cleaner|optimi[sz]er|mechanic|booster|fix|up)/i, 'System "optimizer": usually unnecessary and often pushy'],
  [/advanced ?systemcare|iobit|reimage|restoro|segurazo|bytefence|totalav|pc ?app ?store|systweak|mypc/i, 'Known potentially unwanted program'],
  [/webadvisor|web ?companion|safe ?search|search ?(protect|bar|manager)|toolbar/i, 'Browser add-on that can change your search or homepage'],
  [/wave ?browser|onelaunch|shift ?browser|norton safe web|chromium ?(ext|plus)/i, 'Bundled browser often installed without asking'],
  [/mcafee ?security ?scan|avast ?(secure ?browser|cleanup)|avg ?(tuneup|secure ?browser)/i, 'Commonly bundled with other installers'],
  [/pc ?accelerate|driver ?(restore|fix|tonic|update)|slimcleaner|one ?safe ?pc|win ?tonic|clear ?browser|pc ?helpsoft/i, 'Known potentially unwanted program'],
  [/xmrig|nicehash|\bminer\b|nbminer|phoenixminer/i, 'Crypto miner: uses your PC to make money. Remove it if you did not set it up'],
  [/netsupport|anydesk|teamviewer|screenconnect|connectwise|rustdesk|ultraviewer|atera|splashtop|supremo|remote ?utilities/i, 'Remote control tool: fine if you use it, but scammers install these too'],
];

function pupReason(name) {
  const hit = PUP_RULES.find(([re]) => re.test(name || ''));
  return hit ? hit[1] : null;
}

module.exports = { isProtected, pupReason };
