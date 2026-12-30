const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const DATASET_JS = path.join(ROOT, 'data', 'dataset.js');
const OUT_FILE = path.join(ROOT, 'data', 'extra_runs.json');

const QUERIES = [
  '萨卡兹肉鸽 N18 蓝图测绘 分队 245 通关',
  '萨卡兹肉鸽 N18 拟态学者 分队 245 通关',
  '萨卡兹肉鸽 N18 点刺成锭 分队 全程 通关',
  '萨卡兹肉鸽 N18 魂灵护送 分队 全程 通关',
  '萨卡兹肉鸽 N18 远程战术 分队 245 通关',
  '萨卡兹肉鸽 N18 突击战术 分队 全程 通关',
  '萨卡兹肉鸽 N18 24结局 连打 分队 通关',
  '萨卡兹肉鸽 N18 235结局 连打 通关',
  '萨卡兹的无终奇语 N18 死仇 分队 通关',
  '萨卡兹的无终奇语 N18 美愿 运营 思路 通关',
];

const SOLO_RE = /单人|單人|全程单|一人通关|独狼|\bsolo\b/i;
const OTHER_THEME_RE = /界园|萨米|水月|傀影|黑流/i;

const BAND_PATTERNS = [
  ['蓝图测绘分队', /蓝图测绘|蓝图/],
  ['点刺成锭分队', /点刺成锭|点刺/],
  ['拟态学者分队', /拟态学者|拟态/],
  ['魂灵护送分队', /魂灵护送|魂灵/],
  ['远程战术分队', /远程战术|远程|狙医/],
  ['突击战术分队', /突击战术|突击|近锋/],
  ['堡垒战术分队', /堡垒战术|堡垒|重辅/],
  ['破坏战术分队', /破坏战术|破坏|术特/],
  ['博闻广记分队', /博闻广记|博闻/],
  ['高规格分队', /高规格/],
];

const OP_ALIASES = {
  'EW': '维什戴尔',
  'ew': '维什戴尔',
  '益达': '维什戴尔',
  '异德': '缄默德克萨斯',
  '奶羊': '纯烬艾雅法拉',
  '异拉': '荒芜拉普兰德',
  'logos': '逻各斯',
  'Logos': '逻各斯',
  '叔叔': '玛恩纳',
  '凯尔希': '凯尔希',
  '伊内丝': '伊内丝',
  '酒神': '酒神',
  '令': '令',
  '电弧': '电弧',
  '望': '望',
  '新约能天使': '新约能天使',
  '阿米娅': '阿米娅',
  '锡人': '锡人',
  '古米': '古米',
  '黍': '黍',
  '克莱门莎': '克莱门莎',
  '结城理': '结城理',
};

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function stripTags(str) {
  return String(str || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function parseDuration(str) {
  const parts = String(str || '').trim().split(':').map(n => parseInt(n, 10));
  if (!parts.length || parts.some(n => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0];
}

function fmtDuration(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = n => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
}

function fmtDate(unixSec) {
  if (!unixSec) return '';
  const d = new Date(unixSec * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function fmtPlay(n) {
  const num = Number(n || 0);
  if (num >= 10000) return `${(num / 10000).toFixed(1)}萬`;
  return String(num);
}

function parseCombo(title, desc) {
  const hay = `${title} ${desc}`;
  if (/245\s*(?:结局|连打)|2\+4\+5|2\s*4\s*5\s*连打/.test(hay)) return '245';
  if (/235\s*(?:结局|连打)|2\+3\+5/.test(hay)) return '235';
  if (/135\s*(?:结局|连打)|1\+3\+5/.test(hay)) return '135';
  if (/(?:^|[^\d])24\s*(?:结局|连打)|2\+4(?:结局|连打)/.test(hay)) return '24';
  return '';
}

function parseDifficulty(title, desc) {
  const hay = `${title} ${desc}`;
  const m = hay.match(/[Nn]\s*(1[0-8])|(1[0-8])\s*难度/);
  if (m) return parseInt(m[1] || m[2], 10);
  return null;
}

function parseBand(title, desc) {
  const hay = `${title} ${desc}`;
  for (const [label, re] of BAND_PATTERNS) {
    if (re.test(hay)) return label;
  }
  return '';
}

function extractOperators(text, opNames) {
  const found = new Set();
  for (const [alias, target] of Object.entries(OP_ALIASES)) {
    if (text.includes(alias)) found.add(target);
  }
  for (const name of opNames) {
    if (name.length >= 2 && text.includes(name)) found.add(name);
  }
  return [...found].slice(0, 12);
}

async function main() {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(DATASET_JS, 'utf8'), sandbox);
  const existing = sandbox.window.CEOBE_DATASET;
  const existingBvs = new Set(
    (existing.runs || []).filter(r => r.source !== 'bilibili').map(r => r.bv).filter(Boolean)
  );
  const opNames = Object.keys(existing.operators || {}).sort((a, b) => b.length - a.length);

  console.log(`Loaded ${existingBvs.size} existing run BVs and ${opNames.length} operators.`);

  const candidates = new Map();
  let okQueries = 0;

  // Preserve existing non-solo, Sarkaz-only entries in extra_runs.json
  if (fs.existsSync(OUT_FILE)) {
    try {
      const prev = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));
      for (const item of prev) {
        if (!item || !item.bv) continue;
        if (existingBvs.has(item.bv)) continue;
        if (SOLO_RE.test(item.title || '')) continue;
        if (OTHER_THEME_RE.test(item.title || '')) continue;
        candidates.set(item.bv, item);
      }
      console.log(`Preserved ${candidates.size} non-solo Sarkaz runs from previous extra_runs.json.`);
    } catch {}
  }

  for (const q of QUERIES) {
    const url = `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(q)}&page=1&page_size=20&order=totalrank`;
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Referer': 'https://www.bilibili.com/',
        },
      });
      if (!res.ok) {
        console.warn(`Query failed (${res.status}): ${q}`);
        await sleep(500);
        continue;
      }
      const json = await res.json();
      if (json.code !== 0 || !json.data || !Array.isArray(json.data.result)) {
        console.warn(`Query non-zero code (${json.code}): ${q}`);
        await sleep(500);
        continue;
      }
      okQueries++;
      let added = 0;
      for (const item of json.data.result) {
        const bv = String(item.bvid || '').trim();
        if (!/^BV[0-9A-Za-z]+$/.test(bv)) continue;
        if (existingBvs.has(bv) || candidates.has(bv)) continue;

        const title = stripTags(item.title);
        const desc = stripTags(item.description || '').replace(/\s+/g, ' ');
        const durationSec = parseDuration(item.duration);
        if (durationSec < 1200) continue; // require >= 20 min full-run video
        if (SOLO_RE.test(title)) continue; // exclude solo roguelike videos
        if (OTHER_THEME_RE.test(title)) continue; // Sarkaz only
        if (!/萨卡兹|无终奇语|245|235|135|24结局|肉鸽|蓝图|拟态|点刺|死仇|美愿/.test(title)) continue;
        // Avoid non-Arknights false positives
        if (/原神|崩坏|星穹|绝区零|鸣潮/.test(title)) continue;

        const band = parseBand(title, desc);
        const combo = parseCombo(title, desc);
        const difficulty = parseDifficulty(title, desc);
        const operators = extractOperators(`${title} ${desc}`, opNames);
        const playCount = Number(item.play || 0);
        const descSnippet = desc.length > 220 ? desc.slice(0, 220) + '…' : desc;
        const contextParts = [
          `片長 ${fmtDuration(durationSec)}`,
          `播放 ${fmtPlay(playCount)}`,
        ];
        if (descSnippet) contextParts.push(`簡介：${descSnippet}`);

        candidates.set(bv, {
          bv,
          part: 1,
          title,
          player: stripTags(item.author || ''),
          date: fmtDate(item.pubdate),
          band,
          difficulty,
          combo,
          operators,
          durationSec,
          playCount,
          context: contextParts.join(' ｜ '),
          url: `https://www.bilibili.com/video/${bv}/?p=1`,
          source: 'bilibili',
        });
        added++;
      }
      console.log(`[OK] "${q}" -> +${added} candidates (total unique: ${candidates.size})`);
    } catch (err) {
      console.warn(`Query error "${q}":`, err.message);
    }
    await sleep(500);
  }

  const ranked = [...candidates.values()].sort((a, b) => {
    const sa = (a.combo ? 2 : 0) + (a.band ? 1 : 0) + Math.log10((a.playCount || 0) + 10);
    const sb = (b.combo ? 2 : 0) + (b.band ? 1 : 0) + Math.log10((b.playCount || 0) + 10);
    return sb - sa;
  });

  const kept = ranked.slice(0, 60);
  fs.writeFileSync(OUT_FILE, JSON.stringify(kept, null, 2), 'utf8');
  console.log(`\nDone! ${okQueries}/${QUERIES.length} queries succeeded.`);
  console.log(`Saved ${kept.length} new Bilibili Sarkaz full-run videos to ${OUT_FILE}`);
  const comboDist = {};
  for (const r of kept) comboDist[r.combo || 'other'] = (comboDist[r.combo || 'other'] || 0) + 1;
  console.log('Combo distribution:', comboDist);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
