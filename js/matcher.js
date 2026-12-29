// Similarity Matching Engine for Arknights IS Videos, Stages & Lineups
(function () {
  const JOB_LABELS_TW = {
    '先锋': '先鋒',
    '近卫': '近衛',
    '重装': '重裝',
    '狙击': '狙擊',
    '术师': '術師',
    '医疗': '醫療',
    '辅助': '輔助',
    '特种': '特種',
  };

  const BRANCH_LABELS_TW = {
    agent: '情報官',
    pioneer: '尖兵',
    charger: '衝鋒手',
    bearer: '執旗手',
    tactician: '戰術家',
    lord: '領主',
    centurion: '強攻手',
    musha: '武者',
    reaper: '收割者',
    librator: '解放者',
    instructor: '教官',
    sword: '劍豪',
    fighter: '鬥士',
    fearless: '無畏者',
    artsfghter: '術戰者',
    crusher: '重劍手',
    mercenary: '策士',
    protector: '鐵衛',
    guardian: '守護者',
    unyielding: '不屈者',
    artsprotector: '馭法鐵衛',
    duelist: '決戰者',
    shotprotector: '哨戒鐵衛',
    fastshot: '速射手',
    aoesniper: '炮手',
    closerange: '重射手',
    longrange: '神射手',
    reaperrange: '散射手',
    siegesniper: '攻城手',
    bombarder: '投擲手',
    hunter: '獵手',
    loopshooter: '迴環射手',
    corecaster: '中堅術師',
    splashcaster: '擴散術師',
    funnel: '馭械術師',
    mystic: '秘術師',
    chain: '鏈術師',
    blastcaster: '轟擊術師',
    phalanx: '陣法術師',
    primcaster: '本源術師',
    physician: '醫師',
    ringhealer: '群愈師',
    healer: '療養師',
    wandermedic: '行醫',
    incantationmedic: '咒愈師',
    chainhealer: '鏈愈師',
    slower: '凝滯師',
    underminer: '削弱者',
    bard: '吟遊者',
    blessing: '護佑者',
    summoner: '召喚師',
    craftsman: '工匠',
    ritualist: '巫役',
    executor: '處決者',
    pusher: '推擊手',
    hookmaster: '鉤索師',
    stalker: '伏擊客',
    merchant: '行商',
    trapper: '陷阱師',
    dollkeeper: '傀儡師',
    geek: '怪傑',
    skywalker: '巡空者',
    alchemist: '煉金師',
  };

  function jobTw(job) {
    return JOB_LABELS_TW[job] || job || '未知';
  }

  function branchTw(branch) {
    return BRANCH_LABELS_TW[branch] || branch || '';
  }

  function kindTw(kind) {
    if (!kind) return '普通';
    return String(kind)
      .replace('紧急', '緊急')
      .replace('首领', '首領')
      .replace('隐藏', '隱藏')
      .replace('特殊', '特殊');
  }

  function jaccard(setA, setB) {
    if (!setA.size && !setB.size) return 0;
    let inter = 0;
    for (const x of setA) {
      if (setB.has(x)) inter++;
    }
    const union = setA.size + setB.size - inter;
    return union > 0 ? inter / union : 0;
  }

  function buildStageMap(stages) {
    const map = new Map();
    for (const s of stages) map.set(s.id, s);
    return map;
  }

  function scoreVideo(video, ctx) {
    const {
      selectedStage,
      selectedLineup, // [{ name, skill }]
      operators,
      stageMap,
      mode, // 'balanced' | 'stage' | 'lineup'
    } = ctx;

    const videoStage = stageMap.get(video.stageId) || null;
    const vTeam = video.team || [];
    const vNames = new Set(vTeam.map(m => m.name));
    const userNames = new Set(selectedLineup.map(m => m.name));
    const userSkillMap = new Map(selectedLineup.map(m => [m.name, m.skill]));

    // ---- 1. Stage Score (0..1) ----
    let stageScore = 0;
    let exactStage = false;
    let sameStageName = false;
    let enemySim = 0;
    let sameKind = false;
    let sameTheme = false;

    if (selectedStage) {
      sameTheme = video.theme === selectedStage.theme;
      sameKind = kindTw(video.stageKind) === kindTw(selectedStage.kind);
      if (video.stageId && video.stageId === selectedStage.id) {
        exactStage = true;
        stageScore = 1.0;
        enemySim = 1.0;
      } else if (
        window.ZhNorm.normKey(video.stageName) === window.ZhNorm.normKey(selectedStage.name) &&
        sameTheme
      ) {
        sameStageName = true;
        stageScore = sameKind ? 0.94 : 0.86;
        enemySim = 0.9;
      } else {
        const sEnemies = new Set(selectedStage.enemyIds || []);
        const vEnemies = new Set((videoStage && videoStage.enemyIds) || []);
        enemySim = jaccard(sEnemies, vEnemies);
        stageScore =
          (sameTheme ? 0.18 : 0.0) +
          (sameKind ? 0.12 : 0.0) +
          enemySim * 0.7;
      }
    }

    // ---- 2. Lineup Score (0..1) ----
    let lineupScore = 0;
    const exactMatches = [];
    const skillMatches = [];
    const branchMatches = []; // { userOp, videoOp, branch }
    const missingFromUser = []; // in video but not exact/branch matched by user
    const unusedUserOps = new Set(userNames);

    if (selectedLineup.length > 0 && vTeam.length > 0) {
      const matchedVideoOps = new Set();

      // Exact operator matches
      for (const m of vTeam) {
        if (userNames.has(m.name)) {
          exactMatches.push(m.name);
          matchedVideoOps.add(m.name);
          unusedUserOps.delete(m.name);
          const uSkill = userSkillMap.get(m.name);
          if (uSkill && m.skill && Number(uSkill) === Number(m.skill)) {
            skillMatches.push(m.name);
          }
        }
      }

      // Branch / Role substitute matches (1-to-1 greedy)
      const availUserForBranch = [...unusedUserOps].map(n => operators[n]).filter(Boolean);
      for (const m of vTeam) {
        if (matchedVideoOps.has(m.name)) continue;
        const vOp = operators[m.name];
        if (!vOp) {
          missingFromUser.push(m.name);
          continue;
        }
        // Try same branch first
        let idx = availUserForBranch.findIndex(u => u.branch && vOp.branch && u.branch === vOp.branch);
        let matchLevel = 'branch';
        if (idx === -1 && vOp.job) {
          // Fallback: same profession & ground/ranged
          idx = availUserForBranch.findIndex(u => u.job === vOp.job && u.ground === vOp.ground);
          matchLevel = 'job';
        }
        if (idx !== -1 && matchLevel === 'branch') {
          const matchedUser = availUserForBranch.splice(idx, 1)[0];
          branchMatches.push({
            userOp: matchedUser.name,
            videoOp: m.name,
            branch: vOp.branch,
          });
          matchedVideoOps.add(m.name);
        } else {
          missingFromUser.push(m.name);
        }
      }

      const recallUser = exactMatches.length / selectedLineup.length;
      const recallVideo = exactMatches.length / vTeam.length;
      const branchCredit = branchMatches.length * 0.45;
      const skillCredit = skillMatches.length * 0.12;
      const exactJaccard = jaccard(userNames, vNames);

      // Weighted blend: rewards covering your lineup AND keeping video achievable
      lineupScore = Math.min(
        1.0,
        exactJaccard * 0.35 +
          recallVideo * 0.35 +
          recallUser * 0.25 +
          Math.min(0.25, branchCredit / Math.max(2, vTeam.length)) +
          Math.min(0.12, skillCredit / Math.max(1, exactMatches.length || 1))
      );
    } else if (vTeam.length > 0 && selectedLineup.length === 0) {
      // No lineup selected: give mild boost to curated videos with tactical notes
      lineupScore = video.sourceType === 'curated' ? 0.25 : (video.sourceType === 'boss' ? 0.18 : 0.08);
    }

    // ---- 3. Combine Total Score (0..100) ----
    let wStage = 0.52;
    let wLineup = 0.48;
    if (mode === 'stage') {
      wStage = 0.75;
      wLineup = 0.25;
    } else if (mode === 'lineup') {
      wStage = 0.25;
      wLineup = 0.75;
    }

    let total = 0;
    if (selectedStage && selectedLineup.length > 0) {
      total = (stageScore * wStage + lineupScore * wLineup) * 100;
      if (exactStage && exactMatches.length > 0) {
        total = Math.min(100, total + 4);
      }
    } else if (selectedStage) {
      total = (stageScore * 0.85 + lineupScore * 0.15) * 100;
    } else if (selectedLineup.length > 0) {
      total = lineupScore * 100;
    } else {
      // Default browse mode: prefer curated & boss cases with rich notes
      total =
        (video.sourceType === 'curated' ? 75 : video.sourceType === 'boss' ? 60 : 40) +
        Math.min(20, (video.points ? video.points.length : 0) * 1.5);
    }

    const score = Math.max(0, Math.min(100, Math.round(total)));

    // Build reason tags
    const reasons = [];
    if (exactStage) reasons.push({ type: 'stage-exact', text: '同關卡精準匹配' });
    else if (sameStageName) reasons.push({ type: 'stage-near', text: '同名關卡' });
    else if (selectedStage && enemySim >= 0.2) {
      reasons.push({ type: 'enemy-sim', text: `敵人相似 ${Math.round(enemySim * 100)}%` });
    } else if (selectedStage && sameTheme && sameKind) {
      reasons.push({ type: 'stage-kind', text: `同主題${kindTw(selectedStage.kind)}` });
    }

    if (selectedLineup.length > 0) {
      if (exactMatches.length > 0) {
        reasons.push({
          type: 'op-exact',
          text: `重疊 ${exactMatches.length}/${vTeam.length} 幹員`,
        });
      }
      if (skillMatches.length > 0) {
        reasons.push({
          type: 'skill-match',
          text: `技能吻合 ${skillMatches.length} 人`,
        });
      }
      if (branchMatches.length > 0) {
        reasons.push({
          type: 'branch-match',
          text: `同分支替代 ${branchMatches.length} 人`,
        });
      }
    }

    return {
      video,
      videoStage,
      score,
      stageScore,
      lineupScore,
      exactStage,
      sameStageName,
      enemySim,
      exactMatches,
      skillMatches,
      branchMatches,
      missingFromUser,
      reasons,
    };
  }

  function rankVideos(videos, ctx) {
    const results = [];
    const filterTheme = ctx.themeFilter || 'all';
    const filterSource = ctx.sourceFilter || 'all';
    const filterDiff = ctx.diffFilter || 'all';
    const minScore = Number(ctx.minScore || 0);
    const searchQ = (ctx.searchQuery || '').trim();

    for (const v of videos) {
      if (filterTheme !== 'all' && v.theme !== filterTheme) continue;
      if (filterSource !== 'all' && v.sourceType !== filterSource) continue;
      if (filterDiff === 'n18' && (v.difficulty === null || v.difficulty < 18)) continue;
      if (filterDiff === 'n15' && (v.difficulty === null || v.difficulty < 15)) continue;
      if (ctx.onlyBookmarked && !ctx.bookmarks.has(v.uid)) continue;
      if (searchQ) {
        const hay = [
          v.title,
          v.stageName,
          v.author,
          v.bv,
          v.takeaway,
          ...(v.team || []).map(m => m.name),
        ].join(' ');
        if (!window.ZhNorm.fuzzyIncludes(hay, searchQ)) continue;
      }

      const scored = scoreVideo(v, ctx);
      if (scored.score < minScore) continue;
      results.push(scored);
    }

    const sortBy = ctx.sortBy || 'score';
    results.sort((a, b) => {
      if (sortBy === 'lineup') {
        if (b.lineupScore !== a.lineupScore) return b.lineupScore - a.lineupScore;
        return b.score - a.score;
      }
      if (sortBy === 'stage') {
        if (b.stageScore !== a.stageScore) return b.stageScore - a.stageScore;
        return b.score - a.score;
      }
      if (sortBy === 'points') {
        const pa = (a.video.points || []).length;
        const pb = (b.video.points || []).length;
        if (pb !== pa) return pb - pa;
        return b.score - a.score;
      }
      // default: score
      if (b.score !== a.score) return b.score - a.score;
      if (b.exactStage !== a.exactStage) return b.exactStage ? 1 : -1;
      const ca = a.video.sourceType === 'curated' ? 1 : 0;
      const cb = b.video.sourceType === 'curated' ? 1 : 0;
      if (cb !== ca) return cb - ca;
      return (b.video.points || []).length - (a.video.points || []).length;
    });

    return results;
  }

  window.Matcher = {
    jobTw,
    branchTw,
    kindTw,
    buildStageMap,
    scoreVideo,
    rankVideos,
  };
})();
