// Timestamp formatter & Macro Route Strategy Analyzer (Arknights IS5 / Sarkaz & multi-theme)
(function () {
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

  /**
   * Auto-format raw video seconds inside tactical notes into readable mm:ss / h:mm:ss
   * clickable Bilibili jump badges.
   * Examples handled:
   * - "2815到14，2880到37，2892满41，2898成功" -> "[46:55]到14，[48:00]到37..."
   * - "5378.5 秒选伊内丝" -> "[1:29:38] 选伊内丝"
   * - "12697.5 已满 68" -> "[3:31:37] 已满 68"
   * Carefully avoids converting counts like "14 费", "22/70", "53步119藏", "N18", "245结局", "1生命2盾".
   */
  function formatNoteHtml(text, bv, part) {
    const raw = String(text || '');
    if (!raw) return '';

    const makeBadge = (numStr, secVal) => {
      const label = formatTime(secVal);
      if (bv) {
        const href = biliUrl(bv, part || 1, secVal);
        return `<a class="inline-ts" href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="原筆記 ${esc(numStr)} 秒 · 點擊跳轉 B 站 ${label}">${label}</a>`;
      }
      return `<span class="inline-ts" title="原筆記 ${esc(numStr)} 秒">${label}</span>`;
    };

    // Pass 1: Explicit "<number> 秒" (handles any number >= 0, e.g. "29 秒", "5378.5 秒", "106.5秒")
    const tokens = [];
    let work = raw.replace(/(^|[^\d/×xXN])(\d{1,5}(?:\.\d+)?)\s*秒/g, (m, pre, num) => {
      const val = parseFloat(num);
      if (!Number.isFinite(val) || val < 0 || val > 50000) return m;
      const idx = tokens.length;
      tokens.push(makeBadge(num, val));
      return `${pre}@@TS${idx}@@ `;
    });

    // Pass 2: Shorthand large timestamps (>= 60, typically 3-5 digits like 2815, 2880, 12697.5, 594)
    // Appearing at start of clause/sentence and NOT followed by unit/slash characters
    work = work.replace(
      /(^|[，。；、\s（(])(\d{3,5}(?:\.\d+)?)(?=\s*(?:到|满|滿|已|选|選|拖|看|放|落|补|補|改|换|換|余|餘|进|進|出|转|轉|点|點|交|开|開|打|仍|随后|隨後|确认|確認|关名|關名|断章|斷章|任务|任務|成功|耐久|费用|費用|计数|計數|向|再|用|拿|留|走|切|上|下|左|右|中|前|后|後|先|又|在|把|将|將|从|從|给|給|是|为|為|处|處|有|无|無|可|见|見|完|撤|开技|亮技|预览|預覽|调整|調整|进入|進入|画面|畫面|手牌|右侧|右側|左侧|左側|下方|上方|中央|不期|商店|战斗|戰鬥|刷新|取消|弥补|彌補))/g,
      (m, pre, num) => {
        const val = parseFloat(num);
        if (!Number.isFinite(val) || val < 60 || val > 50000) return m;
        const idx = tokens.length;
        tokens.push(makeBadge(num, val));
        return `${pre}@@TS${idx}@@`;
      }
    );

    let escaped = esc(work);
    for (let i = 0; i < tokens.length; i++) {
      escaped = escaped.replace(`@@TS${i}@@`, tokens[i]);
    }
    return escaped;
  }

  /**
   * Explain WHY a recorded route decision was made and its expected payoff.
   */
  function explainDecision(dec, run) {
    const type = dec.type || 'event';
    const note = dec.notes || '';
    const combo = (run && run.combo) || '';
    const band = (run && run.band) || '';

    // Context-aware overrides based on specific keywords in note
    if (note.includes('得偿所愿') || note.includes('失与得') || note.includes('狭路相逢')) {
      return {
        reason: '主動對齊關鍵結局／事件節點（如得償所願、失與得或狹路相逢），避免錯過連打前置觸發窗口。',
        payoff: '確保順利解鎖後續結局（如 4 結局奎隆／高價值藏品），減少 5 層被迫花大量構想強行補救的風險。',
      };
    }
    if (note.includes('亡佚') || note.includes('负荷') || note.includes('减负')) {
      return {
        reason: '主動壓低思維負荷，避免進入高難戰鬥或換層時觸發負面思維紊亂／減益。',
        payoff: '維持隊伍輸出與部署節奏穩定，把容錯留給後續多結局連打 Boss 戰。',
      };
    }
    if (note.includes('紧急') && (type === 'free' || type === 'paid')) {
      return {
        reason: '利用刷新把普通節點轉成緊急作戰（死仇／打架滾雪球核心思路），在隊伍扛得住時主動吃高收益戰。',
        payoff: '換取更高額的希望、招募券與藏品掉落，支撐中後期 245 連打的陣容厚度。',
      };
    }
    if (note.includes('不期而遇') && (type === 'free' || type === 'paid')) {
      return {
        reason: '將高風險或低收益格刷新為「不期而遇」，一方面避開前期扛不住的陰間圖，另一方面找 5 結局合聲或關鍵事件。',
        payoff: '保住血量與資源健康度，同時推進結局條件或觸發高回報事件。',
      };
    }

    const MAP = {
      free: {
        reason: band.includes('蓝图')
          ? '善用藍圖測繪分隊的免費刷新額度，零成本把低收益格或危險作戰轉換為更契合當前目標的節點。'
          : '零成本重骰當前節點類型，優先篩出緊急作戰（滾希望）或不期而遇／商店（找結局與藏品）。',
        payoff: '不消耗構想與負荷即可優化當層路線品質，把珍貴資源留給後面的硬性拐彎。',
      },
      paid: {
        reason: '當前路徑收益不足或缺少關鍵結局前置，判斷付費刷新期望值高於保留資源，果斷重塑節點。',
        payoff: '主動把「被動走死路」轉成可控發育格，對 245 連打而言可避免中後期斷券或漏觸發結局。',
      },
      vertical: {
        reason: '透過縱向開路（拐彎）同時串聯同列多個高價值節點（如商店＋戰鬥／事件），或繞開致命陰間關卡。',
        payoff: '單層多吃 1 個關鍵節點＝多拿希望、藏品或結局線索，大幅拉高後續 5–7 層的陣容上限。',
      },
      cancel: {
        reason: '先點開預覽確認消耗與選項後「果斷取消止損」，避免在邊際收益低或資源見底時硬刷。',
        payoff: '保住構想與思維餘量，把關鍵開路權留給第 4–5 層的必走節點。',
      },
      delayed: {
        reason: '暫緩立即消耗或進入節點，先打完當下戰鬥／看完後續發券與掉落再決定走向。',
        payoff: '掌握更多資訊後再做不可逆決策，降低「早刷新卻浪費構想」的風險。',
      },
      relief: {
        reason: '趁負荷尚未失控前先行減壓，防止多結局 Debuff 與高負荷疊加導致作戰崩盤。',
        payoff: '穩定道中作戰容錯，確保能無損或低損耗進入五層以後的連續 Boss 戰。',
      },
      inspiration: {
        reason: '運用靈感強化關鍵作戰或調整思維狀態，把一次性資源花在最卡關或最賺的節點。',
        payoff: '順利吃下高難緊急或 Boss 戰，將靈感轉化為實質的希望、藏品與通關進度。',
      },
      truth: {
        reason: '操作思維／真相與時代相關節點，主動對齊結局觸發條件或規避不利時代效果。',
        payoff: combo.includes('5')
          ? '推進 245 連打的深層結局線，同時控管全隊負面詞條壓力。'
          : '優化整局思維環境，降低中後期高難關卡的操作門檻。',
      },
      open: {
        reason: '先行揭曉未知節點與連線去向，確認後續出口是否能通往目標節點再決定站位。',
        payoff: '消除資訊差，避免走入無分叉死胡同而錯過商店或結局事件。',
      },
      store: {
        reason: '進店集中消費源石錠，優先搶購核心增傷／生存藏品、關鍵招募券或補足血量。',
        payoff: '把累積的經濟即時轉化為即戰力，應對下一層難度躍升。',
      },
      event: {
        reason: '依當前陣容強度、血量與結局進度權衡事件選項的風險與回報。',
        payoff: '穩健累積長線收益，或用可控代價換取關鍵藏品／結局道具。',
      },
      arrival: {
        reason: '換層入口預判整層節點分佈，決定本層主軸是「多打緊急滾雪球」還是「找事件／商店補短板」。',
        payoff: '從第 1 步就對齊本層目標，避免走到中段才發現無法拐彎。',
      },
    };

    return MAP[type] || {
      reason: '依當下資源餘量、陣容成熟度與目標結局進度調整路線走向。',
      payoff: '兼顧眼前存活與後續層數的發育節奏，為終局 Boss 戰預留容錯。',
    };
  }

  // Knowledge base for Bands (分隊)
  const BAND_GUIDE = {
    '蓝图测绘分队': {
      style: '以「構想＋節點刷新」重塑整層路線，最擅長多拐彎串聯緊急作戰、商店與結局事件。',
      routeTip: '前期省下構想別亂刷，把免費刷新用來把普通格轉緊急（滾希望）或轉不期而遇（避險／找事件）；4–5 層常態留 4–6 構想保底開縱向路。',
      payoff: '雖然發券穩定度不如職業分隊，但路線自由度全分隊最高，極利於 245 連打強行補齊失與得／合聲節點與湊齊核心藏品。',
    },
    '点刺成锭分队': {
      style: '靠高頻作戰與擊殺滾出海量源石錠，透過商店大量掃貨／刷藏品拉高數值上限。',
      routeTip: '前 3 層盡量多走作戰與緊急把錢滾起來，中後期路線刻意串聯「詭意行商」把經濟一次兌換成藏品與招募券。',
      payoff: '經濟滾起來後 5–7 層進店買空能直接抹平 N18 數值差距，連打三王容錯極高。',
    },
    '拟态学者分队': {
      style: '透過思維／藏品轉化與機制聯動擴大資源收益，節奏偏向中後期爆發。',
      routeTip: '1–2 層先保穩定過渡與核心精二，3–4 層再集中吃事件與關鍵節點把分隊加成滾大。',
      payoff: '中後期藏品與思維品質高，能用更低的操作壓力扛住多結局 Debuff 疊加。',
    },
    '魂灵护送分队': {
      style: '圍繞護送／思維機制減輕負荷壓力，適合應對多結局高負荷環境。',
      routeTip: '前期穩步推進並兼顧護送條件，把省下的負荷空間拿去多吃高收益節點與事件。',
      payoff: '大幅降低 245 連打中最頭痛的負荷失控風險，讓隊伍能健康進 6–7 層。',
    },
    '远程战术分队': {
      style: '狙擊／醫療券直射精二，前期開局極穩、高台輸出成型最快。',
      routeTip: '1–2 層直接靠精二高台核心（如投擲手／狙擊）大膽吃緊急作戰滾希望；3 層起補足地面阻擋與功能位防翻車。',
      payoff: '省下大量精二希望，把希望轉投給特種／輔助功能位，非常適合速通 4 結局奎隆與 5 結局阿米婭。',
    },
    '突击战术分队': {
      style: '先鋒／近衛券直射精二，開局回費與地面接敵能力極強。',
      routeTip: '前兩層憑強勢地面直接吃滿緊急戰，中期透過商店與作戰補齊對空、高台爆發與治療。',
      payoff: '地面戰線穩固，對 2 結局雙王與高壓緊急圖的接敵容錯顯著高於一般分隊。',
    },
    '堡垒战术分队': {
      style: '重裝／輔助券直射精二，後期防線與團隊增益／控制體系最容易成型。',
      routeTip: '前期靠低星過渡與核心輸出力撐道中，3 層後利用精二輔助＋重裝把控場與生存拉滿。',
      payoff: '面對多結局連打的高額傷害與機制壓迫時，坦度與控場容錯極高。',
    },
    '破坏战术分队': {
      style: '術師／特種券直射精二，功能位（如快活、控制、錫人）與法傷核心成型快。',
      routeTip: '利用特種直射優勢早早補齊功能與對策位，道中路線可更積極挑戰高難緊急賺希望。',
      payoff: '處理道中棘手機制與高防敵人極為輕鬆，連打換陣彈性大。',
    },
    '博闻广记分队': {
      style: '靠高頻觸發事件與藏品選擇權堆疊長線優勢。',
      routeTip: '路線刻意多走不期而遇與事件節點，搭配必要戰鬥維持希望與等級循環。',
      payoff: '關鍵結局前置與稀有藏品觸發率更高，長線滾雪球能力優秀。',
    },
  };

  /**
   * Synthesize a grounded, floor-by-floor operational & route planning analysis
   * combining community IS5 strategy knowledge with THIS run's actual band,
   * ending combo, title tags (死仇/美願/全程緊急/超大蛋), and actual recruit/promotion actions.
   */
  function synthesizeRunAnalysis(run) {
    const title = run.title || '';
    const band = run.band || '';
    const combo = run.combo || '';
    const actions = run.actions || [];
    const fights = run.fights || [];

    const isDeathFeud = /死仇/.test(title);
    const isAllEmerg = /全程.*紧急|只打紧急/.test(title);
    const isBigEgg = /大蛋|滚蛋/.test(title);
    const isWonder = /奇观/.test(title);
    const isSpeedRun = /跑结局/.test(title);

    const bandInfo = BAND_GUIDE[band] || {
      style: '依當前發券與掉落靈活調整發育節奏，兼顧道中作戰與結局前置。',
      routeTip: '前兩層穩住核心精二，3–5 層預留構想與血量完成多結局觸發節點。',
      payoff: '確保進終局前隊伍輸出、生存與對策位皆到位。',
    };

    // Group actual actions by floor bucket
    const byFloor = {};
    for (const a of actions) {
      const z = a.zone || 0;
      if (!byFloor[z]) byFloor[z] = [];
      byFloor[z].push(a);
    }
    const fmtActs = zones => {
      const list = [];
      for (const z of zones) {
        for (const a of (byFloor[z] || [])) {
          list.push(`${a.action === 'promotion' ? '精二' : '招入'}${a.name}`);
        }
      }
      return list.length ? list.slice(0, 7).join('、') + (list.length > 7 ? ' 等' : '') : '';
    };

    // Tags describing this run's strategic archetype
    const tags = [];
    if (combo) tags.push(`${combo} 結局連打`);
    if (isDeathFeud) tags.push('死仇打架流（以戰養戰）');
    if (isAllEmerg) tags.push('高壓全程緊急');
    if (isBigEgg) tags.push('超大蛋／高資源局');
    if (isWonder) tags.push('奇觀節點運營');
    if (isSpeedRun) tags.push('跑結局速推節奏');

    const phases = [];

    // Phase 1: Opening & Floor 1-2
    const earlyAct = fmtActs([0, 1, 2]);
    phases.push({
      stage: '1–2 層｜開局蓄力與鎖定 2 結局',
      routeChoice: combo.includes('2')
        ? '1 層優先吃 1–2 場緊急作戰攢希望與源石錠；2 層必走「命運所指」鎖定 5 層 2 結局雙王，並視開局發券決定是否縱向拐彎補商店／事件。'
        : '前兩層以穩定過渡與快速精二核心為最高優先，能吃緊急就吃、扛不住則靠不期而遇或縱向開路避險。',
      reason: isDeathFeud
        ? '死仇路線不依賴固定國王套，必須在前兩層「超前發育」搶出希望與券循環，否則 3 層開始會被數值碾壓。'
        : '前期希望最緊缺，必須盡快把核心輸出精二並建立低星過渡防線（如回費、阻擋、奶盾），才能撐起後續連打節奏。',
      payoff: '確保進 3 層前核心已精二且血量健康，並提前把構想捏在手裡留給 4–5 層的硬性開路。',
      evidence: earlyAct ? `本局實錄抓位（0–2 層）：${earlyAct}` : '',
    });

    // Phase 2: Floor 3-4
    const midAct = fmtActs([3, 4]);
    phases.push({
      stage: '3–4 層｜中盤發育與解鎖 4 結局（奎隆）',
      routeChoice: combo.includes('4')
        ? '3 層持續穿插緊急作戰維持經濟與招募券，4 層務必利用預留的構想／刷新尋找「失與得」並進「狹路相逢（打船）」以開啟 6 層 4 結局。'
        : '3–4 層為陣容成型黃金期，路線以「緊急作戰＋商店」交替串聯，開始針對終局 Boss 補齊對策位。',
      reason: combo.includes('4')
        ? '4 層是 245 連打的生死分水嶺：若 4 層沒順利解鎖 4 結局，5 層就得被迫燒掉大量構想強行補救，直接壓縮進店與處理 5 結局的空間。'
        : '中盤若只避戰不打架，進入 5 層會面臨嚴重的「沒錢、沒藏品、輸出刮痧」窘境。',
      payoff: '順利開出 6 層並維持經濟正向循環；同時補齊控場、治療與功能位，降低後續多結局 Debuff 疊加的崩盤率。',
      evidence: midAct ? `本局實錄抓位（3–4 層）：${midAct}` : '',
    });

    // Phase 3: Floor 5+
    const lateAct = fmtActs([5, 6, 7, 8, 9]);
    let lateRoute = '5 層決戰前務必串聯商店清空源石錠，將經濟全部轉化為增傷／生存藏品與最後的關鍵抓位。';
    if (combo.includes('5')) {
      lateRoute = '在 2–5 層的不期而遇中完成「終曲合聲」並丟棄絕望以開啟 7 層 5 結局（阿米婭）；5 層先過 2 結局雙王、進 6 層前清空商店應對奎隆，最後留強效靈感與決戰技收官 7 層阿米婭。';
    } else if (combo === '24') {
      lateRoute = '5 層打完 2 結局雙王後，進 6 層前優先走商店拉滿防禦與爆發藏品，依奎隆機制切換站位與投擲手／高爆發輸出軸。';
    }
    phases.push({
      stage: combo.includes('5') ? '5–7 層｜觸發 5 結局與三王連打收網' : '5–6 層｜進店清倉與終局連戰',
      routeChoice: lateRoute,
      reason: '連打多場 Boss 時，各結局負面效果與消耗會互相疊加；此時路線目標不再是省錢，而是「把每一份源石錠、構想與靈感都兌現成即戰力」。',
      payoff: '讓隊伍在 2 結局（地面＋爆發）、4 結局（持續壓制＋生存）與 5 結局（高台環境＋斬殺）之間保有足夠換陣空間與容錯。',
      evidence: lateAct
        ? `本局實錄抓位（5 層後）：${lateAct}`
        : (fights.length ? `本局紀錄戰鬥：${fights.slice(0, 5).map(f => f.stage).join('、')}` : ''),
    });

    return {
      tags,
      bandInfo,
      phases,
    };
  }

  window.MacroAnalyzer = {
    formatTime,
    biliUrl,
    formatNoteHtml,
    explainDecision,
    synthesizeRunAnalysis,
  };
})();
