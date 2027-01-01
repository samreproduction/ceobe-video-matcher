// Dedicated 去偽存真合成 Pillar Controller
(function () {
  const DATA = window.CEOBE_DATASET;
  if (!DATA) return;
  const { MacroAnalyzer, ZhNorm } = window;
  if (!MacroAnalyzer) return;

  const state = {
    ending: '245', // '245' | '24' | '235' | '135' | 'other'
    style: 'all',  // 'all' | 'mimic_no_encounter' | '蓝图测绘分队' | '点刺成锭分队' | 'death_feud'
    mixQuery: '',
  };

  const el = {
    endingChips: document.getElementById('truthEndingChips'),
    styleChips: document.getElementById('truthStyleChips'),
    synTypeA: document.getElementById('synTypeA'),
    synStarA: document.getElementById('synStarA'),
    synTypeB: document.getElementById('synTypeB'),
    synStarB: document.getElementById('synStarB'),
    synEvalResult: document.getElementById('synEvalResult'),
    strategySub: document.getElementById('truthStrategySub'),
    strategyCards: document.getElementById('truthStrategyCards'),
    mixSearch: document.getElementById('truthMixSearch'),
    mixGrid: document.getElementById('truthMixGrid'),
    observedSub: document.getElementById('truthObservedSub'),
    observedList: document.getElementById('truthObservedList'),
  };

  if (!el.strategyCards) return;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTime(sec) {
    return MacroAnalyzer.formatTime(sec);
  }

  function biliUrl(bv, part, t) {
    return MacroAnalyzer.biliUrl(bv, part, t);
  }

  function renderCalculator() {
    const res = MacroAnalyzer.evaluateSynthesisPair(
      el.synTypeA.value,
      el.synStarA.value,
      el.synTypeB.value,
      el.synStarB.value,
      state.ending,
      state.style
    );
    el.synEvalResult.innerHTML = `
      <div class="syn-res-top">
        <span class="syn-verdict syn-${res.verdictClass}">${esc(res.verdict)}</span>
        <span class="syn-sum">${res.sum} ✦（${esc(res.tier)}）</span>
      </div>
      <div class="syn-outcome">${esc(res.outcome)}</div>
      <div class="syn-note"><strong>思路：</strong>${esc(res.reason)}</div>
      <div class="syn-note"><strong>收益：</strong>${esc(res.payoff)}</div>
    `;
  }

  function renderStrategyCards() {
    const virtualRun = {
      combo: state.ending === 'other' ? '' : state.ending,
      band: state.style === 'mimic_no_encounter' ? '拟态学者分队' : (state.style === 'death_feud' || state.style === 'all' ? '' : state.style),
      archetype: state.style === 'mimic_no_encounter' ? 'mimic_no_encounter' : '',
      title: state.style === 'death_feud' ? '死仇' : '',
      decisions: [],
    };
    const styleLabel = state.style === 'all'
      ? '通用思路'
      : state.style === 'mimic_no_encounter'
        ? '擬態無相遇'
        : state.style === 'death_feud'
          ? '死仇打架'
          : state.style;
    const endingLabel = state.ending === 'other' ? '單結局／衝分' : `${state.ending} 連打`;
    el.strategySub.textContent = `目前推薦：${endingLabel} × ${styleLabel}`;

    const truth = MacroAnalyzer.synthesizeTruthStrategy(virtualRun, DATA.synthesisGuide);
    el.strategyCards.innerHTML = truth.choices
      .map(c => `
        <div class="truth-choice-card">
          <div class="truth-choice-title">${esc(c.combo)}</div>
          <div class="phase-row"><strong>建議選擇</strong><span>${esc(c.choice)}</span></div>
          <div class="phase-row"><strong>背後思路</strong><span>${esc(c.why)}</span></div>
          <div class="phase-row"><strong>後續收益</strong><span>${esc(c.payoff)}</span></div>
        </div>
      `)
      .join('');
  }

  function renderMixes() {
    const q = state.mixQuery.trim();
    const list = ((DATA.synthesisGuide && DATA.synthesisGuide.specialMixes) || []).filter(m => {
      if (!q) return true;
      return ZhNorm.fuzzyIncludes(`${m.a} ${m.b} ${m.reward}`, q);
    });
    if (!list.length) {
      el.mixGrid.innerHTML = '<span class="empty-hint">找不到符合關鍵字的配方</span>';
      return;
    }
    el.mixGrid.innerHTML = list
      .map(m => `<span class="truth-mix-pill">${esc(m.a)} + ${esc(m.b)} → <strong>${esc(m.reward)}</strong></span>`)
      .join('');
  }

  function renderObserved() {
    const items = [];
    for (const r of (DATA.runs || [])) {
      if (state.ending === 'other') {
        if (['245', '24', '235', '135'].includes(r.combo)) continue;
      } else if (r.combo !== state.ending) {
        continue;
      }
      if (state.style === 'mimic_no_encounter' && r.archetype !== 'mimic_no_encounter') continue;
      if (state.style === 'death_feud' && !/死仇/.test(r.title || '')) continue;
      if (['蓝图测绘分队', '点刺成锭分队'].includes(state.style) && r.band !== state.style) continue;

      const t = MacroAnalyzer.synthesizeTruthStrategy(r, DATA.synthesisGuide);
      for (const s of (t.observedSteps || [])) {
        items.push({ run: r, step: s });
      }
    }

    const total = items.length;
    el.observedSub.textContent = total
      ? `匹配 ${total} 筆實錄去偽存真／負荷節點（顯示前 ${Math.min(15, total)} 筆）`
      : '此篩選組合暫無逐幀去偽存真紀錄，請參考上方合成策略或切換為「通用」';

    if (!total) {
      el.observedList.innerHTML = '<li class="timeline-item"><span class="timeline-note" style="color:var(--text-muted);">暫無對應實錄節點。</span></li>';
      return;
    }

    el.observedList.innerHTML = items.slice(0, 15)
      .map(({ run, step }) => `
        <li class="timeline-item">
          <a class="time-link" href="${esc(biliUrl(run.bv, run.part, step.t))}" target="_blank" rel="noopener noreferrer">
            ${formatTime(step.t)}
          </a>
          <div style="min-width:0;flex:1;">
            <div class="dec-meta-row">
              <span class="dec-badge dec-relief">${esc(step.typeLabel)}</span>
              ${run.combo ? `<span class="tag tag-combo" style="font-size:10px;padding:1px 6px;">${esc(run.combo)}</span>` : ''}
              <span class="dec-delta">${esc(run.bv)} · ${esc(run.band || '')}</span>
            </div>
            <div class="timeline-note">${MacroAnalyzer.formatNoteHtml(step.notes, run.bv, run.part)}</div>
            <div class="dec-insight">
              <div><strong>思路：</strong>${esc(step.why)}</div>
              <div><strong>收益：</strong>${esc(step.payoff)}</div>
            </div>
          </div>
        </li>
      `)
      .join('');
  }

  function render() {
    renderCalculator();
    renderStrategyCards();
    renderMixes();
    renderObserved();
  }

  // Events
  el.endingChips.addEventListener('click', e => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.ending = btn.dataset.tending;
    el.endingChips.querySelectorAll('.chip').forEach(b => b.classList.toggle('active', b === btn));
    render();
  });

  el.styleChips.addEventListener('click', e => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.style = btn.dataset.tstyle;
    el.styleChips.querySelectorAll('.chip').forEach(b => b.classList.toggle('active', b === btn));
    render();
  });

  [el.synTypeA, el.synStarA, el.synTypeB, el.synStarB].forEach(sel => {
    sel.addEventListener('change', renderCalculator);
  });

  el.mixSearch.addEventListener('input', e => {
    state.mixQuery = e.target.value;
    renderMixes();
  });

  window.TruthApp = { render };
  render();
})();
