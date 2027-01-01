// Main UI controller for Ceobe Video Matcher
(function () {
  const DATA = window.CEOBE_DATASET;
  if (!DATA) {
    document.getElementById('videoList').innerHTML =
      '<div class="empty-state">無法載入資料集 (data/dataset.js)。請先執行 scripts/build_dataset.js。</div>';
    return;
  }

  const { Matcher, ZhNorm } = window;
  const stageMap = Matcher.buildStageMap(DATA.stages);
  const videoById = new Map(DATA.videos.map(v => [v.uid, v]));

  const PRESETS = {
    sarkaz_meta: {
      theme: 'sarkaz',
      stageName: '紧急授课',
      lineup: [{ name: '酒神', skill: 2 }, { name: '令', skill: 3 }],
    },
    sami_meta: {
      theme: 'sami',
      stageName: '哨兵',
      lineup: [
        { name: '伊内丝', skill: 3 },
        { name: '望', skill: 3 },
        { name: '凛御银灰', skill: 2 },
        { name: '灵知', skill: 2 },
      ],
    },
    sui_meta: {
      theme: 'sui',
      stageName: '破岁阵祀',
      lineup: [{ name: '酒神', skill: 2 }, { name: '电弧', skill: 2 }],
    },
    bf_meta: {
      theme: 'blackflow',
      stageId: 'ro6_b_4',
      lineup: [
        { name: '望', skill: 3 },
        { name: '新约能天使', skill: 2 },
        { name: '维什戴尔', skill: 3 },
      ],
    },
  };

  const BOOKMARK_KEY = 'ceobe_video_matcher_bookmarks_v1';
  const loadBookmarks = () => {
    try {
      const arr = JSON.parse(localStorage.getItem(BOOKMARK_KEY) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  };
  const saveBookmarks = set => {
    try {
      localStorage.setItem(BOOKMARK_KEY, JSON.stringify([...set]));
    } catch {}
  };

  const state = {
    theme: 'all',
    stageKind: 'all',
    stageQuery: '',
    selectedStageId: null,
    selectedLineup: [], // [{ name, skill }]
    opJob: 'all',
    opQuery: '',
    mode: 'balanced', // 'balanced' | 'stage' | 'lineup'
    sourceFilter: 'all',
    diffFilter: 'all',
    sortBy: 'score',
    resultSearch: '',
    onlyBookmarked: false,
    bookmarks: loadBookmarks(),
    pageSize: 25,
    shownCount: 25,
    activeDrawerUid: null,
  };

  // DOM refs
  const el = {
    statVideos: document.getElementById('statVideos'),
    statStages: document.getElementById('statStages'),
    statOps: document.getElementById('statOps'),
    themeTabs: document.getElementById('themeTabs'),
    btnResetAll: document.getElementById('btnResetAll'),
    stageSearch: document.getElementById('stageSearch'),
    stageKindChips: document.getElementById('stageKindChips'),
    selectedStageCard: document.getElementById('selectedStageCard'),
    btnClearStage: document.getElementById('btnClearStage'),
    stageList: document.getElementById('stageList'),
    lineupCount: document.getElementById('lineupCount'),
    btnClearLineup: document.getElementById('btnClearLineup'),
    selectedLineup: document.getElementById('selectedLineup'),
    opSearch: document.getElementById('opSearch'),
    jobChips: document.getElementById('jobChips'),
    opPool: document.getElementById('opPool'),
    modeSeg: document.getElementById('modeSeg'),
    matchTotal: document.getElementById('matchTotal'),
    summarySub: document.getElementById('summarySub'),
    resultSearch: document.getElementById('resultSearch'),
    sourceFilter: document.getElementById('sourceFilter'),
    diffFilter: document.getElementById('diffFilter'),
    sortBy: document.getElementById('sortBy'),
    btnToggleBookmarks: document.getElementById('btnToggleBookmarks'),
    bookmarkCount: document.getElementById('bookmarkCount'),
    activeContextBar: document.getElementById('activeContextBar'),
    videoList: document.getElementById('videoList'),
    loadMoreWrap: document.getElementById('loadMoreWrap'),
    btnLoadMore: document.getElementById('btnLoadMore'),
    drawerBackdrop: document.getElementById('drawerBackdrop'),
    detailDrawer: document.getElementById('detailDrawer'),
    btnCloseDrawer: document.getElementById('btnCloseDrawer'),
    drawerBadges: document.getElementById('drawerBadges'),
    drawerTitle: document.getElementById('drawerTitle'),
    drawerMeta: document.getElementById('drawerMeta'),
    drawerActions: document.getElementById('drawerActions'),
    playerWrap: document.getElementById('playerWrap'),
    biliIframe: document.getElementById('biliIframe'),
    drawerTakeawaySec: document.getElementById('drawerTakeawaySec'),
    drawerTakeaway: document.getElementById('drawerTakeaway'),
    drawerLimitSec: document.getElementById('drawerLimitSec'),
    drawerLimit: document.getElementById('drawerLimit'),
    drawerReviewSec: document.getElementById('drawerReviewSec'),
    drawerReviewContent: document.getElementById('drawerReviewContent'),
    drawerCrewCompare: document.getElementById('drawerCrewCompare'),
    drawerTimelineSec: document.getElementById('drawerTimelineSec'),
    drawerTimeline: document.getElementById('drawerTimeline'),
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = n => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
  }

  function biliUrl(bv, part, t) {
    if (!bv) return '#';
    const p = part && part > 1 ? `?p=${part}` : '?p=1';
    const ts = typeof t === 'number' && t > 0 ? `&t=${Math.floor(t)}` : '';
    return `https://www.bilibili.com/video/${encodeURIComponent(bv)}/${p}${ts}`;
  }

  function biliEmbedUrl(bv, part, t) {
    const p = part && part > 1 ? `&page=${part}` : '&page=1';
    const ts = typeof t === 'number' && t > 0 ? `&t=${Math.floor(t)}` : '';
    return `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bv)}${p}${ts}&autoplay=0&high_quality=1`;
  }

  // Stats (guarded for minimalist topbar)
  if (el.statVideos) el.statVideos.textContent = DATA.meta.totalVideos.toLocaleString();
  if (el.statStages) el.statStages.textContent = DATA.meta.totalStages.toLocaleString();
  if (el.statOps) el.statOps.textContent = DATA.meta.totalOperators.toLocaleString();

  // Pre-sort operators by usage count desc
  const allOperatorsSorted = Object.values(DATA.operators).sort((a, b) => {
    if ((b.count || 0) !== (a.count || 0)) return (b.count || 0) - (a.count || 0);
    if ((b.stars || 0) !== (a.stars || 0)) return (b.stars || 0) - (a.stars || 0);
    return a.name.localeCompare(b.name, 'zh-Hant');
  });

  // Render Stage Picker
  function renderStages() {
    const selected = state.selectedStageId ? stageMap.get(state.selectedStageId) : null;
    if (selected) {
      el.btnClearStage.classList.remove('hidden');
      el.selectedStageCard.classList.remove('hidden');
      const enemiesTxt = selected.enemies.length
        ? selected.enemies.map(e => `${e.name}${e.count ? '×' + e.count : ''}`).join('、')
        : '暫無敵人清單資料';
      el.selectedStageCard.innerHTML = `
        <div class="selected-stage-top">
          <span class="selected-stage-name">${esc(selected.name)}</span>
          <span>
            <span class="tag tag-theme-${selected.theme}">${esc(selected.themeLabel)}</span>
            <span class="tag tag-kind">${esc(Matcher.kindTw(selected.kind))}</span>
          </span>
        </div>
        <div class="selected-stage-enemies">主要敵人：${esc(enemiesTxt)}</div>
      `;
    } else {
      el.btnClearStage.classList.add('hidden');
      el.selectedStageCard.classList.add('hidden');
      el.selectedStageCard.innerHTML = '';
    }

    const q = state.stageQuery.trim();
    const filtered = DATA.stages
      .filter(s => {
        if (state.theme !== 'all' && s.theme !== state.theme) return false;
        if (state.stageKind !== 'all') {
          const k = Matcher.kindTw(s.kind);
          const tk = Matcher.kindTw(state.stageKind);
          if (!k.includes(tk)) return false;
        }
        if (q) {
          const hay = `${s.name} ${s.id} ${s.code} ${(s.enemyNames || []).join(' ')}`;
          if (!ZhNorm.fuzzyIncludes(hay, q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (b.videoCount !== a.videoCount) return b.videoCount - a.videoCount;
        return a.name.localeCompare(b.name, 'zh-Hant');
      })
      .slice(0, 80);

    if (!filtered.length) {
      el.stageList.innerHTML = '<div class="empty-hint" style="padding:8px 4px;">找不到符合條件的關卡</div>';
      return;
    }

    el.stageList.innerHTML = filtered
      .map(s => {
        const isSel = s.id === state.selectedStageId;
        return `
          <button
            class="stage-item ${isSel ? 'selected' : ''}"
            type="button"
            role="option"
            aria-selected="${isSel}"
            data-stage-id="${esc(s.id)}"
          >
            <span class="stage-item-left">
              <span class="tag tag-theme-${s.theme}">${esc(s.themeLabel)}</span>
              <span class="stage-item-name">${esc(s.name)}</span>
            </span>
            <span class="stage-item-right">
              <span>${esc(Matcher.kindTw(s.kind))}</span>
              <span>${s.videoCount}片</span>
            </span>
          </button>
        `;
      })
      .join('');
  }

  // Render Lineup Builder
  function renderLineup() {
    el.lineupCount.textContent = String(state.selectedLineup.length);
    if (state.selectedLineup.length > 0) {
      el.btnClearLineup.classList.remove('hidden');
      el.selectedLineup.innerHTML = state.selectedLineup
        .map((m, idx) => `
          <span class="lineup-chip">
            <span>${esc(m.name)}</span>
            <select data-skill-idx="${idx}" aria-label="${esc(m.name)} 技能">
              <option value="" ${!m.skill ? 'selected' : ''}>任意</option>
              <option value="1" ${Number(m.skill) === 1 ? 'selected' : ''}>S1</option>
              <option value="2" ${Number(m.skill) === 2 ? 'selected' : ''}>S2</option>
              <option value="3" ${Number(m.skill) === 3 ? 'selected' : ''}>S3</option>
            </select>
            <button type="button" data-remove-idx="${idx}" aria-label="移除 ${esc(m.name)}">×</button>
          </span>
        `)
        .join('');
    } else {
      el.btnClearLineup.classList.add('hidden');
      el.selectedLineup.innerHTML =
        '<p class="empty-hint">尚未加入幹員，請在下方搜尋或點擊加入（可選填 S1/S2/S3 技能）。</p>';
    }

    const pickedSet = new Set(state.selectedLineup.map(m => m.name));
    const q = state.opQuery.trim();
    const pool = allOperatorsSorted
      .filter(op => {
        if (state.opJob !== 'all' && op.job !== state.opJob) return false;
        if (q) {
          const hay = `${op.name} ${Matcher.jobTw(op.job)} ${Matcher.branchTw(op.branch)} ${(op.tags || []).join(' ')}`;
          if (!ZhNorm.fuzzyIncludes(hay, q)) return false;
        }
        return true;
      })
      .slice(0, 60);

    if (!pool.length) {
      el.opPool.innerHTML = '<div class="empty-hint" style="padding:6px 2px;">找不到幹員</div>';
      return;
    }

    el.opPool.innerHTML = pool
      .map(op => {
        const picked = pickedSet.has(op.name);
        return `
          <button
            class="op-pill ${picked ? 'picked' : ''}"
            type="button"
            data-op-name="${esc(op.name)}"
            title="${esc(Matcher.jobTw(op.job))} · ${esc(Matcher.branchTw(op.branch))}${op.count ? ' · 出現 ' + op.count + ' 次' : ''}"
          >
            <span>${esc(op.name)}</span>
            ${op.count ? `<span class="op-cnt">${op.count}</span>` : ''}
          </button>
        `;
      })
      .join('');
  }

  // Render Matched Videos
  let lastResults = [];
  function renderResults(resetPaging = false) {
    if (resetPaging) state.shownCount = state.pageSize;
    el.bookmarkCount.textContent = String(state.bookmarks.size);

    const selectedStage = state.selectedStageId ? stageMap.get(state.selectedStageId) : null;
    const results = Matcher.rankVideos(DATA.videos, {
      selectedStage,
      selectedLineup: state.selectedLineup,
      operators: DATA.operators,
      stageMap,
      mode: state.mode,
      themeFilter: state.theme,
      sourceFilter: state.sourceFilter,
      diffFilter: state.diffFilter,
      sortBy: state.sortBy,
      searchQuery: state.resultSearch,
      onlyBookmarked: state.onlyBookmarked,
      bookmarks: state.bookmarks,
    });
    lastResults = results;

    el.matchTotal.textContent = results.length.toLocaleString();
    const exactStageCount = results.filter(r => r.exactStage).length;
    if (selectedStage && state.selectedLineup.length > 0) {
      el.summarySub.textContent = `同關卡精準匹配 ${exactStageCount} 筆 ｜ 已依陣容重疊、同分支替代與敵人相似度排序`;
    } else if (selectedStage) {
      el.summarySub.textContent = `同關卡 ${exactStageCount} 筆 ｜ 可加入幹員以進一步篩選最相似陣容`;
    } else if (state.selectedLineup.length > 0) {
      el.summarySub.textContent = `已依 ${state.selectedLineup.length} 位幹員的重疊度與同分支相似度排序`;
    } else {
      el.summarySub.textContent = '未指定關卡與陣容，優先顯示精校攻略與詳細時間軸';
    }

    // Active context banner
    if (selectedStage || state.selectedLineup.length > 0) {
      el.activeContextBar.classList.remove('hidden');
      const parts = [];
      if (selectedStage) parts.push(`關卡：<strong>${esc(selectedStage.name)}</strong>（${esc(selectedStage.themeLabel)}）`);
      if (state.selectedLineup.length > 0) {
        parts.push(
          `陣容：<strong>${state.selectedLineup.map(m => esc(m.name) + (m.skill ? ` S${m.skill}` : '')).join('、')}</strong>`
        );
      }
      el.activeContextBar.innerHTML = `<span>目前配對條件 → ${parts.join(' ｜ ')}</span>`;
    } else {
      el.activeContextBar.classList.add('hidden');
    }

    if (!results.length) {
      el.videoList.innerHTML = `
        <div class="empty-state">
          <p style="margin:0 0 8px;font-size:15px;font-weight:700;color:var(--text);">找不到符合目前篩選條件的影片</p>
          <p style="margin:0;">請嘗試清除部分關鍵字、切換主題至「全部」或放寬來源/難度篩選。</p>
        </div>
      `;
      el.loadMoreWrap.classList.add('hidden');
      return;
    }

    const slice = results.slice(0, state.shownCount);
    el.videoList.innerHTML = slice.map(renderCard).join('');

    if (results.length > state.shownCount) {
      el.loadMoreWrap.classList.remove('hidden');
      el.btnLoadMore.textContent = `顯示更多影片（剩餘 ${(results.length - state.shownCount).toLocaleString()} 筆）`;
    } else {
      el.loadMoreWrap.classList.add('hidden');
    }
  }

  function renderCard(r) {
    const v = r.video;
    const scoreTier = r.score >= 70 ? 'high' : r.score >= 40 ? 'mid' : 'low';
    const isBookmarked = state.bookmarks.has(v.uid);
    const exactSet = new Set(r.exactMatches);
    const branchMap = new Map(r.branchMatches.map(b => [b.videoOp, b.userOp]));
    const jumpUrl = biliUrl(v.bv, v.part, v.startTime || v.firstPointTime || 0);

    const reasonsHtml = r.reasons
      .map(rs => `<span class="reason-pill reason-${rs.type}">${esc(rs.text)}</span>`)
      .join('');

    const maxChips = 10;
    const teamSlice = (v.team || []).slice(0, maxChips);
    const extraCount = (v.team || []).length - teamSlice.length;
    const teamHtml = teamSlice
      .map(m => {
        const cls = exactSet.has(m.name)
          ? 'match-exact'
          : branchMap.has(m.name)
            ? 'match-branch'
            : '';
        const title = branchMap.has(m.name)
          ? `可用你的「${branchMap.get(m.name)}」作為同分支參考`
          : '';
        return `
          <span class="crew-chip ${cls}" title="${esc(title)}">
            <span>${esc(m.name)}</span>
            ${m.skill ? `<span class="crew-skill">S${m.skill}</span>` : ''}
            ${m.module ? `<span class="crew-skill">${esc(m.module)}</span>` : ''}
          </span>
        `;
      })
      .join('') + (extraCount > 0 ? `<span class="crew-chip">+${extraCount} 人</span>` : '');

    const metaBits = [];
    if (v.stageName) metaBits.push(`關卡：${esc(v.stageName)}`);
    if (v.author) metaBits.push(`UP：${esc(v.author)}`);
    if (v.duration > 0) metaBits.push(`片長 ${formatTime(v.duration)}`);
    if (v.startTime > 0) metaBits.push(`片段起點 ${formatTime(v.startTime)}`);
    if (v.points && v.points.length) metaBits.push(`${v.points.length} 個時間軸節點`);
    if (v.bv) metaBits.push(`<code>${esc(v.bv)}${v.part > 1 ? ' P' + v.part : ''}</code>`);

    return `
      <article class="video-card ${r.exactStage ? 'exact-stage' : ''}">
        <div class="vc-top">
          <div class="vc-main">
            <div class="vc-badges">
              <span class="tag tag-theme-${v.theme}">${esc(v.themeLabel)}</span>
              <span class="tag tag-kind">${esc(Matcher.kindTw(v.stageKind))}</span>
              <span class="tag tag-src-${v.sourceType}">${esc(v.sourceLabel)}</span>
              ${v.difficulty ? `<span class="tag tag-diff">N${v.difficulty}</span>` : ''}
            </div>
            <h3 class="vc-title">${esc(v.title)}</h3>
            <div class="vc-meta">${metaBits.map(b => `<span>${b}</span>`).join('')}</div>
          </div>
          <div class="vc-score-box ${scoreTier}" title="綜合相似度評分">
            <div class="vc-score-num">${r.score}%</div>
            <div class="vc-score-label">相似度</div>
          </div>
        </div>

        ${reasonsHtml ? `<div class="vc-reasons">${reasonsHtml}</div>` : ''}
        <div class="vc-team">${teamHtml}</div>
        ${v.takeaway
          ? `<div class="vc-takeaway">${window.MacroAnalyzer ? window.MacroAnalyzer.formatNoteHtml(v.takeaway, v.bv, v.part) : esc(v.takeaway)}</div>`
          : (window.MacroAnalyzer
              ? `<div class="vc-takeaway"><span class="tag tag-synth" style="margin-right:6px;">AI 覆盤解析</span>${esc(window.MacroAnalyzer.synthesizeVideoReview(v, r.videoStage, DATA.operators, r).summaryLine)}</div>`
              : '')}

        <div class="vc-actions">
          <button class="btn-primary" type="button" data-open-drawer="${esc(v.uid)}">查看打法詳情與時間軸</button>
          <a class="btn-bili" href="${esc(jumpUrl)}" target="_blank" rel="noopener noreferrer">
            前往 B 站觀看${v.startTime > 0 ? ' (' + formatTime(v.startTime) + ')' : ''}
          </a>
          <button
            class="btn-ghost ${isBookmarked ? 'bookmarked' : ''}"
            type="button"
            data-toggle-bm="${esc(v.uid)}"
          >
            ${isBookmarked ? '★ 已收藏' : '☆ 收藏打法'}
          </button>
        </div>
      </article>
    `;
  }

  // Detail Drawer
  function openDrawer(uid) {
    const v = videoById.get(uid);
    if (!v) return;
    state.activeDrawerUid = uid;
    const selectedStage = state.selectedStageId ? stageMap.get(state.selectedStageId) : null;
    const r = Matcher.scoreVideo(v, {
      selectedStage,
      selectedLineup: state.selectedLineup,
      operators: DATA.operators,
      stageMap,
      mode: state.mode,
    });

    el.drawerBadges.innerHTML = `
      <span class="tag tag-theme-${v.theme}">${esc(v.themeLabel)}</span>
      <span class="tag tag-kind">${esc(Matcher.kindTw(v.stageKind))}</span>
      <span class="tag tag-src-${v.sourceType}">${esc(v.sourceLabel)}</span>
      ${v.difficulty ? `<span class="tag tag-diff">N${v.difficulty}</span>` : ''}
      <span class="reason-pill reason-stage-exact">相似度 ${r.score}%</span>
    `;
    el.drawerTitle.textContent = v.title;
    el.drawerMeta.textContent = [
      v.stageName ? `關卡：${v.stageName}` : '',
      v.author ? `UP 主：${v.author}` : '',
      v.date ? `日期：${v.date}` : '',
      v.duration > 0 ? `時長：${formatTime(v.duration)}` : '',
      v.bv ? `${v.bv} P${v.part || 1}` : '',
    ].filter(Boolean).join(' ｜ ');

    const isBm = state.bookmarks.has(v.uid);
    const jumpUrl = biliUrl(v.bv, v.part, v.startTime || v.firstPointTime || 0);
    el.drawerActions.innerHTML = `
      <a class="btn-bili" href="${esc(jumpUrl)}" target="_blank" rel="noopener noreferrer">
        在 B 站開啟影片${v.startTime > 0 ? ' (' + formatTime(v.startTime) + ')' : ''}
      </a>
      <button class="btn-secondary" id="btnToggleEmbed" type="button">站內嵌入播放器預覽</button>
      <button class="btn-ghost ${isBm ? 'bookmarked' : ''}" id="btnDrawerBm" type="button">
        ${isBm ? '★ 已收藏' : '☆ 收藏打法'}
      </button>
    `;

    el.playerWrap.classList.add('hidden');
    el.biliIframe.src = '';

    document.getElementById('btnToggleEmbed').addEventListener('click', () => {
      const hidden = el.playerWrap.classList.contains('hidden');
      if (hidden) {
        el.biliIframe.src = biliEmbedUrl(v.bv, v.part, v.startTime || v.firstPointTime || 0);
        el.playerWrap.classList.remove('hidden');
      } else {
        el.playerWrap.classList.add('hidden');
        el.biliIframe.src = '';
      }
    });

    document.getElementById('btnDrawerBm').addEventListener('click', () => {
      toggleBookmark(v.uid);
      const nowBm = state.bookmarks.has(v.uid);
      const bBtn = document.getElementById('btnDrawerBm');
      bBtn.classList.toggle('bookmarked', nowBm);
      bBtn.textContent = nowBm ? '★ 已收藏' : '☆ 收藏打法';
    });

    // Takeaway
    if (v.takeaway) {
      el.drawerTakeawaySec.classList.remove('hidden');
      el.drawerTakeaway.innerHTML = window.MacroAnalyzer
        ? window.MacroAnalyzer.formatNoteHtml(v.takeaway, v.bv, v.part)
        : esc(v.takeaway);
    } else {
      el.drawerTakeawaySec.classList.add('hidden');
    }

    // Limits / Conditions
    if (v.limit) {
      el.drawerLimitSec.classList.remove('hidden');
      el.drawerLimit.textContent = v.limit;
    } else {
      el.drawerLimitSec.classList.add('hidden');
    }

    // Structured tactical review (ALWAYS rendered for all 1,215 videos)
    const MA = window.MacroAnalyzer;
    if (MA && el.drawerReviewSec && el.drawerReviewContent) {
      const review = MA.synthesizeVideoReview(v, r.videoStage, DATA.operators, r);
      const hasRawPoints = v.points && v.points.length > 0;
      const rolesHtml = review.roles
        .map(rl => `<div class="phase-row"><strong>${esc(rl.role)}</strong><span>${esc(rl.ops)}</span></div>`)
        .join('');
      const flowHtml = review.flow
        .map(step => `
          <div class="phase-card">
            <div class="phase-title">${esc(step.stage)}</div>
            <div class="phase-row"><strong>執行方式</strong><span>${esc(step.action)}</span></div>
            <div class="phase-row"><strong>背後理由</strong><span>${esc(step.reason)}</span></div>
          </div>
        `)
        .join('');
      el.drawerReviewSec.classList.remove('hidden');
      el.drawerReviewContent.innerHTML = `
        <div class="analysis-meta">
          <span class="tag tag-synth">社群理解 × 本片陣容與關卡推演</span>
          <span class="analysis-note">${hasRawPoints ? '可搭配下方原始時間軸對照觀看。' : '原片未附逐幀時間軸筆記，以下為依關卡敵人與幹員定位產出的完整覆盤解析。'}</span>
        </div>
        <div class="run-sum-box" style="margin-bottom:10px;">
          <strong>關卡威脅</strong>${esc(review.threatSummary)}
        </div>
        ${review.truthTip ? `<div class="run-sum-box" style="margin-bottom:10px;border-left:3px solid var(--amber);"><strong>去偽存真準備</strong>${esc(review.truthTip)}</div>` : ''}
        ${rolesHtml ? `<div class="analysis-band-box">${rolesHtml}</div>` : ''}
        <div class="phase-list">${flowHtml}</div>
      `;
    }

    // Crew Comparison
    const exactSet = new Set(r.exactMatches);
    const branchMap = new Map(r.branchMatches.map(b => [b.videoOp, b]));
    el.drawerCrewCompare.innerHTML = (v.team || [])
      .map(m => {
        const op = DATA.operators[m.name] || {};
        const isExact = exactSet.has(m.name);
        const br = branchMap.get(m.name);
        const cls = isExact ? 'exact' : br ? 'branch' : '';
        const statusTxt = isExact
          ? '你已擁有'
          : br
            ? `可試用：${br.userOp}（同${Matcher.branchTw(br.branch)}）`
            : '你目前未選入';
        return `
          <div class="crew-row ${cls}">
            <div class="crew-row-top">
              <span>${esc(m.name)}</span>
              <span>${m.skill ? `S${m.skill}` : ''}${m.module ? ' ' + esc(m.module) : ''}</span>
            </div>
            <div class="crew-row-sub">
              ${esc(Matcher.jobTw(op.job))}${op.branch ? ' · ' + esc(Matcher.branchTw(op.branch)) : ''}
              ${m.skillName ? ' ｜ ' + esc(m.skillName) : ''}
            </div>
            <div class="crew-row-sub" style="color:${isExact ? '#6ee7b7' : br ? '#fde68a' : 'var(--text-dim)'};">
              ${esc(statusTxt)}
            </div>
          </div>
        `;
      })
      .join('');

    // Timeline
    if (v.points && v.points.length) {
      el.drawerTimelineSec.classList.remove('hidden');
      el.drawerTimeline.innerHTML = v.points
        .map(p => `
          <li class="timeline-item">
            <a class="time-link" href="${esc(biliUrl(v.bv, v.part, p.t))}" target="_blank" rel="noopener noreferrer">
              ${formatTime(p.t)}
            </a>
            <span class="timeline-note">${window.MacroAnalyzer ? window.MacroAnalyzer.formatNoteHtml(p.note, v.bv, v.part) : esc(p.note)}</span>
          </li>
        `)
        .join('');
    } else {
      el.drawerTimelineSec.classList.add('hidden');
      el.drawerTimeline.innerHTML = '';
    }

    el.drawerBackdrop.classList.remove('hidden');
    el.detailDrawer.classList.remove('hidden');
    document.body.classList.add('drawer-open');
  }

  function closeDrawer() {
    state.activeDrawerUid = null;
    el.biliIframe.src = '';
    el.playerWrap.classList.add('hidden');
    el.drawerBackdrop.classList.add('hidden');
    el.detailDrawer.classList.add('hidden');
    document.body.classList.remove('drawer-open');
  }

  function toggleBookmark(uid) {
    if (state.bookmarks.has(uid)) state.bookmarks.delete(uid);
    else state.bookmarks.add(uid);
    saveBookmarks(state.bookmarks);
    renderResults(false);
  }

  function applyPreset(key) {
    const p = PRESETS[key];
    if (!p) return;
    state.theme = p.theme;
    el.themeTabs.querySelectorAll('.theme-tab').forEach(btn => {
      const act = btn.dataset.theme === state.theme;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });

    if (p.stageId && stageMap.has(p.stageId)) {
      state.selectedStageId = p.stageId;
    } else if (p.stageName) {
      const st = DATA.stages.find(
        s => s.theme === p.theme && ZhNorm.normKey(s.name) === ZhNorm.normKey(p.stageName)
      );
      state.selectedStageId = st ? st.id : null;
    }

    state.selectedLineup = p.lineup.map(m => ({ ...m }));
    renderStages();
    renderLineup();
    renderResults(true);
  }

  // Event listeners
  el.themeTabs.addEventListener('click', e => {
    const btn = e.target.closest('.theme-tab');
    if (!btn) return;
    state.theme = btn.dataset.theme;
    el.themeTabs.querySelectorAll('.theme-tab').forEach(b => {
      const act = b === btn;
      b.classList.toggle('active', act);
      b.setAttribute('aria-selected', String(act));
    });
    if (state.selectedStageId && state.theme !== 'all') {
      const st = stageMap.get(state.selectedStageId);
      if (st && st.theme !== state.theme) state.selectedStageId = null;
    }
    renderStages();
    renderResults(true);
  });

  el.btnResetAll.addEventListener('click', () => {
    state.theme = 'all';
    state.stageKind = 'all';
    state.stageQuery = '';
    state.selectedStageId = null;
    state.selectedLineup = [];
    state.opJob = 'all';
    state.opQuery = '';
    state.mode = 'balanced';
    state.sourceFilter = 'all';
    state.diffFilter = 'all';
    state.sortBy = 'score';
    state.resultSearch = '';
    state.onlyBookmarked = false;
    el.stageSearch.value = '';
    el.opSearch.value = '';
    el.resultSearch.value = '';
    el.sourceFilter.value = 'all';
    el.diffFilter.value = 'all';
    el.sortBy.value = 'score';
    el.btnToggleBookmarks.classList.remove('active');
    el.btnToggleBookmarks.setAttribute('aria-pressed', 'false');
    el.themeTabs.querySelectorAll('.theme-tab').forEach(b => b.classList.toggle('active', b.dataset.theme === 'all'));
    el.stageKindChips.querySelectorAll('.chip').forEach(b => b.classList.toggle('active', b.dataset.kind === 'all'));
    el.jobChips.querySelectorAll('.chip').forEach(b => b.classList.toggle('active', b.dataset.job === 'all'));
    el.modeSeg.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === 'balanced'));
    renderStages();
    renderLineup();
    renderResults(true);
  });

  el.stageSearch.addEventListener('input', e => {
    state.stageQuery = e.target.value;
    renderStages();
  });

  el.stageKindChips.addEventListener('click', e => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.stageKind = btn.dataset.kind;
    el.stageKindChips.querySelectorAll('.chip').forEach(b => b.classList.toggle('active', b === btn));
    renderStages();
  });

  el.btnClearStage.addEventListener('click', () => {
    state.selectedStageId = null;
    renderStages();
    renderResults(true);
  });

  el.stageList.addEventListener('click', e => {
    const item = e.target.closest('.stage-item');
    if (!item) return;
    const id = item.dataset.stageId;
    state.selectedStageId = state.selectedStageId === id ? null : id;
    renderStages();
    renderResults(true);
  });

  el.btnClearLineup.addEventListener('click', () => {
    state.selectedLineup = [];
    renderLineup();
    renderResults(true);
  });

  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
  });

  el.selectedLineup.addEventListener('click', e => {
    const rm = e.target.closest('[data-remove-idx]');
    if (!rm) return;
    const idx = Number(rm.dataset.removeIdx);
    state.selectedLineup.splice(idx, 1);
    renderLineup();
    renderResults(true);
  });

  el.selectedLineup.addEventListener('change', e => {
    const sel = e.target.closest('[data-skill-idx]');
    if (!sel) return;
    const idx = Number(sel.dataset.skillIdx);
    if (state.selectedLineup[idx]) {
      state.selectedLineup[idx].skill = sel.value ? Number(sel.value) : null;
      renderResults(true);
    }
  });

  el.opSearch.addEventListener('input', e => {
    state.opQuery = e.target.value;
    renderLineup();
  });

  el.jobChips.addEventListener('click', e => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.opJob = btn.dataset.job;
    el.jobChips.querySelectorAll('.chip').forEach(b => b.classList.toggle('active', b === btn));
    renderLineup();
  });

  el.opPool.addEventListener('click', e => {
    const pill = e.target.closest('.op-pill');
    if (!pill) return;
    const name = pill.dataset.opName;
    const existingIdx = state.selectedLineup.findIndex(m => m.name === name);
    if (existingIdx >= 0) state.selectedLineup.splice(existingIdx, 1);
    else state.selectedLineup.push({ name, skill: null });
    renderLineup();
    renderResults(true);
  });

  el.modeSeg.addEventListener('click', e => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.mode = btn.dataset.mode;
    el.modeSeg.querySelectorAll('.seg-btn').forEach(b => {
      const act = b === btn;
      b.classList.toggle('active', act);
      b.setAttribute('aria-checked', String(act));
    });
    renderResults(true);
  });

  el.resultSearch.addEventListener('input', e => {
    state.resultSearch = e.target.value;
    renderResults(true);
  });

  el.sourceFilter.addEventListener('change', e => {
    state.sourceFilter = e.target.value;
    renderResults(true);
  });

  el.diffFilter.addEventListener('change', e => {
    state.diffFilter = e.target.value;
    renderResults(true);
  });

  el.sortBy.addEventListener('change', e => {
    state.sortBy = e.target.value;
    renderResults(false);
  });

  el.btnToggleBookmarks.addEventListener('click', () => {
    state.onlyBookmarked = !state.onlyBookmarked;
    el.btnToggleBookmarks.classList.toggle('active', state.onlyBookmarked);
    el.btnToggleBookmarks.setAttribute('aria-pressed', String(state.onlyBookmarked));
    renderResults(true);
  });

  el.videoList.addEventListener('click', e => {
    const openBtn = e.target.closest('[data-open-drawer]');
    if (openBtn) {
      openDrawer(openBtn.dataset.openDrawer);
      return;
    }
    const bmBtn = e.target.closest('[data-toggle-bm]');
    if (bmBtn) {
      toggleBookmark(bmBtn.dataset.toggleBm);
    }
  });

  el.btnLoadMore.addEventListener('click', () => {
    state.shownCount += state.pageSize;
    renderResults(false);
  });

  el.btnCloseDrawer.addEventListener('click', closeDrawer);
  el.drawerBackdrop.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && state.activeDrawerUid) closeDrawer();
  });

  // Initial render
  renderStages();
  renderLineup();
  renderResults(true);
})();
