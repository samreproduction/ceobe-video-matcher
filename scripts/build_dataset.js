const fs = require('fs');
const path = require('path');

const SRC = process.argv[2] || process.env.CEOBE_DATA_DIR || 'E:/Ceobe-Bento-v0.36.0-TW/data';
const OUT_DIR = path.join(__dirname, '..', 'data');

function loadJson(rel) {
  let raw = fs.readFileSync(path.join(SRC, rel), 'utf8');
  if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
  return JSON.parse(raw);
}

// 1. Build Operator Dictionary (453 operators)
const actors = loadJson('advisor/actors.json');
const samiOps = loadJson('sami/operators.json');
const samiOpMap = new Map(samiOps.map(o => [o.name, o]));

const operators = {};
for (const a of actors) {
  const so = samiOpMap.get(a.name) || {};
  operators[a.name] = {
    name: a.name,
    job: so.job || '',
    stars: so.stars || 0,
    branch: a.branch || so.branch || '',
    ground: Boolean(a.ground),
    tags: a.tags || [],
    skills: (a.skills || []).map((s, idx) => ({
      name: s.name,
      slot: idx + 1,
    })),
  };
}

// 2. Build Stages Dictionary across 4 themes
const THEMES = [
  { id: 'sarkaz', label: '薩卡茲', short: 'Sarkaz', file: 'sarkaz/stages.json' },
  { id: 'sami', label: '薩米', short: 'Sami', file: 'sami/stages.json' },
  { id: 'sui', label: '界園', short: 'Sui', file: 'sui/stages.json' },
  { id: 'blackflow', label: '黑流', short: 'Blackflow', file: 'stages.json' },
];

const stages = [];
const stageById = new Map();
const stageByThemeName = new Map();

for (const th of THEMES) {
  const list = loadJson(th.file);
  for (const s of list) {
    const enemies = (s.enemies || [])
      .map(e => ({
        id: e.id || '',
        name: e.name || '',
        count: e.max ?? e.count ?? e.min ?? 0,
      }))
      .filter(e => e.name);

    const rec = {
      id: s.id,
      theme: th.id,
      themeLabel: th.label,
      name: s.name,
      code: s.code || '',
      kind: s.kind || '普通',
      variant: s.variant || '',
      floors: s.floors || [],
      enemies: enemies.slice(0, 12),
      enemyIds: [...new Set(enemies.map(e => e.id).filter(Boolean))],
      enemyNames: [...new Set(enemies.map(e => e.name))],
      videoCount: 0,
    };
    stages.push(rec);
    stageById.set(s.id, rec);
    const key = `${th.id}:${s.name}`;
    if (!stageByThemeName.has(key)) stageByThemeName.set(key, []);
    stageByThemeName.get(key).push(rec);
  }
}

function findStage(theme, idOrName, hintKind) {
  if (idOrName && stageById.has(idOrName)) return stageById.get(idOrName);
  const candidates = stageByThemeName.get(`${theme}:${idOrName}`) || [];
  if (candidates.length === 1) return candidates[0];
  if (candidates.length > 1 && hintKind) {
    const hit = candidates.find(c => c.kind.includes(hintKind) || (c.variant && c.variant.includes(hintKind)));
    if (hit) return hit;
  }
  return candidates[0] || null;
}

function cleanBiliUrl(bv, part, t) {
  if (!bv) return '';
  const p = part && part > 1 ? `?p=${part}` : '?p=1';
  const ts = typeof t === 'number' && t > 0 ? `&t=${Math.floor(t)}` : '';
  return `https://www.bilibili.com/video/${bv}/${p}${ts}`;
}

const videos = [];
let seq = 1;

// Helper to ensure referenced operator exists in lookup (even if rare/temp)
function normCrewMember(name, skill, skillName, module) {
  const n = (name || '').trim();
  if (!n) return null;
  let sk = null;
  if (typeof skill === 'number' && skill >= 1 && skill <= 3) sk = skill;
  if (!sk && skillName && operators[n]) {
    const found = operators[n].skills.find(s => s.name === skillName);
    if (found) sk = found.slot;
  }
  return {
    name: n,
    skill: sk,
    skillName: skillName || '',
    module: module || '',
  };
}

// 3a. Sarkaz Community (80 curated videos)
const sarkazComm = loadJson('sarkaz/community.json');
for (const v of sarkazComm) {
  const st = findStage('sarkaz', v.id, v.variant) || findStage('sarkaz', v.stage, v.variant);
  const team = (v.team || [])
    .map(m => normCrewMember(m.name, m.number, m.move, m.module))
    .filter(Boolean);
  const points = (v.points || []).map(p => ({
    t: Math.round((p.t || 0) * 10) / 10,
    note: p.note || '',
  }));
  const firstT = points.length ? points[0].t : 0;
  videos.push({
    uid: `sk_c_${seq++}`,
    theme: 'sarkaz',
    themeLabel: '薩卡茲',
    sourceType: 'curated',
    sourceLabel: '精校攻略',
    stageId: st ? st.id : (v.id || ''),
    stageName: st ? st.name : (v.stage || ''),
    stageKind: v.variant || (st ? st.kind : '普通'),
    bv: v.bv || '',
    part: v.part || 1,
    startTime: 0,
    firstPointTime: firstT,
    duration: v.duration ? Math.round(v.duration) : 0,
    title: v.title || `${v.stage || ''} 攻略`,
    author: v.publisher || '',
    date: v.date || '',
    difficulty: v.difficulty ?? null,
    url: cleanBiliUrl(v.bv, v.part, 0),
    team,
    takeaway: v.take || '',
    limit: [v.context, v.limit].filter(Boolean).join(' ｜ '),
    points,
  });
  if (st) st.videoCount++;
}

// 3b. Sarkaz Replays (176 videos -> 927 fights with rosters)
const sarkazReplays = loadJson('sarkaz/replays.json');
for (const v of (sarkazReplays.videos || [])) {
  for (const f of (v.fights || [])) {
    if (!f.roster || f.roster.length === 0) continue;
    const st = findStage('sarkaz', f.stage);
    const seen = new Set();
    const team = [];
    for (const rawName of f.roster) {
      const m = normCrewMember(rawName, null, '', '');
      if (m && !seen.has(m.name)) {
        seen.add(m.name);
        team.push(m);
      }
    }
    if (!team.length) continue;
    const startT = Math.max(0, Math.floor(f.from || 0));
    const endT = Math.max(startT, Math.floor(f.to || startT));
    const points = (f.notes || []).map(noteText => {
      const match = String(noteText).match(/^(\d+(?:\.\d+)?)\s*秒/);
      return {
        t: match ? Math.round(parseFloat(match[1]) * 10) / 10 : startT,
        note: String(noteText),
      };
    });
    videos.push({
      uid: `sk_r_${seq++}`,
      theme: 'sarkaz',
      themeLabel: '薩卡茲',
      sourceType: 'replay',
      sourceLabel: '實戰覆盤',
      stageId: st ? st.id : '',
      stageName: f.stage || (st ? st.name : ''),
      stageKind: st ? st.kind : '普通',
      bv: v.bv || '',
      part: v.part || 1,
      startTime: startT,
      firstPointTime: points.length ? points[0].t : startT,
      duration: Math.max(0, endT - startT),
      title: v.title || `${f.stage} 實戰覆盤`,
      author: v.player || '',
      date: v.date || '',
      difficulty: v.difficulty ?? null,
      band: v.band || '',
      url: cleanBiliUrl(v.bv, v.part, startT),
      team,
      takeaway: f.notes && f.notes.length ? f.notes[0] : '',
      limit: [v.band ? `分隊：${v.band}` : '', v.restrictions || ''].filter(Boolean).join(' ｜ '),
      points,
    });
    if (st) st.videoCount++;
  }
}

// 3c. Sami Community (117 curated videos)
const samiComm = loadJson('sami/community.json');
for (const v of samiComm) {
  const st = findStage('sami', v.stage) || findStage('sami', v.name);
  const team = (v.team || [])
    .map(m => normCrewMember(m.name, m.skill, '', m.module))
    .filter(Boolean);
  const rev = v.review || {};
  const points = (rev.steps || []).map(p => ({
    t: Math.round((p.at || 0) * 10) / 10,
    note: p.text || '',
  }));
  videos.push({
    uid: `sm_c_${seq++}`,
    theme: 'sami',
    themeLabel: '薩米',
    sourceType: 'curated',
    sourceLabel: '精校攻略',
    stageId: st ? st.id : (v.stage || ''),
    stageName: st ? st.name : (v.name || ''),
    stageKind: st ? st.kind : '普通',
    bv: v.bv || '',
    part: 1,
    startTime: 0,
    firstPointTime: points.length ? points[0].t : 0,
    duration: rev.duration ? Math.round(rev.duration) : 0,
    title: rev.title || `${v.name || ''} 攻略`,
    author: v.author || '',
    date: v.date || '',
    difficulty: null,
    url: cleanBiliUrl(v.bv, 1, 0),
    team,
    takeaway: rev.lesson || '',
    limit: [v.conditions || '', rev.condition || ''].filter(Boolean).join(' ｜ '),
    points,
  });
  if (st) st.videoCount++;
}

// 3d. Sami Boss Cases (30 cases)
const samiBoss = loadJson('sami/boss-cases.json');
for (const v of samiBoss) {
  const st = findStage('sami', v.stage, '首领');
  const seen = new Set();
  const team = [];
  for (const rawName of (v.seen || [])) {
    const m = normCrewMember(rawName, null, '', '');
    if (m && !seen.has(m.name)) {
      seen.add(m.name);
      team.push(m);
    }
  }
  const startT = Math.max(0, Math.floor(v.open || 0));
  const endT = Math.max(startT, Math.floor(v.finish || startT));
  const points = (v.steps || []).map(p => ({
    t: Math.round((p.at || startT) * 10) / 10,
    note: p.note || '',
  }));
  videos.push({
    uid: `sm_b_${seq++}`,
    theme: 'sami',
    themeLabel: '薩米',
    sourceType: 'boss',
    sourceLabel: '首領案例',
    stageId: st ? st.id : '',
    stageName: v.stage || (st ? st.name : ''),
    stageKind: st ? st.kind : '首领',
    bv: v.bv || '',
    part: v.part || 1,
    startTime: startT,
    firstPointTime: points.length ? points[0].t : startT,
    duration: Math.max(0, endT - startT),
    title: `${v.stage} 首領實戰案例`,
    author: '',
    date: '',
    difficulty: null,
    url: cleanBiliUrl(v.bv, v.part || 1, startT),
    team,
    takeaway: v.tip || '',
    limit: '',
    points,
  });
  if (st) st.videoCount++;
}

// 3e. Sui Guides (30 videos)
const suiGuides = loadJson('sui/guides.json');
for (const v of suiGuides) {
  const st = findStage('sui', v.Map, v.Emergency ? '紧急' : '') || findStage('sui', v.Name, v.Emergency ? '紧急' : '');
  const team = (v.Crew || [])
    .map(m => normCrewMember(m.Name, m.Number, m.Skill, m.Module))
    .filter(Boolean);
  const study = (v.Study && v.Study[0]) || {};
  const points = (study.Points || []).map(p => ({
    t: Math.round((p.At || 0) * 10) / 10,
    note: p.Observation || '',
  }));
  videos.push({
    uid: `su_c_${seq++}`,
    theme: 'sui',
    themeLabel: '界園',
    sourceType: 'curated',
    sourceLabel: '精校攻略',
    stageId: st ? st.id : (v.Map || ''),
    stageName: st ? st.name : (v.Name || ''),
    stageKind: v.Emergency ? '紧急' : (st ? st.kind : '普通'),
    bv: v.Bv || '',
    part: study.Part || 1,
    startTime: 0,
    firstPointTime: points.length ? points[0].t : 0,
    duration: 0,
    title: `${v.Name || ''}${v.Emergency ? '（緊急）' : ''} 攻略`,
    author: v.Credit || '',
    date: v.Date || '',
    difficulty: v.Level ?? null,
    url: cleanBiliUrl(v.Bv, study.Part || 1, 0),
    team,
    takeaway: study.Action || '',
    limit: [v.Warn || '', study.Conditions || ''].filter(Boolean).join(' ｜ '),
    points,
  });
  if (st) st.videoCount++;
}

// 3f. Blackflow References (31 videos)
const bfRefs = loadJson('advisor/references.json');
for (const v of bfRefs) {
  const st = findStage('blackflow', v.stage);
  const team = (v.crew || [])
    .map(m => normCrewMember(m.name, m.skill, m.ability, m.module))
    .filter(Boolean);
  videos.push({
    uid: `bf_c_${seq++}`,
    theme: 'blackflow',
    themeLabel: '黑流',
    sourceType: 'curated',
    sourceLabel: '精校攻略',
    stageId: st ? st.id : (v.stage || ''),
    stageName: st ? st.name : (v.stage || ''),
    stageKind: st ? st.kind : '普通',
    bv: v.bv || '',
    part: 1,
    startTime: 0,
    firstPointTime: 0,
    duration: 0,
    title: `${st ? st.name : v.stage} 參考陣容攻略`,
    author: v.author || '',
    date: '',
    difficulty: v.difficulty ?? null,
    url: cleanBiliUrl(v.bv, 1, 0),
    team,
    takeaway: '',
    limit: v.condition || '',
    points: [],
  });
  if (st) st.videoCount++;
}

// Exclude solo roguelike challenge videos — keep normal full-squad runs only
const SOLO_TITLE_RE = /单人|單人|全程单|一人通关|独狼|\bsolo\b/i;

// Remove solo roguelike challenge videos from videos list as well
const filteredVideos = videos.filter(v => !SOLO_TITLE_RE.test(v.title || ''));
const removedSoloVideos = videos.length - filteredVideos.length;
videos.length = 0;
videos.push(...filteredVideos);
if (removedSoloVideos > 0) console.log('Removed solo challenge videos from videos list:', removedSoloVideos);

// Filter operators to those present in videos OR all 453 (keep all 453 so user can search any operator!)
const opUsageCount = {};
for (const v of videos) {
  for (const m of v.team) {
    opUsageCount[m.name] = (opUsageCount[m.name] || 0) + 1;
  }
}
for (const name of Object.keys(opUsageCount)) {
  if (!operators[name]) {
    operators[name] = { name, job: '', stars: 0, branch: '', ground: false, tags: [], skills: [] };
  }
  operators[name].count = opUsageCount[name];
}
for (const op of Object.values(operators)) {
  if (!op.count) op.count = 0;
}

// 4. Build Route & Macro Learning Dataset
function parseEndingCombo(title) {
  const t = String(title || '');
  const m = t.match(/([1-5]{2,4})\s*(?:结局|连打)/);
  if (m) return m[1];
  const m2 = t.match(/([1-5])\s*[+＋]\s*([1-5])(?:\s*[+＋]\s*([1-5]))?(?:\s*[+＋]\s*([1-5]))?\s*(?:结局|连打)/);
  if (m2) return [m2[1], m2[2], m2[3], m2[4]].filter(Boolean).join('');
  return '';
}

function detectArchetype(band, title, context) {
  const hayBandTitle = `${band || ''} ${title || ''}`;
  const hayAll = `${title || ''} ${context || ''}`;
  if (/拟态/.test(hayBandTitle) && /无相遇/.test(hayAll)) return 'mimic_no_encounter';
  return '';
}

const DEC_LABELS = {
  free: '免費刷新',
  paid: '付費刷新',
  vertical: '縱向開路',
  cancel: '取消止損',
  delayed: '延後處理',
  open: '揭曉開格',
  relief: '負荷減壓',
  inspiration: '靈感運用',
  event: '事件抉擇',
  truth: '真相/思維',
  improve: '印象加深',
  discard: '捨棄思緒',
  mix: '思緒合成',
  composite: '複合操作',
  bound: '負荷臨界',
  arrival: '進層選擇',
  bearers: '負荷變動',
  bearer: '負荷變動',
  store: '商店決策',
  boundary: '邊界節點',
  blocked: '路徑受阻',
  refresh: '刷新',
};

const TRUTH_TYPES = new Set([
  'truth', 'mix', 'improve', 'discard', 'inspiration',
  'relief', 'composite', 'bound', 'bearers', 'bearer',
]);
const TRUTH_RE = /去伪|存真|合成|解读|负荷|亡佚|断章|印象|舍弃|构想|阻滞/;

// Extract official synthesis recipes from sarkaz/environment.json
const sarkazEnv = loadJson('sarkaz/environment.json');
const seenMix = new Set();
const specialMixes = [];
for (const m of (sarkazEnv.mix || [])) {
  if (!m || !m.a || !m.b || !m.reward) continue;
  const key = `${m.a}|${m.b}|${m.reward}`;
  if (seenMix.has(key)) continue;
  seenMix.add(key);
  specialMixes.push({ a: m.a, b: m.b, reward: m.reward });
}

const synthesisGuide = {
  specialMixes,
  generalRules: [
    '遺願 + 遺願 → 100% 收藏品（二選一，中後期補核心藏品主管道）',
    '靈感 + 靈感 → 100% 護盾（血量危急／進連戰前補容錯）',
    '構想 + 構想 → 100% 希望（高難極奢侈，除非急缺核心希望否則不對合）',
    '異類混搭（如 遺願 + 靈感）→ 各 50% 機率產出對應類型',
    '稀有度星級總和：< 4✦ 尋常 ｜ 4–5✦ 高級 ｜ 6✦+ 稀有（注意二星池亦含枯木新枝等神物）',
  ],
};

const runs = [];
for (const v of (sarkazReplays.videos || [])) {
  const combo = parseEndingCombo(v.title);
  const decisions = (v.decisions || []).map(d => ({
    t: Math.round((d.t || 0) * 10) / 10,
    type: d.type || 'event',
    typeLabel: DEC_LABELS[d.type] || d.type || '決策',
    notes: d.notes || '',
    before: Array.isArray(d.before) ? d.before : [],
    after: Array.isArray(d.after) ? d.after : [],
  }));
  const actions = (v.actions || []).map(a => ({
    t: Math.round((a.t || 0) * 10) / 10,
    name: a.name || '',
    action: a.action || 'recruit',
    zone: typeof a.zone === 'number' ? a.zone : 0,
  }));
  const fightSummaries = (v.fights || []).map(f => ({
    stage: f.stage || '',
    from: Math.floor(f.from || 0),
    to: Math.floor(f.to || 0),
    rosterCount: Array.isArray(f.roster) ? f.roster.length : 0,
    roster: Array.isArray(f.roster) ? f.roster.slice(0, 14) : [],
    note: Array.isArray(f.notes) && f.notes.length ? String(f.notes[0]) : '',
  }));

  // Collect all unique operators appearing in actions or fights
  const opSet = new Set();
  for (const a of actions) if (a.name) opSet.add(a.name);
  for (const f of fightSummaries) for (const n of f.roster) if (n) opSet.add(n);

  // Skip solo roguelike challenge videos
  if (SOLO_TITLE_RE.test(v.title || '')) continue;
  // Skip completely empty videos with no decisions, no actions, no fights
  if (!decisions.length && !actions.length && !fightSummaries.length) continue;

  const truthDecisionsCount = decisions.filter(
    d => TRUTH_TYPES.has(d.type) || TRUTH_RE.test(d.notes || '')
  ).length;

  runs.push({
    id: v.key || `run_${v.bv}_${v.part || 1}`,
    theme: 'sarkaz',
    themeLabel: '薩卡茲',
    bv: v.bv || '',
    part: v.part || 1,
    url: cleanBiliUrl(v.bv, v.part || 1, 0),
    title: v.title || '',
    player: v.player || '',
    date: v.date || '',
    band: v.band || '',
    archetype: detectArchetype(v.band, v.title, v.context),
    difficulty: v.difficulty ?? null,
    combo, // e.g. '245', '24', '235', '135', ''
    context: v.context || '',
    pathSummary: v.path || '',
    draftSummary: v.draft || '',
    restrictions: v.restrictions || '',
    decisions,
    truthDecisionsCount,
    actions,
    fights: fightSummaries,
    operators: [...opSet],
  });
}

// Merge extra Bilibili full-run Sarkaz videos if present
let extraRunsCount = 0;
const extraRunsPath = path.join(OUT_DIR, 'extra_runs.json');
if (fs.existsSync(extraRunsPath)) {
  const existingRunBvs = new Set(runs.map(r => r.bv).filter(Boolean));
  const extraRuns = JSON.parse(fs.readFileSync(extraRunsPath, 'utf8'));
  for (const r of extraRuns) {
    if (!r || !r.bv || existingRunBvs.has(r.bv)) continue;
    if (SOLO_TITLE_RE.test(r.title || '')) continue;
    existingRunBvs.add(r.bv);
    runs.push({
      id: `bili_${r.bv}`,
      theme: 'sarkaz',
      themeLabel: '薩卡茲',
      source: 'bilibili',
      bv: r.bv,
      part: r.part || 1,
      url: r.url || cleanBiliUrl(r.bv, r.part || 1, 0),
      title: r.title || '',
      player: r.player || '',
      date: r.date || '',
      band: r.band || '',
      archetype: r.archetype || detectArchetype(r.band, r.title, r.context),
      difficulty: r.difficulty ?? null,
      combo: r.combo || parseEndingCombo(r.title),
      context: r.context || '',
      pathSummary: '',
      draftSummary: '',
      restrictions: '',
      durationSec: r.durationSec || 0,
      playCount: r.playCount || 0,
      decisions: [],
      truthDecisionsCount: 0,
      actions: [],
      fights: [],
      operators: Array.isArray(r.operators) ? r.operators : [],
    });
    extraRunsCount++;
  }
}

// Sami decision rule cards + Sui visit clips
const macroCards = [];
const samiDec = loadJson('sami/decisions.json');
for (const c of (samiDec.cards || [])) {
  macroCards.push({
    id: `sm_card_${c.id}`,
    theme: 'sami',
    themeLabel: '薩米',
    kind: c.topic || '路線',
    title: c.title || '',
    when: c.when || '',
    observation: c.observation || '',
    rule: c.rule || '',
    limit: c.limit || '',
    difficulty: samiDec.difficulty || 15,
    clips: (c.clips || []).map(cl => ({
      bv: cl.bv || '',
      part: cl.part || 1,
      at: Math.floor(cl.at || 0),
      author: cl.author || '',
      url: cleanBiliUrl(cl.bv, cl.part || 1, cl.at || 0),
    })),
  });
}

const suiVisits = loadJson('sui/visits.json');
for (const cl of (suiVisits.Clips || [])) {
  const times = Array.isArray(cl.Times) ? cl.Times : [];
  const firstT = times.length ? Math.floor(times[0]) : 0;
  macroCards.push({
    id: `su_clip_${cl.No}`,
    theme: 'sui',
    themeLabel: '界園',
    kind: cl.Kind || '運營',
    title: cl.Title || '',
    when: times.length ? `時間點：${times.map(t => Math.floor(t) + 's').join(' / ')}` : '',
    observation: cl.Seen || '',
    rule: cl.Use || '',
    limit: cl.Limit || '',
    difficulty: cl.Level || null,
    clips: cl.Bv ? [{
      bv: cl.Bv,
      part: 1,
      at: firstT,
      author: suiVisits.Author || '',
      url: cleanBiliUrl(cl.Bv, 1, firstT),
    }] : [],
  });
}

const dataset = {
  meta: {
    generatedAt: new Date().toISOString(),
    source: 'Ceobe-Bento-v0.36.0-TW (videos, stages, lineups & route decisions)',
    themes: THEMES.map(t => ({
      id: t.id,
      label: t.label,
      short: t.short,
      stageCount: stages.filter(s => s.theme === t.id).length,
      videoCount: videos.filter(v => v.theme === t.id).length,
    })),
    totalVideos: videos.length,
    totalStages: stages.length,
    totalOperators: Object.keys(operators).length,
    totalRuns: runs.length,
    extraRunsCount,
    totalDecisions: runs.reduce((acc, r) => acc + r.decisions.length, 0),
    totalActions: runs.reduce((acc, r) => acc + r.actions.length, 0),
    totalMacroCards: macroCards.length,
  },
  operators,
  stages,
  videos,
  runs,
  macroCards,
  synthesisGuide,
};

fs.mkdirSync(OUT_DIR, { recursive: true });
const jsonPath = path.join(OUT_DIR, 'dataset.json');
const jsPath = path.join(OUT_DIR, 'dataset.js');
const jsonStr = JSON.stringify(dataset);
fs.writeFileSync(jsonPath, jsonStr, 'utf8');
fs.writeFileSync(jsPath, 'window.CEOBE_DATASET = ' + jsonStr + ';\n', 'utf8');

console.log('Generated dataset successfully!');
console.log('Total videos:', dataset.meta.totalVideos);
console.log('Total stages:', dataset.meta.totalStages);
console.log('Total operators:', dataset.meta.totalOperators);
console.log('Total runs:', dataset.meta.totalRuns, '(extra Bilibili:', dataset.meta.extraRunsCount + ')', 'decisions:', dataset.meta.totalDecisions, 'actions:', dataset.meta.totalActions);
console.log('Total macroCards:', dataset.meta.totalMacroCards);
console.log('Themes:', dataset.meta.themes);
console.log('dataset.json size:', (Buffer.byteLength(jsonStr, 'utf8') / 1024 / 1024).toFixed(2), 'MB');
