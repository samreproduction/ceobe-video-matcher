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
    if (note.includes('印象加深') || type === 'improve') {
      return {
        reason: '在金色「去偽存真」節點主動支出思緒／構想進行「印象加深」，強化本局或後續可觸發的解讀／藏品收益上限。',
        payoff: '將當下多餘的資源轉化為長線強化效果，對中後期連打高難 Boss（245／24／235）的雪球效益遠高於單純省下資源。',
      };
    }
    if (note.includes('舍弃') || note.includes('捨棄') || type === 'discard') {
      return {
        reason: '思維負荷過高進入阻滯臨界（>=150%），主動捨棄低效益但高負荷的思緒（每縷減壓），立即脫離阻滯狀態。',
        payoff: '恢復路線移動與正常思維狀態，避免在關鍵層數被阻滯懲罰拖垮，保留後續進去偽存真與商店的操作彈性。',
      };
    }
    if (note.includes('去伪存真') || note.includes('解读') || note.includes('合成') || type === 'mix' || type === 'composite') {
      return {
        reason: '透過「去偽存真」解讀／思緒合成將零散思緒轉化為實戰資源（遺願合藏品、靈感合護盾、特殊配方解鎖關鍵道具）。',
        payoff: '消化溢出負荷並定向補充隊伍短板，把不可控掉落轉化為確定的戰力或結局容錯。',
      };
    }
    if (note.includes('阻滞') || note.includes('150%') || type === 'bound') {
      return {
        reason: '精確監控思維負荷與 150% 阻滯紅線（紅色阻滯 vs 黃色預警），確保扣完開路消耗後才判斷真實負荷狀態。',
        payoff: '避免誤判負荷而浪費減壓／捨棄次數，讓每一縷思緒都能用在最高收益的合成或開路上。',
      };
    }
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
      improve: {
        reason: '於金色「去偽存真」執行印象加深，投資長線增益。',
        payoff: '拉高後續合成／探索收益上限，強化中後期連戰穩定度。',
      },
      discard: {
        reason: '主動捨棄高負荷、低價值的思緒以解除阻滯狀態。',
        payoff: '立即降低負荷壓力，恢復路線操控彈性。',
      },
      mix: {
        reason: '將兩縷思緒依配方合成，定向產出藏品、護盾或特殊道具。',
        payoff: '消化負荷並將溢出思緒兌換為確定戰力。',
      },
      composite: {
        reason: '同時權衡構想收入與刷新／開路支出，進行複合型資源轉換。',
        payoff: '確保當層能同時達成經濟與關鍵節點目標，不超支構想。',
      },
      bound: {
        reason: '緊盯 150% 負荷阻滯門檻，精算開路前後的實際負荷狀態。',
        payoff: '避免無謂捨棄高價值思緒，最大化合成與開路效率。',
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
    const isTournament = /仙术杯|猫火杯|初赛|决赛|海选/.test(title);
    const isNoEncounter = /无相遇/.test(title);
    const isLowEncounter = /没不期|四不期/.test(title);
    const isMimicNoEncounter =
      run.archetype === 'mimic_no_encounter' ||
      (/拟态/.test(band + ' ' + title) && /无相遇/.test(title + ' ' + (run.context || '')));

    const bandInfo = isMimicNoEncounter
      ? {
          style: '「相遇」事件直接選擇離開（不拿塗鴉／死仇／美願流派藏品），規避流派負面權重與死仇高壓道中，改以擬態學者分隊的「高稀有去偽存真解讀加成」建立平滑且極高上限的滾雪球曲線。',
          routeTip: '前兩層穩健精二核心並在遇到「相遇」時果斷離開；3–4 層補齊防線潤滑位（如遙／錫人／常規奶與阻擋）防三四層緊急混沌融化前排，同時常態預留 5–6 個構想確保 4 層完成上供／拿公主與狹路相逢打船；多進去偽存真把擬態稀有藏品紅利吃滿。',
          payoff: '道中生存壓力低於死仇、節點自由度高於美願，成型後靠高稀有泛用藏品（全屬性／減費／生存／爆發）與紮實陣容厚度平推多結局連打。',
        }
      : (BAND_GUIDE[band] || {
          style: '依當前發券與掉落靈活調整發育節奏，兼顧道中作戰與結局前置。',
          routeTip: '前兩層穩住核心精二，3–5 層預留構想與血量完成多結局觸發節點。',
          payoff: '確保進終局前隊伍輸出、生存與對策位皆到位。',
        });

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
    if (isMimicNoEncounter) tags.push('擬態學者 × 無相遇流派');
    if (combo) tags.push(`${combo} 結局連打`);
    else tags.push(isTournament ? '賽事高分／競速局' : '單結局／綜合路線局');
    if (isTournament && combo) tags.push('賽事高分／競速局');
    if (isNoEncounter && !isMimicNoEncounter) tags.push('無相遇節點限制');
    if (isLowEncounter) tags.push('低不期／逆風止損局');
    if (isDeathFeud) tags.push('死仇打架流（以戰養戰）');
    if (isAllEmerg) tags.push('高壓全程緊急');
    if (isBigEgg) tags.push('超大蛋／高資源局');
    if (isWonder) tags.push('奇觀節點運營');
    if (isSpeedRun) tags.push('跑結局速推節奏');

    const phases = [];
    const earlyAct = fmtActs([0, 1, 2]);
    const midAct = fmtActs([3, 4]);
    const lateAct = fmtActs([5, 6, 7, 8, 9]);
    const fightHint = fights.length ? `本局紀錄戰鬥：${fights.slice(0, 5).map(f => f.stage).join('、')}` : '';
    const opHint = (run.operators && run.operators.length)
      ? `本局關鍵幹員：${run.operators.slice(0, 6).join('、')}${run.operators.length > 6 ? ' 等' : ''}`
      : '';

    if (isMimicNoEncounter) {
      phases.push({
        stage: '1–2 層｜跳過相遇穩健發育與鎖 2 結局',
        routeChoice: `1 層依發券吃能穩過的戰鬥累積源石錠與希望，快速精二核心大 C；遇「相遇」事件直接選擇離開（不綁塗鴉／死仇／美願）${combo.includes('2') ? '，2 層必進「命運所指」鎖定 5 層 2 結局雙王' : ''}。`,
        reason: '無相遇流派沒有美願國王套保底，也不背死仇強制高壓道中負面權重；前期目標是以最低損耗度過開局，同時讓層尾去偽存真開始發揮擬態學者的高稀有藏品紅利。',
        payoff: '保留更高血量容錯與完全自由的節點選擇權，讓中盤不會因流派負面效果被迫走進致命鬼圖。',
        evidence: earlyAct ? `本局實錄抓位（0–2 層）：${earlyAct}` : opHint,
      });
      phases.push({
        stage: '3–4 層｜防線潤滑抓位＋留 5–6 構想解鎖 4 結局',
        routeChoice: `3 層重點補齊防線潤滑與對策位（如遙／錫人／常規奶與優質地面阻擋），視戰力穿插緊急戰滾希望；4 層常態預留 5–6 個構想，利用縱向開路與刷新確保完成上供／拿公主並進「狹路相逢（打船）」${combo.includes('4') ? '開啟 6 層奎隆' : ''}。`,
        reason: '三四層道中鬼圖（如緊急混沌、爭議頻發）極易融化前排；無相遇缺乏特定流派加成，必須靠紮實陣容厚度與擬態去偽存真刷出的高稀有泛用藏品穩住中盤。',
        payoff: '安全度過整局最大暴斃期並順利解鎖後續結局，同時保持構想餘裕應對 5 層商店與不期而遇。',
        evidence: midAct ? `本局實錄抓位（3–4 層）：${midAct}` : '',
      });
      phases.push({
        stage: combo.includes('5') ? '5–7 層｜擬態藏品爆發與三王連打收官' : '5 層以後｜擬態藏品成型與終局連戰',
        routeChoice: combo.includes('5')
          ? '於 2–5 層不期而遇完成「終曲合聲」丟棄絕望開啟 7 層阿米婭；進 5／6／7 層連戰前在商店清空源石錠並利用去偽存真消化溢出遺願與靈感。'
          : '進決戰前透過商店清空源石錠，並在去偽存真將多餘思緒轉為高稀有藏品與護盾，以最佳狀態迎接 Boss 戰。',
        reason: '擬態學者在解讀思緒時藏品品質遠高於一般分隊，進入大後期後只要前中期資源循環健康，藏品面板會反超大多數常規流派。',
        payoff: '用極高的全屬性／減費／生存藏品厚度平推 2 結局雙王、4 結局奎隆與 5 結局阿米婭，容錯與穩定度兼具。',
        evidence: lateAct ? `本局實錄抓位（5 層後）：${lateAct}` : fightHint,
      });
    } else if (combo === '24') {
      phases.push({
        stage: '1–2 層｜開局蓄力與鎖定 2 結局',
        routeChoice: '1 層優先吃 1–2 場緊急作戰搶希望與源石錠；2 層必進「命運所指」鎖定 5 層 2 結局雙王，視發券情況縱向拐彎補商店／事件。',
        reason: isDeathFeud
          ? '死仇路線不依賴固定藏品保底，前兩層必須「超前發育」以戰養戰，避免 3 層斷券。'
          : '24 連打不需額外追 5 結局合聲，前期可將全部希望集中砸給核心輸出精二與基礎防線。',
        payoff: '確保進 3 層前主力已成型且血量健康，構想可完整留給 4 層解鎖奎隆與中盤串商店。',
        evidence: earlyAct ? `本局實錄抓位（0–2 層）：${earlyAct}` : '',
      });
      phases.push({
        stage: '3–4 層｜中盤發育與解鎖 4 結局（奎隆）',
        routeChoice: '3 層維持緊急作戰＋商店交替節奏；4 層務必利用預留構想找到「失與得」並進「狹路相逢（打船）」開啟 6 層奎隆。',
        reason: '不走 5 結局省下大量不期而遇與負荷壓力，可把構想集中用來串聯商店與刷高收益緊急戰滾上限。',
        payoff: '順利開出 6 層並維持經濟正循環，避免 5 層才被迫燒光構想補救前置。',
        evidence: midAct ? `本局實錄抓位（3–4 層）：${midAct}` : '',
      });
      phases.push({
        stage: '5–6 層｜雙王與奎隆兩段式收官',
        routeChoice: '5 層打完 2 結局雙王後，進 6 層前優先走商店清倉源石錠，拉滿防禦／爆發藏品並切換投擲手或持續壓制陣容應對奎隆。',
        reason: '雙結局連戰壓力集中在「地面坦度＋高台持續輸出」切換，此時把錢全部兌換為即戰力收益最高。',
        payoff: '穩健通關 2、4 結局雙王，減少因省錢或負荷失控導致的意外翻車。',
        evidence: lateAct ? `本局實錄抓位（5 層後）：${lateAct}` : fightHint,
      });
    } else if (combo === '235') {
      phases.push({
        stage: '1–2 層｜開局蓄力與雙結局前置啟動',
        routeChoice: '前兩層以穩定精二核心為先，2 層鎖定「命運所指」2 結局雙王，同時留意不期而遇與 3 結局線索的出現時機。',
        reason: '235 連打同時背負多層路線條件與負荷壓力，開局絕不能為了硬吃高危戰鬥而提前崩血。',
        payoff: '保住血量與希望餘量，為中盤切換 3 結局與 5 結局前置預留操作空間。',
        evidence: earlyAct ? `本局實錄抓位（0–2 層）：${earlyAct}` : '',
      });
      phases.push({
        stage: '3–4 層｜兼顧 3 結局前置與不期合聲',
        routeChoice: '3–4 層刻意保留構想與縱向開路能力，在「緊急作戰補發育」與「不期而遇找 3／5 結局前置」間動態平衡，並主動控管思維負荷。',
        reason: '235 的最大痛點是負面詞條與負荷疊加，若中盤沒控制好負荷或漏觸發前置，後期將無力同時應對三王。',
        payoff: '讓血線與負荷健康推進至 5 層，並提前解鎖後續深層結局。',
        evidence: midAct ? `本局實錄抓位（3–4 層）：${midAct}` : '',
      });
      phases.push({
        stage: '5–7 層｜多結局壓軸連戰與收網',
        routeChoice: '於 2–5 層完成「終曲合聲」丟棄絕望開啟 7 層阿米婭；進入各結局前透過商店清空源石錠並合理保留靈感與快活對策位。',
        reason: '終局連戰對高台輸出環境與控場銜接要求極高，必須以最大藏品厚度與對策幹員換取穩定通關。',
        payoff: '在負荷與血量可控的前提下逐一收官 2、3、5 結局。',
        evidence: lateAct ? `本局實錄抓位（5 層後）：${lateAct}` : fightHint,
      });
    } else if (combo === '135') {
      phases.push({
        stage: '1–2 層｜基礎線穩健開局與核心精二',
        routeChoice: '1 結局線對 2 層前置限制較少，前兩層專注穩吃緊急作戰與精二核心輸出，把構想優先存起來。',
        reason: '前期壓力相對 245／235 輕微，最賺的做法是以最低損耗快速完成核心成型與經濟起步。',
        payoff: '擁有更健康的希望與血量進入中盤，從容應對後續 3、5 結局條件。',
        evidence: earlyAct ? `本局實錄抓位（0–2 層）：${earlyAct}` : '',
      });
      phases.push({
        stage: '3–4 層｜補齊 3 結局條件與高價值節點',
        routeChoice: '路線重點放在串聯商店與不期而遇，積極找齊 3 結局與 5 結局（合聲）相關節點，同時視戰力穿插緊急戰補券。',
        reason: '此時陣容已具雛形，避免因只顧避戰而錯過藏品與招募券循環。',
        payoff: '同步拉高陣容厚度並穩定開啟深層結局線。',
        evidence: midAct ? `本局實錄抓位（3–4 層）：${midAct}` : '',
      });
      phases.push({
        stage: '5–7 層｜深層結局連打與資源兌現',
        routeChoice: '進 5 層前確保絕望處理與商店清倉完成，將靈感與強勢決戰技留給後續 Boss 關鍵階段。',
        reason: '把前期省下的構想與後期商店經濟全數轉化為生存與爆發容錯。',
        payoff: '順暢完成 1、3、5 結局連打收官。',
        evidence: lateAct ? `本局實錄抓位（5 層後）：${lateAct}` : fightHint,
      });
    } else if (combo === '245') {
      phases.push({
        stage: '1–2 層｜開局蓄力與鎖定 2 結局',
        routeChoice: '1 層優先吃 1–2 場緊急作戰攢希望與源石錠；2 層必走「命運所指」鎖定 5 層 2 結局雙王，並視開局發券決定是否縱向拐彎補商店／事件。',
        reason: isDeathFeud
          ? '死仇路線不依賴固定國王套，必須在前兩層「超前發育」搶出希望與券循環，否則 3 層開始會被數值碾壓。'
          : '前期希望最緊缺，必須盡快把核心輸出精二並建立低星過渡防線（如回費、阻擋、奶盾），才能撐起後續連打節奏。',
        payoff: '確保進 3 層前核心已精二且血量健康，並提前把構想捏在手裡留給 4–5 層的硬性開路。',
        evidence: earlyAct ? `本局實錄抓位（0–2 層）：${earlyAct}` : '',
      });
      phases.push({
        stage: '3–4 層｜中盤發育與解鎖 4 結局（奎隆）',
        routeChoice: '3 層持續穿插緊急作戰維持經濟與招募券，4 層務必利用預留的構想／刷新尋找「失與得」並進「狹路相逢（打船）」以開啟 6 層 4 結局。',
        reason: '4 層是 245 連打的生死分水嶺：若 4 層沒順利解鎖 4 結局，5 層就得被迫燒掉大量構想強行補救，直接壓縮進店與處理 5 結局的空間。',
        payoff: '順利開出 6 層並維持經濟正向循環；同時補齊控場、治療與功能位，降低後續多結局 Debuff 疊加的崩盤率。',
        evidence: midAct ? `本局實錄抓位（3–4 層）：${midAct}` : '',
      });
      phases.push({
        stage: '5–7 層｜觸發 5 結局與三王連打收網',
        routeChoice: '在 2–5 層的不期而遇中完成「終曲合聲」並丟棄絕望以開啟 7 層 5 結局（阿米婭）；5 層先過 2 結局雙王、進 6 層前清空商店應對奎隆，最後留強效靈感與決戰技收官 7 層阿米婭。',
        reason: '連打多場 Boss 時，各結局負面效果與消耗會互相疊加；此時路線目標不再是省錢，而是「把每一份源石錠、構想與靈感都兌現成即戰力」。',
        payoff: '讓隊伍在 2 結局（地面＋爆發）、4 結局（持續壓制＋生存）與 5 結局（高台環境＋斬殺）之間保有足夠換陣空間與容錯。',
        evidence: lateAct ? `本局實錄抓位（5 層後）：${lateAct}` : fightHint,
      });
    } else {
      // Single-ending / tournament / untagged combo runs
      phases.push({
        stage: isTournament ? '1–2 層｜搶分開局與高效率精二' : '1–2 層｜單結局穩健開局與核心精二',
        routeChoice: isTournament || isAllEmerg
          ? '前兩層主動規劃緊急作戰最大化希望、分值與源石錠收益，僅在血量或陣容明顯無法接敵時才拐彎避險。'
          : '前兩層優先把核心輸出精二並建立回費／阻擋／治療基礎，善用免費刷新把低收益格轉成緊急或商店。',
        reason: isNoEncounter
          ? '本局含無相遇等限制條件，少了事件保底更需要靠穩定戰鬥循環取得希望與藏品。'
          : '單結局／衝分路線沒有多結局前置鎖死路線，可以把開局資源與路線彈性全部用來拉高當層收益。',
        payoff: '以最短時間建立能橫掃道中的主力陣容，保留構想與血量應對中盤變數。',
        evidence: earlyAct ? `本局實錄抓位（0–2 層）：${earlyAct}` : '',
      });
      phases.push({
        stage: '3–4 層｜中盤發育與節點收益最大化',
        routeChoice: isTournament
          ? '透過縱向開路盡可能串聯高分緊急戰、商店與關鍵事件，將每一點構想都換成最高期望值的分值與藏品。'
          : '依發券狀態交替走「緊急作戰＋商店」，針對目標 Boss 的弱點補齊控場、法傷／物傷主 C 與快活對策位。',
        reason: '中盤若連續錯過戰鬥與商店，進入 5 層會面臨輸出不足或無錢買關鍵藏品的窘境。',
        payoff: '穩定滾大藏品數量與陣容厚度，大幅降低高難關卡的操作容錯壓力。',
        evidence: midAct ? `本局實錄抓位（3–4 層）：${midAct}` : '',
      });
      phases.push({
        stage: '5 層以後｜進店清倉與終局壓軸收官',
        routeChoice: '進入最終 Boss 前務必清空源石錠採購增傷／生存藏品，並視剩餘負荷與靈感做最後戰力強化。',
        reason: '資源留到結算沒有任何收益，把所有經濟、構想與靈感一次轉化為即戰力是最穩的通關策略。',
        payoff: '確保面對最終關卡或賽事壓軸戰時，傷害、生存與再部署節奏皆達巔峰。',
        evidence: lateAct ? `本局實錄抓位（5 層後）：${lateAct}` : fightHint,
      });
    }

    return {
      tags,
      bandInfo,
      phases,
    };
  }

  /**
   * Synthesize a complete tactical review for ANY video entry (all 1,215 videos),
   * grounded in stage enemies, difficulty, operator professions/branches/skills,
   * and (optionally) the user's current lineup matchResult.
   */
  function synthesizeVideoReview(video, videoStage, operators, matchResult) {
    const team = (video && video.team) || [];
    const ops = operators || {};

    const buckets = {
      opener: [],   // 回費／開局先手
      dps: [],      // 核心輸出／主C
      tank: [],     // 地面阻擋／扛線
      control: [],  // 控場／減速／功能
      heal: [],     // 治療／續航保人
    };

    const fmtMember = m => {
      const extra = [m.skill ? `S${m.skill}` : '', m.module || ''].filter(Boolean).join(' ');
      return extra ? `${m.name}（${extra}）` : m.name;
    };

    for (const m of team) {
      const op = ops[m.name] || {};
      const job = op.job || '';
      const branch = op.branch || '';
      const tags = op.tags || [];
      const label = fmtMember(m);

      if (job === '先锋' || tags.includes('费用回复')) {
        buckets.opener.push(label);
      } else if (job === '医疗' || tags.includes('治疗')) {
        buckets.heal.push(label);
      } else if (job === '重装') {
        buckets.tank.push(label);
      } else if (job === '狙击' || job === '术师' || branch === 'bombarder' || branch === 'ritualist' || branch === 'summoner') {
        buckets.dps.push(label);
      } else if (job === '近卫') {
        if (branch === 'musha' || branch === 'lord' || branch === 'librator' || branch === 'sword' || branch === 'artsfghter') {
          buckets.dps.push(label);
        } else {
          buckets.tank.push(label);
        }
      } else if (job === '辅助' || job === '特种' || tags.includes('控场') || tags.includes('减速') || tags.includes('快速复活')) {
        buckets.control.push(label);
      } else {
        buckets.dps.push(label);
      }
    }

    const roles = [];
    if (buckets.opener.length) roles.push({ role: '回費／先手', ops: buckets.opener.join('、') });
    if (buckets.dps.length) roles.push({ role: '核心輸出', ops: buckets.dps.join('、') });
    if (buckets.tank.length) roles.push({ role: '地面阻擋', ops: buckets.tank.join('、') });
    if (buckets.control.length) roles.push({ role: '控場／功能', ops: buckets.control.join('、') });
    if (buckets.heal.length) roles.push({ role: '治療／續航', ops: buckets.heal.join('、') });

    const stageKind = (video && video.stageKind) || '普通';
    const isBoss = /首领|首領/.test(stageKind);
    const isEmerg = /紧急|緊急/.test(stageKind);
    const diffTxt = video && video.difficulty ? `N${video.difficulty}` : '';
    const enemyNames = (videoStage && videoStage.enemies ? videoStage.enemies.slice(0, 6).map(e => e.name) : []);
    const threatParts = [
      `${(video && video.themeLabel) || ''}「${(video && video.stageName) || '未標註關卡'}」`,
      `${stageKind.replace('紧急', '緊急').replace('首领', '首領')}${diffTxt ? ' ' + diffTxt : ''}`,
    ].filter(Boolean);
    const threatSummary = enemyNames.length
      ? `${threatParts.join(' · ')}，主要敵人包含：${enemyNames.join('、')}。`
      : `${threatParts.join(' · ')}，建議依關卡波次與陣容費用曲線靈活調整站位。`;

    // 3-stage tactical battle flow
    const openerNames = buckets.opener.length ? buckets.opener.slice(0, 3).join('、') : (team[0] ? fmtMember(team[0]) : '低費先手幹員');
    const dpsNames = buckets.dps.length ? buckets.dps.slice(0, 4).join('、') : (team.slice(0, 2).map(fmtMember).join('、') || '主力輸出');
    const ctrlNames = buckets.control.slice(0, 3).join('、');
    const healNames = buckets.heal.slice(0, 2).join('、');
    const tankNames = buckets.tank.slice(0, 2).join('、');

    let subNote = '';
    if (matchResult) {
      const bm = matchResult.branchMatches || [];
      const miss = matchResult.missingFromUser || [];
      if (bm.length > 0) {
        subNote += `可參考你的同分支替代：${bm.slice(0, 3).map(b => `${b.userOp}→替${b.videoOp}`).join('、')}。`;
      }
      if (miss.length > 0 && (matchResult.exactMatches || []).length > 0) {
        subNote += `若缺少 ${miss.slice(0, 3).join('、')}，可用同定位幹員或臨時快活補位。`;
      }
    }

    const flow = [
      {
        stage: '1. 開局鋪費與站位',
        action: `優先落下 ${openerNames} 搶佔關鍵回費／先手格，確認第一波小怪路線與阻擋安全線。`,
        reason: isBoss || isEmerg
          ? '高壓關卡／首領戰前 30 秒費用最吃緊，早一點站穩先手位才能避免核心晚下導致防線崩潰。'
          : '先穩住開局費用循環，才能依序銜接後續主力輸出與治療。',
      },
      {
        stage: '2. 中段主軸與控場銜接',
        action: `展開 ${dpsNames}${tankNames ? `，搭配 ${tankNames} 穩住地面接敵` : ''}${ctrlNames ? `，並以 ${ctrlNames} 處理精英怪與控場銜接` : ''}${healNames ? `，由 ${healNames} 保住血線` : ''}。`,
        reason: enemyNames.length
          ? `針對 ${enemyNames.slice(0, 3).join('、')} 等威脅點，把爆發與控場錯開軸期覆蓋高壓波次，避免所有技能同時進入冷卻。`
          : '將輸出軸與控場／治療錯開使用，能以最低戰損吃下中段密集波次。',
      },
      {
        stage: '3. 尾波收官與替換建議',
        action: `預留再部署費用與至少 1 個機動部署位，在尾波或轉階段時靈活補控／切殺漏網敵人。${subNote ? ' ' + subNote : ''}`,
        reason: isBoss
          ? '首領戰後段常伴隨轉階段與高壓雜兵，保留技能與再部署餘裕比無腦疊輸出更穩。'
          : '多數翻車點集中在最後 20% 敵群或漏怪，保留機動位可大幅提升容錯率。',
      },
    ];

    let truthTip = '';
    if (video && video.theme === 'sarkaz') {
      if (isBoss) {
        truthTip = `進首領戰前先在層尾「去偽存真」處理溢出負荷：留 1 縷關鍵戰鬥靈感壓軸爆發，其餘低優先思緒優先走「遺願＋遺願」補藏品或「靈感＋靈感」轉護盾拉高容錯；切忌在此耗盡構想。`;
      } else if (isEmerg) {
        truthTip = `高難緊急${diffTxt ? '（' + diffTxt + '）' : ''}建議戰前檢查思維負荷是否貼近 150% 阻滯紅線；若隊伍輸出吃緊可啟用戰鬥靈感，避免硬省靈感卻掉血翻車。`;
      } else {
        truthTip = `普通作戰可當作「養思緒與降負荷」過渡格：把靈感與構想存給緊急／首領戰，戰後在層尾去偽存真優先消化低價值遺願合成藏品。`;
      }
    }

    const summaryParts = [];
    if (roles.length) summaryParts.push(`陣容分工：${roles.map(r => `${r.role}（${r.ops.split('、').slice(0, 2).join('、')}）`).join(' → ')}`);
    if (enemyNames.length) summaryParts.push(`重點敵人：${enemyNames.slice(0, 3).join('、')}`);
    const summaryLine = summaryParts.length
      ? `${summaryParts.join(' ｜ ')}。點開詳情查看完整三段式實戰覆盤與替換建議。`
      : '點開詳情查看本片陣容分工、三段式打法覆盤與同分支替換建議。';

    return {
      threatSummary,
      roles,
      flow,
      summaryLine,
      truthTip,
    };
  }

  const TRUTH_TYPES = new Set([
    'truth', 'mix', 'improve', 'discard', 'inspiration',
    'relief', 'composite', 'bound', 'bearers', 'bearer',
  ]);
  const TRUTH_RE = /去伪|存真|合成|解读|负荷|亡佚|断章|印象|舍弃|构想|阻滞/;

  /**
   * Analyze the 去偽存真 & 思緒合成 strategy for ANY run (all 176 runs):
   * - Part A (observedSteps): actual recorded truth/synthesis/load/discard decisions from this video.
   * - Part B (choices): 4 tailored synthesis decision cards explaining WHY and subsequent-floor PAYOFF.
   */
  function synthesizeTruthStrategy(run, synthesisGuide) {
    const combo = (run && run.combo) || '';
    const band = (run && run.band) || '';
    const title = (run && run.title) || '';
    const isDeathFeud = /死仇/.test(title);
    const isBlue = band.includes('蓝图');
    const isCoin = band.includes('点刺');
    const isMultiEnd = ['245', '24', '235', '135'].includes(combo);
    const isMimicNoEncounter =
      (run && run.archetype === 'mimic_no_encounter') ||
      (/拟态/.test(band + ' ' + title) && /无相遇/.test(title + ' ' + ((run && run.context) || '')));

    const observedSteps = [];
    for (const d of ((run && run.decisions) || [])) {
      if (TRUTH_TYPES.has(d.type) || TRUTH_RE.test(d.notes || '')) {
        const ex = explainDecision(d, run);
        observedSteps.push({
          t: d.t,
          type: d.type,
          typeLabel: d.typeLabel || d.type,
          notes: d.notes || '',
          why: ex.reason,
          payoff: ex.payoff,
        });
      }
    }

    const choices = isMimicNoEncounter
      ? [
          {
            combo: '遺願 ＋ 遺願 → 擬態核心引擎（高稀有藏品池）',
            choice: '擬態無相遇局的層尾「去偽存真」首要優先走雙遺願合成，充分利用擬態學者提高稀有藏品產出的特性，穩定抽出全屬性／減費／增傷／生存頂級藏品。',
            why: '因為選擇「無相遇」放棄了美願國王套保底，擬態去偽存真的高稀有藏品池就是這套流派取代國王套的核心戰力引擎。',
            payoff: '成型後藏品品質足以彌補甚至反超無流派差距，讓隊伍在 245 連打三王戰擁有極高數值下限。',
          },
          {
            combo: '構想嚴格留存（進 4–5 層保底 5–6 構想）',
            choice: '絕不隨意把「構想＋構想」拿去對合希望，平時節省刷新次數，確保進入 4–5 層前手握 5–6 個構想用於尋找失與得、狹路相逢打船與縱向拐彎串商店。',
            why: '無相遇沒有流派專屬節點權重加成，能否踩到關鍵結局前置與高收益商店完全取決於手上的構想餘量。',
            payoff: '把關鍵層數的路線主導權牢牢抓在自己手裡，大幅降低漏開 4／5 結局或被迫進死胡同的風險。',
          },
          {
            combo: '靈感靈活切換（道中鬼圖保血 vs 雙靈感轉護盾）',
            choice: '三四層遇緊急混沌／爭議頻發等前排易融化的鬼圖時，果斷開啟強效戰鬥靈感保血通關；進入 5–7 層連戰前若靈感溢出，則合雙靈感轉護盾提高連打容錯。',
            why: '無相遇道中少了死仇爆發或美願護航，合理分配靈感比硬省導致翻車更有價值。',
            payoff: '平滑渡過三四層高危期，並以健康血量＋額外護盾進入終局連續 Boss 戰。',
          },
          {
            combo: '負荷控管（150% 阻滯）與行商變現',
            choice: '在層尾去偽存真優先合成高星／佔負荷大的低價值遺願，接近 150% 阻滯紅線時果斷捨棄廢件；其餘冗餘思緒可帶往「詭意行商」變現成源石錠掃空商店。',
            why: '擬態流派頻繁獲取思緒與藏品，若只囤不消很容易卡進阻滯狀態拖慢推進與路線刷新。',
            payoff: '維持思緒流轉健康：高價值合頂級藏品、溢出合護盾或賣錢，最大化每一縷思緒的邊際收益。',
          },
        ]
      : [
      {
        combo: '遺願 ＋ 遺願 → 100% 收藏品',
        choice: isDeathFeud
          ? '死仇／高壓打架局中後期優先走雙遺願合成，穩定補出增傷或生存藏品；二星池若遇枯木新枝等可複製功能物，不必盲目追 6✦+。'
          : (combo === '245'
              ? '245 連打對藏品厚度需求最高，層尾「去偽存真」首要消化溢出遺願定向抽藏品，特別是在進 5–7 層三王前拉高數值下限。'
              : '層尾將重複或低價值的兩縷遺願對合二選一藏品，是最穩定的「消除隨機臉黑」手段。'),
        why: '遺願不直接消耗在開路上，留在身上只會推高思維負荷；透過雙遺願轉成藏品，等於把「佔負荷的負資產」變現成永久戰力。',
        payoff: '大幅降低後續高難緊急戰與終局 Boss 刮痧風險，同時騰出負荷空間容納後續新思緒。',
      },
      {
        combo: '構想留存 vs 對合換希望／印象加深',
        choice: isBlue
          ? '藍圖測繪分隊嚴禁隨意把「構想＋構想」拿去換希望；優先保留 4–6 構想給 4–5 層縱向開路與節點刷新，僅在金色去偽存真收益明確時投資「印象加深」。'
          : (isMultiEnd
              ? `${combo} 連打局幾乎不拿雙構想對合希望，因為開路與找結局前置（失與得／合聲）永遠比單純省希望更關鍵；僅在確定路線鎖定後再視餘量做印象加深。`
              : '除非開局極度卡核心精二希望，否則構想優先留給拐彎串商店／緊急與刷新陰間圖。'),
        why: '構想是整個薩卡茲肉鴿稀缺度最高的戰略資源——它直接決定你能不能踩到關鍵結局事件、商店與高收益戰鬥。',
        payoff: '多吃 1 個商店或關鍵事件節點的長期收益，遠高於單次雙構想合成換來的少數希望。',
      },
      {
        combo: '靈感保留 vs 靈感 ＋ 靈感 → 100% 護盾',
        choice: isMultiEnd
          ? `在 2–4 層若血量健康，優先保留強效戰鬥靈感應對高壓緊急與 2／4／5 結局 Boss；若進連戰前生命吃緊，果斷在去偽存真將雙靈感合成護盾補容錯。`
          : '道中遇難打的緊急圖先用強效靈感穩吃收益；過剩或弱勢靈感再對合護盾拉高通關穩定度。',
        why: '靈感在場上同時只能生效一個且會佔用負荷，閒置兩縷低價值靈感不如轉成確定防翻車的護盾。',
        payoff: '在最終連打或關鍵緊急戰前多出數層護盾容錯，避免因單次失誤或機制殺直接斷線。',
      },
      {
        combo: '負荷控管（150% 阻滯）、捨棄與行商變現',
        choice: isCoin
          ? '點刺成錠經濟充裕時，不需捨棄的閒置思緒可帶到「詭意行商」賣成源石錠，再配合高頻進店掃空核心藏品；接近 150% 阻滯紅線才主動捨棄重負荷廢件。'
          : '開路與進層前先扣掉預計消耗再檢查是否跨過 150% 阻滯紅線；遇必須觸發的特殊合成（如純白花瓣＋無字地契→巴別塔誓言）務必預留對應格子。',
        why: '薩卡茲肉鴿高難最常見的隱形失誤是「為了等合成硬扛阻滯」，導致關鍵層數無法正常推進或進戰被負面效果拖垮。',
        payoff: '兼顧負荷健康與經濟循環：該賣換錢、該合換藏品／護盾、該留開路，讓每一縷思緒都轉化為通關勝率。',
      },
    ];

    return {
      observedSteps,
      choices,
      specialMixes: (synthesisGuide && synthesisGuide.specialMixes) || [],
      generalRules: (synthesisGuide && synthesisGuide.generalRules) || [],
    };
  }

  /**
   * Concise, ending- & style-specific Route Decision Guide for the Hero panel on 路線選擇 tab.
   */
  function getEndingRouteGuide(endingKey, styleKey) {
    const ending = endingKey || '245';
    const style = styleKey || 'all';
    const isMimic = style === 'mimic_no_encounter';
    const isBlue = style === '蓝图测绘分队';
    const isCoin = style === '点刺成锭分队';
    const isDeath = style === 'death_feud';

    const styleSuffix = isMimic
      ? ' × 擬態無相遇'
      : isBlue
        ? ' × 藍圖測繪'
        : isCoin
          ? ' × 點刺成錠'
          : isDeath
            ? ' × 死仇打架'
            : (style !== 'all' ? ` × ${style}` : '');

    const STYLE_RULE = isMimic
      ? '「相遇」事件直接選擇離開，不綁死仇/美願；用擬態學者提高層尾去偽存真的高稀有藏品產出取代國王套。'
      : isBlue
        ? '善用藍圖免費刷新篩選「緊急（滾希望）／商店（補藏品）／不期（找前置）」，構想留給 4–5 層硬拐彎。'
        : isCoin
          ? '前 3 層多走作戰把源石錠滾起來，中後期刻意串聯「詭意行商」一次買空核心藏品抹平數值差。'
          : isDeath
            ? '死仇打架流不靠國王套保底，前 3 層必須主動吃緊急戰「超前發育」，以戰養戰維持希望與券循環。'
            : '開局優先精二核心輸出，每層善用免費刷新優化路線品質，把構想留給關鍵層數的縱向開路。';

    if (ending === '245') {
      return {
        title: `245 結局連打${styleSuffix}`,
        subtitle: '雙王（5 層）→ 奎隆（6 層）→ 阿米婭（7 層）三王連續考驗，關鍵在於「層數前置對齊＋構想留存＋負荷控管」。',
        rules: [
          '2 層必進「命運所指」鎖定 5 層 2 結局雙王，切勿遺漏前置。',
          '4 層前常態預留 5–6 構想，確保找出「失與得」並打船開啟 6 層奎隆。',
          STYLE_RULE,
        ],
        pitfall: '避坑：4 層若沒解鎖奎隆，5 層被迫燒光構想補救；同時緊盯 150% 阻滯紅線，別硬扛阻滯導致無法推進。',
        phases: [
          {
            stage: '1–2 層｜鎖 2 結局',
            choice: isMimic ? '遇「相遇」直接離開，穩精二核心，2 層進命運所指鎖雙王。' : '吃 1–2 場緊急攢希望精二核心，2 層進命運所指鎖雙王。',
            reason: '245 前期希望最緊，晚精二核心會直接卡死 3 層節奏。',
            payoff: '以健康血量與構想餘裕進入中盤，搶先鎖定 5 層主戰場。',
          },
          {
            stage: '3–4 層｜開 4 結局',
            choice: '補齊潤滑與對策位（遙／錫人／奶與阻擋），4 層留 5–6 構想衝「失與得＋打船」。',
            reason: '三四層鬼圖最易融化前排，且是解鎖 6 層奎隆的黃金窗口。',
            payoff: '穩開 6 層並維持經濟正循環，避免 5 層臨時抱佛腳。',
          },
          {
            stage: '5–7 層｜合聲開 5 結局',
            choice: '2–5 層不期解決「終曲合聲」丟絕望開 7 層；每戰前清倉商店、合護盾與藏品。',
            reason: '三王 Debuff 會疊加，此時經濟與構想留著無用，必須全數轉為即戰力。',
            payoff: '最大化陣容厚度與換陣彈性，穩健收官雙王、奎隆與阿米婭。',
          },
        ],
      };
    }

    if (ending === '24') {
      return {
        title: `24 結局連打${styleSuffix}`,
        subtitle: '雙王（5 層）→ 奎隆（6 層），省下 5 結局合聲與額外負荷壓力，是最利於把構想投資給商店與緊急戰的路線。',
        rules: [
          '不需強追 5 結局不期而遇，可大幅降低道中負荷與路線鎖死壓力。',
          '2 層鎖定雙王後，把多餘構想優先投資給「緊急作戰＋商店」滾上限。',
          STYLE_RULE,
        ],
        pitfall: '避坑：4 層仍須預留足夠構想完成「失與得＋狹路相逢打船」，避免忘記開 6 層。',
        phases: [
          {
            stage: '1–2 層｜鎖 2 結局',
            choice: '集中希望快速精二核心大 C，2 層進命運所指鎖雙王。',
            reason: '少追一個結局，前期容錯與資源集中度更高。',
            payoff: '更早成形道中平推陣容，構想可完整留給中盤。',
          },
          {
            stage: '3–4 層｜開 4 結局',
            choice: '緊急作戰與商店交替串聯，4 層務必解鎖「失與得＋打船」開 6 層奎隆。',
            reason: '24 連打成敗全看雙王＋奎隆前藏品厚度是否足夠。',
            payoff: '以極高經濟與藏品密度進入雙王連戰。',
          },
          {
            stage: '5–6 層｜清倉雙王',
            choice: '過雙王後進 6 層前清空商店，切換持續壓制／投擲手陣容應對奎隆。',
            reason: '兩場 Boss 考驗軸期完全不同（地面爆發 vs 持續輸出＋生存）。',
            payoff: '不需保留 7 層資源，可 100% 梭哈換取最高通關率。',
          },
        ],
      };
    }

    if (ending === '235') {
      return {
        title: `235 結局連打${styleSuffix}`,
        subtitle: '兼顧 2、3、5 結局多重前置與高負荷壓力，路線重心在於「保血線＋控負荷＋精準拐彎」。',
        rules: [
          '前兩層保血優先，2 層鎖定雙王並同步留意 3 結局線索。',
          '中盤嚴格控管 150% 阻滯紅線，主動減壓避免多結局負面詞條疊加崩盤。',
          STYLE_RULE,
        ],
        pitfall: '避坑：同時背負 2/3/5 前置時最忌貪圖高危戰鬥提前崩血，血線健康比單次獎勵更重要。',
        phases: [
          {
            stage: '1–2 層｜雙線起步',
            choice: '穩健精二核心並保留血量，2 層鎖 2 結局並觀察 3 結局前置窗口。',
            reason: '235 路線變數多，開局失血過多會讓中盤毫無容錯。',
            payoff: '維持足夠希望與血量進入複雜的中盤分叉。',
          },
          {
            stage: '3–4 層｜控負荷找前置',
            choice: '平衡緊急作戰與不期而遇，優先推進 3 結局與合聲條件並壓低負荷。',
            reason: '負荷失控疊加負面詞條會直接打亂 5 層以上的部署節奏。',
            payoff: '健康推進至 5 層並順利解鎖深層結局。',
          },
          {
            stage: '5–7 層｜合聲收網',
            choice: '確認終曲合聲與絕望處理完畢，商店清空經濟補齊高台環境與控場。',
            reason: '終局連戰極依賴控場銜接與高台輸出環境。',
            payoff: '穩定收官 2、3、5 三大結局。',
          },
        ],
      };
    }

    if (ending === '135') {
      return {
        title: `135 結局連打${styleSuffix}`,
        subtitle: '前期免受 2 結局雙王前置束縛，發育曲線最平滑，重心放在中盤補齊 3、5 結局條件。',
        rules: [
          '1–2 層無雙王壓力，專注以最低損耗精二核心並累積構想。',
          '3–4 層積極串聯不期而遇與商店，穩步湊齊 3、5 結局前置。',
          STYLE_RULE,
        ],
        pitfall: '避坑：別因前期輕鬆而過度避戰，否則進 5 層後藏品與招募券會明顯不足。',
        phases: [
          {
            stage: '1–2 層｜平滑蓄力',
            choice: '優先吃能穩過的緊急戰累積希望與源石錠，構想存起來不浪費。',
            reason: '把資源集中砸在最核心的開局體系上性價比最高。',
            payoff: '帶著最充沛的經濟與構想進入中盤。',
          },
          {
            stage: '3–4 層｜串聯前置',
            choice: '交替走戰鬥與不期而遇，補齊 3 結局條件與終曲合聲線索。',
            reason: '確保發育不斷檔同時解鎖深層結局線。',
            payoff: '陣容厚度與藏品品質同步達標。',
          },
          {
            stage: '5–7 層｜全力兌現',
            choice: '商店清空源石錠並將強效靈感／護盾留給最終連戰關鍵階段。',
            reason: '將前期省下的優勢徹底轉化為生存與爆發容錯。',
            payoff: '高容錯順暢完成 1、3、5 結局連打。',
          },
        ],
      };
    }

    if (ending === 'other') {
      return {
        title: `單結局／衝分綜合路線${styleSuffix}`,
        subtitle: '無多結局前置鎖死路線，可把全部構想與節點選擇權用來追求當層最大收益與通關穩定度。',
        rules: [
          '每層優先挑選期望值最高的「緊急作戰／商店」連線，不須強求特定事件。',
          '針對預期面對的最終 Boss 弱點，在中盤提早補齊對策位與奶盾。',
          STYLE_RULE,
        ],
        pitfall: '避坑：雖然沒有多結局負面疊加，但高難（N18）下單結局仍忌諱過度省錢或省靈感導致道中翻車。',
        phases: [
          {
            stage: '1–2 層｜搶速成型',
            choice: '快速精二核心大 C，免費刷新優先轉成緊急（賺希望）或商店。',
            reason: '路線完全自由，開局效率越高整局雪球越大。',
            payoff: '迅速建立橫掃道中的主力體系。',
          },
          {
            stage: '3–4 層｜收益最大化',
            choice: '透過縱向開路盡可能多吃高價值節點，把每點構想換成藏品或分數。',
            reason: '中盤連續錯過戰鬥與商店會直接拉低終局上限。',
            payoff: '穩定堆高藏品數量與陣容厚度。',
          },
          {
            stage: '5 層以後｜進店清倉',
            choice: '決戰前把所有源石錠、構想與靈感全數兌現為即戰力。',
            reason: '資源留到結算沒有收益，拉滿戰力是最穩策略。',
            payoff: '以巔峰狀態穩健通關或衝擊高分。',
          },
        ],
      };
    }

    // ending === 'all'
    return {
      title: `全結局通用路線判斷${styleSuffix}`,
      subtitle: '先選定本局目標結局（如 245／24／235），網站將即時切換對應的分層路線判斷、構想留存標準與去偽存真優先序。',
      rules: [
        '1–2 層確定目標結局並鎖定核心精二，別在前兩層揮霍構想。',
        '3–4 層保留 4–6 構想做縱向開路，同步防範 150% 阻滯紅線。',
        STYLE_RULE,
      ],
      pitfall: '避坑：路線選擇的本質是「資訊確定後再花構想」——先把當下免費刷新與出口看清，再決定是否拐彎。',
      phases: [
        {
          stage: '1–2 層｜定調與起步',
          choice: '精二核心、確認是否走「相遇」流派或直接離開（無相遇）。',
          reason: '前期一個正確開局決策能決定整局 3–5 層的容錯空間。',
          payoff: '減少中盤被迫走死胡同與斷券風險。',
        },
        {
          stage: '3–4 層｜開路與對策',
          choice: '依結局需求預留構想衝「失與得／打船」並補足防線潤滑位。',
          reason: '中盤是解鎖隱藏結局與度過鬼圖暴斃期的雙重關鍵。',
          payoff: '兼顧後續結局資格與陣容健康度。',
        },
        {
          stage: '5 層以後｜資源兌現',
          choice: '清倉商店、合出關鍵藏品／護盾並合理保留靈感給最終 Boss。',
          reason: '把所有長線資源在決戰前轉化為確定戰力。',
          payoff: '穩健收官本局所有目標結局。',
        },
      ],
    };
  }

  /**
   * Evaluate any two thoughts placed into 去偽存真 synthesis.
   * types: 'WISH' | 'INSPIRATION' | 'IDEA'
   * stars: 1 | 2 | 3
   */
  function evaluateSynthesisPair(typeA, starA, typeB, starB, endingKey, styleKey) {
    const a = typeA || 'WISH';
    const b = typeB || 'WISH';
    const sA = Math.max(1, Math.min(3, Number(starA) || 2));
    const sB = Math.max(1, Math.min(3, Number(starB) || 2));
    const sum = sA + sB;
    const isMimic = styleKey === 'mimic_no_encounter';
    const isBlue = styleKey === '蓝图测绘分队';
    const isMultiEnd = ['245', '24', '235', '135'].includes(endingKey || '');

    let tier = '尋常';
    if (sum >= 6) tier = '稀有';
    else if (sum >= 4) tier = '高級';

    let outcome = '';
    let verdict = '視情況合成';
    let verdictClass = 'mid';
    let reason = '';
    let payoff = '';

    const pair = [a, b].sort().join('+');
    if (pair === 'WISH+WISH') {
      outcome = `100% 收藏品（${tier}池二選一）`;
      verdict = '推薦合成';
      verdictClass = 'high';
      reason = isMimic
        ? '擬態學者分隊在雙遺願解讀時大幅提升稀有藏品產出，是無相遇流派取代國王套的核心引擎。'
        : '遺願留在身上只會推高思維負荷；雙遺願對合能把負資產穩定轉化為永久戰力（二星池也含枯木新枝等好物）。';
      payoff = isMultiEnd
        ? `為 ${endingKey} 連打補齊全屬性／減費／增傷核心藏品，顯著降低終局刮痧風險。`
        : '定向彌補藏品掉落臉黑問題，同時騰出思維負荷空間。';
    } else if (pair === 'INSPIRATION+INSPIRATION') {
      outcome = `100% 護盾（${tier}池）`;
      verdict = isMultiEnd ? '血急推薦／否則留靈感' : '視情況合成';
      verdictClass = 'mid';
      reason = '場上同時只能生效一個靈感。若即將打高壓緊急或血線健康，優先留強效靈感實戰開；若靈感溢出或進連戰前缺容錯，再對合護盾。';
      payoff = '多出確定護盾容錯，避免在最終連打或高危關卡因單次失誤直接斷線。';
    } else if (pair === 'IDEA+IDEA') {
      outcome = `100% 希望（${tier}池）`;
      verdict = '不建議對合';
      verdictClass = 'low';
      reason = isBlue
        ? '藍圖測繪分隊的構想是用來刷新與縱向開路的生命線，拿雙構想換希望極度虧損！'
        : isMultiEnd
          ? `${endingKey} 連打必須保留 5–6 構想給 4–5 層找失與得／打船與串商店，除非卡死核心精二否則絕對別對合。`
          : '構想稀缺度遠高於單次希望；多拐一個彎去打緊急戰或進商店的綜合收益高得多。';
      payoff = '省下構想用於開路與刷新，長期期望值遠勝直接換希望。';
    } else {
      const labelMap = { WISH: '收藏品', INSPIRATION: '護盾', IDEA: '希望' };
      outcome = `各 50% 機率：${labelMap[a]} ／ ${labelMap[b]}（${tier}池）`;
      const hasIdea = a === 'IDEA' || b === 'IDEA';
      if (hasIdea) {
        verdict = '不建議混入構想';
        verdictClass = 'low';
        reason = '混入構想去賭 50% 機率會損失寶貴的路線刷新／縱向開路權，高難連打尤其不划算。';
        payoff = '建議改拿雙遺願穩定出藏品，把構想留給關鍵層數開路。';
      } else {
        verdict = '視情況賭池';
        verdictClass = 'mid';
        reason = '遺願＋靈感為各半機率；若當下剛好急需騰出負荷且不挑藏品／護盾，才考慮混搭。';
        payoff = '快速降低思維負荷，但穩定度不如純「雙遺願」或純「雙靈感」。';
      }
    }

    return {
      sum,
      tier,
      outcome,
      verdict,
      verdictClass,
      reason,
      payoff,
    };
  }

  window.MacroAnalyzer = {
    formatTime,
    biliUrl,
    formatNoteHtml,
    explainDecision,
    synthesizeRunAnalysis,
    synthesizeVideoReview,
    synthesizeTruthStrategy,
    getEndingRouteGuide,
    evaluateSynthesisPair,
  };

  // Persistent customizable font-size controller (95% – 140%, default 115%)
  (function initFontScale() {
    const FONT_KEY = 'ceobe_font_scale_v1';
    const DEFAULT_SCALE = 1.15;
    const MIN_SCALE = 0.95;
    const MAX_SCALE = 1.40;
    const STEP = 0.05;

    function loadScale() {
      try {
        const raw = parseFloat(localStorage.getItem(FONT_KEY));
        if (Number.isFinite(raw) && raw >= MIN_SCALE && raw <= MAX_SCALE) {
          return Math.round(raw * 100) / 100;
        }
      } catch {}
      return DEFAULT_SCALE;
    }

    function applyScale(scale) {
      const clamped = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round(scale * 100) / 100));
      document.documentElement.style.setProperty('--font-scale', clamped.toFixed(2));
      document.documentElement.style.fontSize = `${(16 * clamped).toFixed(2)}px`;
      const valEl = document.getElementById('fontScaleVal');
      if (valEl) valEl.textContent = `${Math.round(clamped * 100)}%`;
      const decEl = document.getElementById('btnFontDec');
      const incEl = document.getElementById('btnFontInc');
      if (decEl) decEl.disabled = clamped <= MIN_SCALE + 0.001;
      if (incEl) incEl.disabled = clamped >= MAX_SCALE - 0.001;
      try {
        localStorage.setItem(FONT_KEY, clamped.toFixed(2));
      } catch {}
      return clamped;
    }

    let current = applyScale(loadScale());

    function bind() {
      const decEl = document.getElementById('btnFontDec');
      const incEl = document.getElementById('btnFontInc');
      const valEl = document.getElementById('fontScaleVal');
      applyScale(current);
      if (decEl) decEl.addEventListener('click', () => { current = applyScale(current - STEP); });
      if (incEl) incEl.addEventListener('click', () => { current = applyScale(current + STEP); });
      if (valEl) valEl.addEventListener('click', () => { current = applyScale(DEFAULT_SCALE); });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bind);
    } else {
      bind();
    }
  })();
})();
