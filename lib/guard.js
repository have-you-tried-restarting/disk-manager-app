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
  if (exact.includes(p)) return true;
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
];

function pupReason(name) {
  const hit = PUP_RULES.find(([re]) => re.test(name || ''));
  return hit ? hit[1] : null;
}

// A process is worth a look if it runs from a folder anyone can write to and has no valid signature.
function suspicionReason(exePath, signatureStatus) {
  const p = (exePath || '').toLowerCase();
  if (!p) return null;
  const risky = /\\appdata\\local\\temp\\|\\downloads\\|\\users\\public\\|\\windows\\temp\\|\\\$recycle\.bin\\/.test(p);
  const userWritable = /\\users\\|\\programdata\\/.test(p);
  const unsigned = signatureStatus !== 'Valid';
  if (risky && unsigned) return 'Unsigned program running from a temporary or download folder';
  if (risky) return 'Running from a temporary or download folder';
  if (userWritable && unsigned) return 'Unsigned program running from a user folder';
  return null;
}

module.exports = { isProtected, pupReason, suspicionReason };
