// Route & Macro Operational Learning Controller (245 / 24 / 235 / 135 combo runs & decision cards)
(function () {
  const DATA = window.CEOBE_DATASET;
  if (!DATA) return;
  const { ZhNorm } = window;

  const runs = DATA.runs || [];
  const macroCards = DATA.macroCards || [];
  const runById = new Map(runs.map(r => [r.id, r]));

  const statRunsEl = document.getElementById('statRuns');
  if (statRunsEl) statRunsEl.textContent = runs.length.toLocaleString();

  const state = {
    view: 'match', // 'match' | 'route'
    combo: 'all',
    band: 'all',
    query: '',
    onlyWithDec: true,
    sortBy: 'decisions',
    macroTheme: 'all',
    pageSize: 16,
    shownCount: 16,
    activeRunId: null,
    decFilter: 'all',
  };

  const el = {
    viewMatch: document.getElementById('viewMatch'),
    viewRoute: document.getElementById('viewRoute'),
    comboChips: document.getElementById('comboChips'),
    btnRouteReset: document.getElementById('btnRouteReset'),
    routeBandSelect: document.getElementById('routeBandSelect'),
    routeOpSearch: document.getElementById('routeOpSearch'),
    routeOnlyDec: document.getElementById('routeOnlyDec'),
    routeSortBy: document.getElementById('routeSortBy'),
    routeTotalRuns: document.getElementById('routeTotalRuns'),
    routeSummarySub: document.getElementById('routeSummarySub'),
    routeRunList: document.getElementById('routeRunList'),
    routeLoadMoreWrap: document.getElementById('routeLoadMoreWrap'),
    btnRouteLoadMore: document.getElementById('btnRouteLoadMore'),
    macroTopicChips: document.getElementById('macroTopicChips'),
    macroCardCount: document.getElementById('macroCardCount'),
    macroCardGrid: document.getElementById('macroCardGrid'),
    runDrawerBackdrop: document.getElementById('runDrawerBackdrop'),
    runDetailDrawer: document.getElementById('runDetailDrawer'),
    btnCloseRunDrawer: document.getElementById('btnCloseRunDrawer'),
    runDrawerBadges: document.getElementById('runDrawerBadges'),
    runDrawerTitle: document.getElementById('runDrawerTitle'),
    runDrawerMeta: document.getElementById('runDrawerMeta'),
    runDrawerActions: document.getElementById('runDrawerActions'),
    runSummarySec: document.getElementById('runSummarySec'),
    runSummaryContent: document.getElementById('runSummaryContent'),
    runActionsSec: document.getElementById('runActionsSec'),
    runActionsContent: document.getElementById('runActionsContent'),
    runDecSec: document.getElementById('runDecSec'),
    decTypeFilterChips: document.getElementById('decTypeFilterChips'),
    runDecTimeline: document.getElementById('runDecTimeline'),
    runFightsSec: document.getElementById('runFightsSec'),
    runFightsContent: document.getElementById('runFightsContent'),
  };

  if (!el.viewRoute) return;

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

  function decBadgeClass(type) {
    if (type === 'free') return 'dec-free';
    if (type === 'paid' || type === 'store') return 'dec-paid';
    if (type === 'vertical') return 'dec-vertical';
    if (type === 'cancel' || type === 'blocked') return 'dec-cancel';
    if (type === 'relief' || type === 'inspiration' || type === 'bearers' || type === 'bearer') return 'dec-relief';
    return 'dec-default';
  }

  function matchDecFilter(type, filter) {
    if (filter === 'all') return true;
    if (filter === 'refresh') return type === 'free' || type === 'paid' || type === 'refresh';
    if (filter === 'vertical') return type === 'vertical';
    if (filter === 'cancel') return type === 'cancel' || type === 'blocked' || type === 'delayed';
    if (filter === 'resource') return type === 'relief' || type === 'inspiration' || type === 'bearers' || type === 'bearer' || type === 'store' || type === 'truth';
    return true;
  }

  // Populate Band dropdown
  const bandCounts = {};
  for (const r of runs) {
    if (r.band) bandCounts[r.band] = (bandCounts[r.band] || 0) + 1;
  }
  const bandsSorted = Object.entries(bandCounts).sort((a, b) => b[1] - a[1]);
  for (const [b, cnt] of bandsSorted) {
    const opt = document.createElement('option');
    opt.value = b;
    opt.textContent = `${b} (${cnt})`;
    el.routeBandSelect.appendChild(opt);
  }

  // View Switcher
  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.view;
      state.view = target;
      document.querySelectorAll('.nav-tab').forEach(t => {
        const act = t === tab;
        t.classList.toggle('active', act);
        t.setAttribute('aria-selected', String(act));
      });
      el.viewMatch.classList.toggle('hidden', target !== 'match');
      el.viewRoute.classList.toggle('hidden', target !== 'route');
      if (target === 'route') {
        renderRuns(false);
        renderMacroCards();
      }
    });
  });

  function renderRuns(resetPaging = false) {
    if (resetPaging) state.shownCount = state.pageSize;
    const q = state.query.trim();

    const filtered = runs.filter(r => {
      if (state.combo === 'other') {
        if (['245', '24', '235', '135'].includes(r.combo)) return false;
      } else if (state.combo !== 'all' && r.combo !== state.combo) {
        return false;
      }
      if (state.band !== 'all' && r.band !== state.band) return false;
      if (state.onlyWithDec && (!r.decisions || !r.decisions.length)) return false;
      if (q) {
        const hay = [
          r.title,
          r.player,
          r.band,
          r.bv,
          r.pathSummary,
          r.draftSummary,
          ...(r.operators || []),
          ...(r.decisions || []).map(d => d.notes),
        ].join(' ');
        if (!ZhNorm.fuzzyIncludes(hay, q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (state.sortBy === 'actions') {
        if (b.actions.length !== a.actions.length) return b.actions.length - a.actions.length;
        return b.decisions.length - a.decisions.length;
      }
      if (state.sortBy === 'date') {
        return String(b.date || '').localeCompare(String(a.date || ''));
      }
      // default: decisions desc, then pathSummary bonus
      const da = a.decisions.length + (a.pathSummary ? 5 : 0);
      const db = b.decisions.length + (b.pathSummary ? 5 : 0);
      if (db !== da) return db - da;
      return b.actions.length - a.actions.length;
    });

    const totalDec = filtered.reduce((acc, r) => acc + r.decisions.length, 0);
    const totalAct = filtered.reduce((acc, r) => acc + r.actions.length, 0);
    el.routeTotalRuns.textContent = filtered.length.toLocaleString();
    el.routeSummarySub.textContent = `合計 ${totalDec.toLocaleString()} 個路線決策節點 ｜ ${totalAct.toLocaleString()} 筆抓位與進階記錄`;

    if (!filtered.length) {
      el.routeRunList.innerHTML =
        '<div class="empty-state">找不到符合條件的整局覆盤，請放寬篩選條件或取消勾選「只顯示含路線決策筆記的場次」。</div>';
      el.routeLoadMoreWrap.classList.add('hidden');
      return;
    }

    const slice = filtered.slice(0, state.shownCount);
    el.routeRunList.innerHTML = slice.map(renderRunCard).join('');

    if (filtered.length > state.shownCount) {
      el.routeLoadMoreWrap.classList.remove('hidden');
      el.btnRouteLoadMore.textContent = `顯示更多場次（剩餘 ${filtered.length - state.shownCount} 場）`;
    } else {
      el.routeLoadMoreWrap.classList.add('hidden');
    }
  }

  function renderRunCard(r) {
    const earlyRecruits = r.actions
      .filter(a => a.action === 'recruit' && a.zone <= 2)
      .slice(0, 6);

    const previewOps = earlyRecruits.length
      ? earlyRecruits.map(a => `<span class="crew-chip match-exact">${esc(a.name)} <span class="crew-skill">${a.zone === 0 ? '開局' : a.zone + '層'}</span></span>`).join('')
      : r.operators.slice(0, 6).map(n => `<span class="crew-chip">${esc(n)}</span>`).join('');

    const summarySnippet = r.pathSummary || r.draftSummary || (r.decisions[0] ? r.decisions[0].notes : '');

    return `
      <article class="video-card ${r.combo === '245' ? 'exact-stage' : ''}">
        <div class="vc-top">
          <div class="vc-main">
            <div class="vc-badges">
              <span class="tag tag-theme-${r.theme}">${esc(r.themeLabel)}</span>
              ${r.combo ? `<span class="tag tag-combo">${esc(r.combo)} 連打</span>` : ''}
              ${r.difficulty ? `<span class="tag tag-diff">N${r.difficulty}</span>` : ''}
              ${r.band ? `<span class="tag tag-band">${esc(r.band)}</span>` : ''}
            </div>
            <h3 class="vc-title">${esc(r.title)}</h3>
            <div class="vc-meta">
              ${r.player ? `<span>玩家：${esc(r.player)}</span>` : ''}
              ${r.date ? `<span>日期：${esc(r.date)}</span>` : ''}
              ${r.bv ? `<span><code>${esc(r.bv)}${r.part > 1 ? ' P' + r.part : ''}</code></span>` : ''}
            </div>
          </div>
          <div class="vc-score-box ${r.decisions.length >= 10 ? 'high' : 'mid'}">
            <div class="vc-score-num">${r.decisions.length}</div>
            <div class="vc-score-label">路線決策</div>
          </div>
        </div>

        <div class="run-metrics">
          <span class="run-metric hl">決策節點 <strong>${r.decisions.length}</strong></span>
          <span class="run-metric">抓位 / 進階 <strong>${r.actions.length}</strong></span>
          <span class="run-metric">紀錄戰鬥 <strong>${r.fights.length}</strong></span>
        </div>

        ${previewOps ? `<div class="vc-team">${previewOps}</div>` : ''}
        ${summarySnippet ? `<div class="vc-takeaway">${esc(summarySnippet)}</div>` : ''}

        <div class="vc-actions">
          <button class="btn-primary" type="button" data-open-run="${esc(r.id)}">學習整局路線與運營思路</button>
          <a class="btn-bili" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">前往 B 站整局影片</a>
        </div>
      </article>
    `;
  }

  function renderMacroCards() {
    const list = macroCards.filter(c => state.macroTheme === 'all' || c.theme === state.macroTheme);
    el.macroCardCount.textContent = `顯示 ${list.length} 則`;
    el.macroCardGrid.innerHTML = list
      .map(c => {
        const clipHtml = (c.clips || [])
          .slice(0, 3)
          .map(cl => `
            <a class="time-link" href="${esc(cl.url)}" target="_blank" rel="noopener noreferrer">
              ${cl.at > 0 ? formatTime(cl.at) : '原片'} · ${esc(cl.bv)}
            </a>
          `)
          .join('');
        return `
          <article class="macro-card">
            <div class="vc-badges" style="margin-bottom:0;">
              <span class="tag tag-theme-${c.theme}">${esc(c.themeLabel)}</span>
              <span class="tag tag-kind">${esc(c.kind)}</span>
              ${c.difficulty ? `<span class="tag tag-diff">N${c.difficulty}</span>` : ''}
            </div>
            <h3>${esc(c.title)}</h3>
            ${c.when ? `<div class="macro-block" style="color:var(--sky);font-size:11.5px;">時機：${esc(c.when)}</div>` : ''}
            ${c.observation ? `<div class="macro-block"><strong>實戰觀察：</strong>${esc(c.observation)}</div>` : ''}
            ${c.rule ? `<div class="macro-block"><strong>運營原則：</strong>${esc(c.rule)}</div>` : ''}
            ${c.limit ? `<div class="macro-limit">提醒：${esc(c.limit)}</div>` : ''}
            ${clipHtml ? `<div class="macro-clips">${clipHtml}</div>` : ''}
          </article>
        `;
      })
      .join('');
  }

  function renderRunDecisions(r) {
    const filtered = r.decisions.filter(d => matchDecFilter(d.type, state.decFilter));
    if (!filtered.length) {
      el.runDecTimeline.innerHTML = '<li class="timeline-item"><span class="timeline-note" style="color:var(--text-muted);">此篩選下沒有決策節點，請切換回「全部」。</span></li>';
      return;
    }
    el.runDecTimeline.innerHTML = filtered
      .map(d => {
        let deltaHtml = '';
        if (d.before && d.before.length >= 2 && d.after && d.after.length >= 2) {
          deltaHtml = `<span class="dec-delta">資源/負荷：${d.before.slice(1).join('/')} → ${d.after.slice(1).join('/')}</span>`;
        }
        return `
          <li class="timeline-item">
            <a class="time-link" href="${esc(biliUrl(r.bv, r.part, d.t))}" target="_blank" rel="noopener noreferrer">
              ${formatTime(d.t)}
            </a>
            <div style="min-width:0;flex:1;">
              <div class="dec-meta-row">
                <span class="dec-badge ${decBadgeClass(d.type)}">${esc(d.typeLabel)}</span>
                ${deltaHtml}
              </div>
              <div class="timeline-note">${esc(d.notes)}</div>
            </div>
          </li>
        `;
      })
      .join('');
  }

  function openRunDrawer(runId) {
    const r = runById.get(runId);
    if (!r) return;
    state.activeRunId = runId;
    state.decFilter = 'all';
    el.decTypeFilterChips.querySelectorAll('.chip').forEach(b => b.classList.toggle('active', b.dataset.dtype === 'all'));

    el.runDrawerBadges.innerHTML = `
      <span class="tag tag-theme-${r.theme}">${esc(r.themeLabel)}</span>
      ${r.combo ? `<span class="tag tag-combo">${esc(r.combo)} 連打</span>` : ''}
      ${r.difficulty ? `<span class="tag tag-diff">N${r.difficulty}</span>` : ''}
      ${r.band ? `<span class="tag tag-band">${esc(r.band)}</span>` : ''}
    `;
    el.runDrawerTitle.textContent = r.title;
    el.runDrawerMeta.textContent = [
      r.player ? `玩家：${r.player}` : '',
      r.date ? `日期：${r.date}` : '',
      r.bv ? `${r.bv} P${r.part || 1}` : '',
    ].filter(Boolean).join(' ｜ ');

    el.runDrawerActions.innerHTML = `
      <a class="btn-bili" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">在 B 站開啟完整影片</a>
    `;

    // Summary boxes
    const sumBlocks = [];
    if (r.context) sumBlocks.push(`<div class="run-sum-box"><strong>背景脈絡</strong>${esc(r.context)}</div>`);
    if (r.pathSummary) sumBlocks.push(`<div class="run-sum-box"><strong>路線規劃</strong>${esc(r.pathSummary)}</div>`);
    if (r.draftSummary) sumBlocks.push(`<div class="run-sum-box"><strong>關鍵換陣</strong>${esc(r.draftSummary)}</div>`);
    if (r.restrictions) sumBlocks.push(`<div class="run-sum-box"><strong>限制條件</strong>${esc(r.restrictions)}</div>`);
    if (sumBlocks.length) {
      el.runSummarySec.classList.remove('hidden');
      el.runSummaryContent.innerHTML = sumBlocks.join('');
    } else {
      el.runSummarySec.classList.add('hidden');
    }

    // Floor-by-floor Recruit & Promotion Flow
    if (r.actions && r.actions.length) {
      el.runActionsSec.classList.remove('hidden');
      const byFloor = new Map();
      for (const a of r.actions) {
        const z = a.zone;
        if (!byFloor.has(z)) byFloor.set(z, []);
        byFloor.get(z).push(a);
      }
      const floorsSorted = [...byFloor.keys()].sort((a, b) => a - b);
      el.runActionsContent.innerHTML = floorsSorted
        .map(z => {
          const label = z === 0 ? '開局/0層' : `${z} 層`;
          const chips = byFloor.get(z)
            .map(a => `
              <a class="act-chip ${a.action === 'promotion' ? 'promotion' : 'recruit'}" href="${esc(biliUrl(r.bv, r.part, a.t))}" target="_blank" rel="noopener noreferrer" title="跳轉至 ${formatTime(a.t)}">
                <span class="act-kind">${a.action === 'promotion' ? '進階' : '招入'}</span>
                <span>${esc(a.name)}</span>
                <span class="act-kind">${formatTime(a.t)}</span>
              </a>
            `)
            .join('');
          return `
            <div class="floor-row">
              <div class="floor-label">${esc(label)}</div>
              <div class="floor-actions">${chips}</div>
            </div>
          `;
        })
        .join('');
    } else {
      el.runActionsSec.classList.add('hidden');
    }

    // Decisions Timeline
    if (r.decisions && r.decisions.length) {
      el.runDecSec.classList.remove('hidden');
      renderRunDecisions(r);
    } else {
      el.runDecSec.classList.add('hidden');
    }

    // Fights inside this run
    if (r.fights && r.fights.length) {
      el.runFightsSec.classList.remove('hidden');
      el.runFightsContent.innerHTML = r.fights
        .map(f => `
          <div class="crew-row">
            <div class="crew-row-top">
              <span>${esc(f.stage)}</span>
              <a class="time-link" style="font-size:10px;padding:1px 5px;" href="${esc(biliUrl(r.bv, r.part, f.from))}" target="_blank" rel="noopener noreferrer">${formatTime(f.from)}</a>
            </div>
            <div class="crew-row-sub">${f.rosterCount} 人：${esc((f.roster || []).slice(0, 6).join('、'))}${f.rosterCount > 6 ? '...' : ''}</div>
          </div>
        `)
        .join('');
    } else {
      el.runFightsSec.classList.add('hidden');
    }

    el.runDrawerBackdrop.classList.remove('hidden');
    el.runDetailDrawer.classList.remove('hidden');
    document.body.classList.add('drawer-open');
  }

  function closeRunDrawer() {
    state.activeRunId = null;
    el.runDrawerBackdrop.classList.add('hidden');
    el.runDetailDrawer.classList.add('hidden');
    document.body.classList.remove('drawer-open');
  }

  // Events
  el.comboChips.addEventListener('click', e => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.combo = btn.dataset.combo;
    el.comboChips.querySelectorAll('.chip').forEach(b => b.classList.toggle('active', b === btn));
    renderRuns(true);
  });

  el.btnRouteReset.addEventListener('click', () => {
    state.combo = 'all';
    state.band = 'all';
    state.query = '';
    state.onlyWithDec = true;
    state.sortBy = 'decisions';
    el.routeBandSelect.value = 'all';
    el.routeOpSearch.value = '';
    el.routeOnlyDec.checked = true;
    el.routeSortBy.value = 'decisions';
    el.comboChips.querySelectorAll('.chip').forEach(b => b.classList.toggle('active', b.dataset.combo === 'all'));
    renderRuns(true);
  });

  el.routeBandSelect.addEventListener('change', e => {
    state.band = e.target.value;
    renderRuns(true);
  });

  el.routeOpSearch.addEventListener('input', e => {
    state.query = e.target.value;
    renderRuns(true);
  });

  el.routeOnlyDec.addEventListener('change', e => {
    state.onlyWithDec = e.target.checked;
    renderRuns(true);
  });

  el.routeSortBy.addEventListener('change', e => {
    state.sortBy = e.target.value;
    renderRuns(false);
  });

  el.btnRouteLoadMore.addEventListener('click', () => {
    state.shownCount += state.pageSize;
    renderRuns(false);
  });

  el.macroTopicChips.addEventListener('click', e => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.macroTheme = btn.dataset.mtopic;
    el.macroTopicChips.querySelectorAll('.chip').forEach(b => b.classList.toggle('active', b === btn));
    renderMacroCards();
  });

  el.routeRunList.addEventListener('click', e => {
    const btn = e.target.closest('[data-open-run]');
    if (btn) openRunDrawer(btn.dataset.openRun);
  });

  el.decTypeFilterChips.addEventListener('click', e => {
    const btn = e.target.closest('.chip');
    if (!btn || !state.activeRunId) return;
    state.decFilter = btn.dataset.dtype;
    el.decTypeFilterChips.querySelectorAll('.chip').forEach(b => b.classList.toggle('active', b === btn));
    const r = runById.get(state.activeRunId);
    if (r) renderRunDecisions(r);
  });

  el.btnCloseRunDrawer.addEventListener('click', closeRunDrawer);
  el.runDrawerBackdrop.addEventListener('click', closeRunDrawer);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && state.activeRunId) closeRunDrawer();
  });
})();
