// ── 일정 캘린더 (캘린더 탭) ───────────────────────────────────────────────────
// 일정 = 자동(버전 플래너의 현재·다음 버전 + 캐릭터 출시일 → 신캐 픽업) + 공유 일정(관리자 입력, 있으면 우선)
//        + 개인 일정 배지(더블클릭으로 찍던 것).
// 보기: 캘린더(월간, 일정 + 재화 기록) / 주차별 리스트. 게임을 고르면 달력 아래에 그 게임의 이 달 재화 기록(app.js ledgerMonthHtml).
// app.js의 전역 함수(getGameConfig·loadPlannerData·loadLedger·toLocalYMD …)를 쓴다 — app.js 다음에 로드.

var SCHED_KINDS = [
  { id: 'version',   label: '버전' },
  { id: 'pickup',    label: '픽업' },
  { id: 'gift',      label: '배포' },         // 무료 지급 캐릭터(characters.json의 gift) — 관리자 공식 일정 종류엔 없음
  { id: 'contents',  label: '콘텐츠' },
  { id: 'broadcast', label: '방송' },
  { id: 'pay',       label: '결제' }          // 내 결제 예정(월정액·패스) — 관리자 공식 일정 종류엔 없음
];
var SCHED_KIND_MAP = {};
SCHED_KINDS.forEach(function (k, i) { k.order = i; SCHED_KIND_MAP[k.id] = k; });
// 개인 배지(더블클릭) 종류 → 일정 종류
var SCHED_BADGE_KIND = { pickup: 'pickup', update: 'version', stream: 'broadcast', event: 'contents', offline: 'contents', release: 'version' };
var SCHED_WD = ['일', '월', '화', '수', '목', '금', '토'];
var SCHED_FAV_KEY = 'pickup_manager_schedfav';   // 관심(★) 픽업 — 계정 동기화되는 개인 데이터

var _schedView = (function () { try { return localStorage.getItem('pm_sched_view') === 'week' ? 'week' : 'month'; } catch (e) { return 'month'; } })();
var _schedHide = (function () { try { return JSON.parse(localStorage.getItem('pm_sched_hide')) || {}; } catch (e) { return {}; } })();   // 달력에서 끈 것: ev 일정, cur 재화
var _schedMonth = null;        // 보고 있는 달 'YYYY-MM' (null = 오늘이 속한 달)
var _schedFilter = 'all';      // 게임 필터: 'all' | gameId
var _schedSel = null;          // 상세를 연 날 'YYYY-MM-DD'
var _schedKindF = 'all';       // 주차별: 종류 필터
var _schedStatF = 'all';       // 주차별: all | new | rerun | live
var _schedOpenWeeks = null;    // 주차별: 펼친 주 {주 시작일: true} (null = 이번 주만 펼침)
var _schedHelp = false;        // 단축키 안내 펼침
var _schedEdit = null;         // 관리자: 편집 중인 공식 일정 (null = 편집 아님)
var _schedChars = {};          // gameId → 일정용 캐릭터 배열
var _schedLoading = {};

// ── 날짜 도우미 (모두 로컬 'YYYY-MM-DD') ──
function schedParse(ymd) { var p = String(ymd).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function schedAdd(ymd, n) { var d = schedParse(ymd); d.setDate(d.getDate() + n); return toLocalYMD(d); }
function schedDiff(a, b) { return Math.round((schedParse(b) - schedParse(a)) / 86400000); }   // b − a (일)
function schedToday() { return toLocalYMD(new Date()); }
function schedMd(ymd) { var p = String(ymd).split('-'); return (+p[1]) + '/' + (+p[2]); }
function schedWd(ymd) { return SCHED_WD[schedParse(ymd).getDay()]; }
function schedYmShift(ym, n) { var d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1); return toLocalYMD(d).slice(0, 7); }
function schedWeekStart(ymd) { return schedAdd(ymd, -schedParse(ymd).getDay()); }   // 일요일 시작
function schedEsc(s) { return ledgerEsc(s); }

function schedGameName(g) { var c = getGameConfig()[g]; return (c && c.name) || g; }
function schedGameIcon(g, cls) {
  return '<img class="' + (cls || 'sch-ic') + '" src="assets/icons/' + g + '/icon.webp" alt="" loading="lazy"'
    + ' onerror="if(this.src.indexOf(\'.png\')===-1){this.src=\'assets/icons/' + g + '/icon.png\'}else{this.style.visibility=\'hidden\'}">';
}
function schedEvIcon(ev, cls) {
  if (ev.image) return '<img class="' + (cls || 'sch-ic') + ' sch-ic--face" src="assets/images/' + ev.game + '/' + ev.image + '" alt="" loading="lazy">';
  return schedGameIcon(ev.game, cls);
}

// ── 일정용 캐릭터 로드 (characters.json + 사용자 저장본 병합 — 캐릭터 탭과 같은 규칙) ──
function schedEnsureChars(gameIds) {
  var v = (typeof assetVersion === 'function') ? assetVersion() : '', q = v ? '?v=' + v : '';
  return Promise.all(gameIds.map(function (g) {
    if (_schedChars[g] || !CARD_GRID_CONFIG[g]) return null;     // 카드 없는 게임(무한대 등)은 픽업 일정 없음
    if (!_schedLoading[g]) {
      _schedLoading[g] = fetch('data/games/' + g + '/characters.json' + q)
        .then(function (r) { return r.ok ? r.json() : []; })
        .catch(function () { return []; })
        .then(function (arr) { _schedChars[g] = mergeSavedCharacters(g, Array.isArray(arr) ? arr : []); });
    }
    return _schedLoading[g];
  }));
}

// 후반 시작일: 전반 기간(기본 21일)을 따로 정하지 않았으면, 그 버전 중간에 시작하는 최고 등급 픽업 날짜를 쓴다.
// 여러 명이면 21일째에 가장 가까운 날. 10일 넘게 벗어난 날은 후반 시작으로 보지 않음. 없으면 시작 + 전반 기간
function schedMidOf(g, start, end, halfDays) {
  var days = halfDays > 0 ? +halfDays : 21, mid = schedAdd(start, days);
  if (days === 21 && end) {
    var chars = _schedChars[g] || [], top = 0, perDay = {}, best = null;
    chars.forEach(function (c) { if (c.rarity > top) top = c.rarity; if (c.releaseDate) perDay[c.releaseDate] = (perDay[c.releaseDate] || 0) + 1; });
    chars.forEach(function (c) {
      var d = c.releaseDate;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '') || c.rarity !== top || perDay[d] > 3) return;
      var gap = Math.abs(schedDiff(mid, d));
      if (d <= start || d >= end || gap > 10) return;
      if (!best || gap < best.gap) best = { d: d, gap: gap };
    });
    if (best) return best.d;
  }
  return end && mid > end ? end : mid;
}

// ── 버전 구간: 직전·현재·다음 버전 [start, mid(후반 시작), end) ──
function schedVersionSpans(g) {
  var pd = loadPlannerData(g);
  if (!pd.version || !pd.startDate) return [];
  var curEnd = pd.endDate || plannerAutoEndDate(pd.startDate);
  var period = schedDiff(pd.startDate, curEnd) > 0 ? schedDiff(pd.startDate, curEnd) : 42;
  var nextEnd = pd.nextEndDate || plannerAutoEndDate(curEnd);
  var pv = String(pd.version).split('.'), prevVer = (+pv[1] > 0) ? (+pv[0]) + '.' + (+pv[1] - 1) : '';
  var spans = [];
  if (prevVer) spans.push({ ver: prevVer, start: schedAdd(pd.startDate, -period), end: pd.startDate, est: true, slot: 'prev' });
  spans.push({ ver: pd.version, start: pd.startDate, end: curEnd, est: !pd.endDate, slot: 'cur' });
  if (pd.nextVersion) spans.push({ ver: pd.nextVersion, start: curEnd, end: nextEnd, est: !pd.nextEndDate, slot: 'next' });
  spans.forEach(function (s) { s.mid = schedMidOf(g, s.start, s.end, pd.firstHalfDays); });
  return spans;
}
function schedSpanOf(spans, ymd) {
  for (var i = 0; i < spans.length; i++) if (spans[i].start <= ymd && ymd < spans[i].end) return spans[i];
  return null;
}

// ── 게임 하나의 일정 목록 ──
function schedEventsForGame(g) {
  var evs = [], spans = schedVersionSpans(g);
  spans.forEach(function (s) {
    evs.push({ game: g, kind: 'version', title: s.ver, version: s.ver, start: s.start, end: s.end, est: s.est, src: 'auto' });
  });
  // 신캐 픽업: 최고 등급 + 출시일 있는 캐릭터. 같은 날 4명 이상 = 게임 정식 출시(상시 캐릭터 포함) → 픽업 대신 '정식 출시' 일정 하나
  var chars = _schedChars[g] || [];
  var top = 0, perDay = {};
  chars.forEach(function (c) { if (c && typeof c.rarity === 'number' && c.rarity > top) top = c.rarity; });
  chars.forEach(function (c) { if (c && c.releaseDate) perDay[c.releaseDate] = (perDay[c.releaseDate] || 0) + 1; });
  Object.keys(perDay).forEach(function (d) {
    if (perDay[d] > 3 && /^\d{4}-\d{2}-\d{2}$/.test(d)) evs.push({ game: g, kind: 'version', title: '정식 출시', start: d, end: d, est: false, src: 'auto', launch: true });
  });
  chars.forEach(function (c) {
    // 복각 픽업(reruns)·무료 배포(gift): 첫 픽업 날짜(releaseDate)와 별개라 출시 판정·후반 시작일 계산엔 안 쓰임
    var base = c && { game: g, title: c.nameKo || c.name || c.id, charId: c.id, image: c.image || '', src: 'auto' };
    ((c && c.reruns) || []).concat((c && c.gift) || []).forEach(function (r) {
      var rs = schedSpanOf(spans, r.start);
      evs.push(Object.assign({}, base, { kind: r === c.gift ? 'gift' : 'pickup', rerun: r !== c.gift, version: rs ? rs.ver : '', start: r.start, end: r.end || r.start, est: !!r.est }));
    });
    if (!c || !c.releaseDate || !/^\d{4}-\d{2}-\d{2}$/.test(c.releaseDate)) return;
    if (top && c.rarity !== top) return;
    if (perDay[c.releaseDate] > 3) return;
    var sp = schedSpanOf(spans, c.releaseDate);
    // 실제 종료일(pickupEnd)이 데이터에 있으면 그 값, 없으면 버전 전반/후반으로 계산
    var end = c.pickupEnd > c.releaseDate ? c.pickupEnd : sp ? (c.releaseDate < sp.mid ? sp.mid : sp.end) : schedAdd(c.releaseDate, 21);
    evs.push({ game: g, kind: 'pickup', title: c.nameKo || c.name || c.id, charId: c.id, image: c.image || '',
      version: c.version || (sp ? sp.ver : ''), start: c.releaseDate, end: end, est: !!(c.dateEstimated || c.pickupEndEstimated), src: 'auto' });
  });
  // 공유 일정(관리자 입력): 같은 캐릭터의 자동 픽업은 공유 값으로 대체
  var shared = (window.getSharedSchedule ? window.getSharedSchedule() : []).filter(function (x) { return x && x.game === g && x.start && x.kind; });
  shared.forEach(function (x) {
    if (x.charId) evs = evs.filter(function (e) { return !(e.kind === 'pickup' && e.src === 'auto' && e.charId === x.charId
      && !!e.rerun === !!x.rerun && (!x.rerun || (e.start <= (x.end || x.start) && x.start <= e.end))); });   // 복각은 기간이 겹치는 것만
    var ch = x.charId ? chars.filter(function (c) { return c.id === x.charId; })[0] : null;
    evs.push({ game: g, kind: x.kind, title: x.title || (ch ? (ch.nameKo || ch.name) : ''), rawTitle: x.title || '', charId: x.charId || '', image: ch ? (ch.image || '') : '',
      version: x.version || '', start: x.start, end: x.end || x.start, rawEnd: x.end || '', est: !!x.est, rerun: !!x.rerun, memo: x.memo || '', src: 'shared', id: x.id });
  });
  // 결제 예정(오늘 이후만): 월정액 = 만료일, 버전 패스 = 재화 화면 패스 ⚙에서 '매 버전 구매' 켠 게임의 다음 버전 시작일
  var pass = loadPassData(g) || {}, today = schedToday(), paidKeys = {};
  loadLedger(g).forEach(function (l) { if (l && l.payKey) paidKeys[l.payKey] = 1; });
  var mEnd = loadMonthlyPassEndDate(g);
  if (/^\d{4}-\d{2}-\d{2}$/.test(mEnd) && mEnd >= today)
    evs.push({ game: g, kind: 'pay', title: '월정액 결제', start: mEnd, end: mEnd, est: false, src: 'pay', payType: 'monthly', price: +(pass.monthly && pass.monthly.price) || 5900 });
  if (pass.regular && pass.regular.auto) spans.forEach(function (s) {
    if (s.start < today) return;
    var pk = 'pass:' + s.ver;
    evs.push({ game: g, kind: 'pay', title: s.ver + ' 패스 결제', version: s.ver, start: s.start, end: s.start, est: s.est, src: 'pay', payType: 'pass',
      payKey: pk, paidDone: !!paidKeys[pk], price: +pass.regular.price || 12000 });
  });
  // 개인 일정 배지
  var badges = loadCalBadges(g);
  Object.keys(badges).forEach(function (ymd) {
    var arr = Array.isArray(badges[ymd]) ? badges[ymd] : [badges[ymd]];
    arr.forEach(function (tid) {
      var t = CAL_BADGE_MAP[tid]; if (!t) return;
      evs.push({ game: g, kind: SCHED_BADGE_KIND[tid] || 'contents', title: t.label, start: ymd, end: ymd, est: false, src: 'mine', badge: tid });
    });
  });
  evs.forEach(function (e) { e.key = [e.game, e.kind, e.charId || e.title, e.start].join('|'); });
  return evs;
}

function schedAllEvents() {
  var games = Object.keys(getGameConfig());
  if (_schedFilter !== 'all') games = games.filter(function (g) { return g === _schedFilter; });
  var all = [];
  games.forEach(function (g) { all = all.concat(schedEventsForGame(g)); });
  return all;
}
function schedSort(a, b) {
  return a.start < b.start ? -1 : a.start > b.start ? 1 : (SCHED_KIND_MAP[a.kind].order - SCHED_KIND_MAP[b.kind].order) || (a.end < b.end ? -1 : a.end > b.end ? 1 : 0);
}

// ── 관심(★) 픽업 → 버전 플래너 목표 캐릭터 수 ±1 ──
function schedLoadFavs() { try { var o = JSON.parse(localStorage.getItem(SCHED_FAV_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function schedSaveFavs(o) { try { localStorage.setItem(SCHED_FAV_KEY, JSON.stringify(o)); } catch (e) {} }
function schedToggleFav(key) {
  var ev = schedAllEventsUnfiltered().filter(function (e) { return e.key === key; })[0];
  var favs = schedLoadFavs(), pd, slot, msg;
  if (favs[key]) {
    var f = favs[key];
    delete favs[key];
    if (f.ver) {
      pd = loadPlannerData(f.game);
      slot = f.ver === pd.version ? 'cur' : f.ver === pd.nextVersion ? 'next' : null;
      if (slot && pd[slot] && pd[slot][f.half]) {
        pd[slot][f.half].charGoal = Math.max(0, (parseInt(pd[slot][f.half].charGoal) || 0) - 1);
        savePlannerData(f.game, pd);
        msg = f.ver + ' ' + (f.half === 'firstHalf' ? '전반' : '후반') + ' 목표 캐릭터 −1';
      }
    }
  } else if (ev) {
    var sp = schedSpanOf(schedVersionSpans(ev.game), ev.start);
    var entry = { game: ev.game, title: ev.title, start: ev.start, end: ev.end };
    if (sp && (sp.slot === 'cur' || sp.slot === 'next')) {
      var half = ev.start < sp.mid ? 'firstHalf' : 'secondHalf';
      pd = loadPlannerData(ev.game);
      pd[sp.slot][half].charGoal = (parseInt(pd[sp.slot][half].charGoal) || 0) + 1;
      savePlannerData(ev.game, pd);
      entry.ver = sp.ver; entry.half = half;
      msg = schedGameName(ev.game) + ' ' + sp.ver + ' ' + (half === 'firstHalf' ? '전반' : '후반') + ' 목표 캐릭터 +1';
    } else {
      msg = '관심 표시만 저장 — 버전 플래너는 현재·다음 버전만 계획합니다';
    }
    favs[key] = entry;
  }
  schedSaveFavs(favs);
  if (msg) schedToast(msg);
  renderCalendarTab();
}
// 관리자가 픽업 날짜를 고치면 일정 key(시작일 포함)가 바뀜 → 기간이 겹치는 같은 캐릭터의 관심 표시를 새 key로 옮김
// (안 옮기면 별이 꺼져 보이고, 다시 누르면 플래너 목표가 +1 중복). 목표를 올린 전반/후반(ver·half)은 그대로 둠
function schedMigrateFavs(evs) {
  var favs = schedLoadFavs(), live = {}, changed = false;
  evs.forEach(function (e) { live[e.key] = 1; });
  evs.forEach(function (e) {
    if (e.kind !== 'pickup' || favs[e.key]) return;
    var pre = [e.game, 'pickup', e.charId || e.title, ''].join('|');
    Object.keys(favs).some(function (k) {
      var f = favs[k];
      if (live[k] || k.indexOf(pre) !== 0 || !f || !(f.start <= e.end && e.start <= (f.end || f.start))) return false;
      f.start = e.start; f.end = e.end; favs[e.key] = f; delete favs[k]; changed = true;
      return true;
    });
  });
  if (changed) schedSaveFavs(favs);
}
function schedAllEventsUnfiltered() {
  var keep = _schedFilter; _schedFilter = 'all';
  try { return schedAllEvents(); } finally { _schedFilter = keep; }
}

function schedToast(text) {
  var t = document.getElementById('schedToast');
  if (!t) { t = document.createElement('div'); t.id = 'schedToast'; t.className = 'sch-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = text;
  t.classList.add('sch-toast--on');
  clearTimeout(schedToast._tm);
  schedToast._tm = setTimeout(function () { t.classList.remove('sch-toast--on'); }, 2600);
}

// ── 공통 조각 ──
function schedChip(kind, extra) {
  var k = SCHED_KIND_MAP[kind];
  return '<span class="sch-chip sch-chip--' + kind + (extra ? ' ' + extra : '') + '">' + k.label + '</span>';
}
function schedLabelChip(kind) { return '<span class="sch-lchip sch-chip--' + kind + '">' + SCHED_KIND_MAP[kind].label + '</span>'; }
// D-day: 시작 전 = 시작까지, 진행 중 = 종료까지, 끝남 = 종료
function schedDday(ev, today) {
  if (today < ev.start) return { txt: 'D-' + schedDiff(today, ev.start), cls: 'soon' };
  if (ev.end > today) { var n = schedDiff(today, ev.end); return { txt: n === 0 ? 'D-Day' : 'D-' + n, cls: 'live' }; }
  if (ev.end === today && ev.start !== ev.end) return { txt: '오늘 종료', cls: 'live' };
  if (ev.start === today) return { txt: '오늘', cls: 'live' };
  return { txt: '종료', cls: 'done' };
}
function schedRange(ev) {
  if (ev.start === ev.end) return schedMd(ev.start);
  return schedMd(ev.start) + ' ~ ' + schedMd(ev.end) + (ev.est ? '(예상)' : '');
}
function schedFavBtn(ev, favs) {
  if (ev.kind !== 'pickup') return '';
  var on = !!favs[ev.key];
  return '<button class="sch-fav' + (on ? ' sch-fav--on' : '') + '" data-fav="' + schedEsc(ev.key) + '" title="' + (on ? '관심 해제 (플래너 목표 −1)' : '관심 픽업 (플래너 목표 +1)') + '" aria-pressed="' + on + '">' + (on ? '★' : '☆') + '</button>';
}

// ── 요약 4칸 ──
function schedSummaryHtml(evs, today) {
  var startN = 0, endN = 0, weekN = 0;
  var ws = schedWeekStart(today), we = schedAdd(ws, 6);
  evs.forEach(function (e) {
    if (e.start === today) startN++;
    if (e.end === today && e.start !== e.end) endN++;
    if (e.start <= we && e.end >= ws) weekN++;
  });
  var ym = today.slice(0, 7), plan = 0;   // 이번 달 남은 결제 예정(월정액·패스)
  evs.forEach(function (e) { if (e.kind === 'pay' && !e.paidDone && e.start.slice(0, 7) === ym) plan += e.price; });
  var favs = schedLoadFavs(), nextFav = null;
  Object.keys(favs).forEach(function (k) {
    var f = favs[k]; if (!f || !f.start || (f.end || f.start) < today) return;
    if (!nextFav || f.start < nextFav.start) nextFav = f;
  });
  var favTxt = nextFav ? schedEsc(nextFav.title) + ' <span class="sch-sum-d">' + (today < nextFav.start ? 'D-' + schedDiff(today, nextFav.start) : '진행 중') + '</span>' : '-';
  var favSub = nextFav ? schedEsc(schedGameName(nextFav.game)) + (nextFav.ver ? ' · ' + nextFav.ver + ' ' + (nextFav.half === 'firstHalf' ? '전반' : '후반') : '') : '픽업 일정의 ☆를 누르면 플래너 목표로';
  return '<section class="sch-summary" aria-label="오늘·이번 주 요약">'
    + '<button class="sch-sum" data-act="today"><span class="sch-sum-l">오늘 일정</span><b class="sch-sum-v">시작 ' + startN + '건 · 마감 ' + endN + '건</b><span class="sch-sum-s">' + schedMd(today) + '(' + schedWd(today) + ')</span></button>'
    + '<button class="sch-sum" data-act="week"><span class="sch-sum-l">이번 주 진행 일정</span><b class="sch-sum-v">' + weekN + '건</b><span class="sch-sum-s">' + (_schedFilter === 'all' ? '전체 게임 기준' : schedEsc(schedGameName(_schedFilter)) + ' 기준') + '</span></button>'
    + '<div class="sch-sum"><span class="sch-sum-l">이번 달 결제 예정</span><b class="sch-sum-v">' + plan.toLocaleString() + '원</b><span class="sch-sum-s">월정액·패스</span></div>'
    + '<div class="sch-sum"><span class="sch-sum-l">다음 관심 픽업</span><b class="sch-sum-v">' + favTxt + '</b><span class="sch-sum-s">' + favSub + '</span></div>'
    + '</section>';
}

// ── 캘린더형 (월간) ──
function schedWdHtml() { return '<div class="sch-wd">' + SCHED_WD.map(function (w, ix) { return '<span' + (ix === 0 ? ' class="sch-wd--sun"' : ix === 6 ? ' class="sch-wd--sat"' : '') + '>' + w + '</span>'; }).join('') + '</div>'; }
function schedMonthHtml(evs, today) {
  var ym = _schedMonth, first = ym + '-01';
  var gridStart = schedWeekStart(first);
  var last = toLocalYMD(new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0));
  var weeks = Math.ceil((schedDiff(gridStart, last) + 1) / 7);
  var byStart = {};
  evs.forEach(function (e) { (byStart[e.start] = byStart[e.start] || []).push(e); });
  var byEnd = {};   // 마감일: 기간 있는 일정(픽업·콘텐츠 등)의 끝날. 버전은 끝날 = 다음 버전 시작이라 제외
  evs.forEach(function (e) { if (e.kind !== 'version' && e.end > e.start) (byEnd[e.end] = byEnd[e.end] || []).push(e.title); });
  var agg = {};   // 날짜별 재화. 게임을 고르면 획득·소모·뽑기권·과금, 전체면 과금만(게임마다 재화가 달라 못 더함)
  if (_schedFilter !== 'all') agg = ledgerAgg(_schedFilter).days;
  else Object.keys(getGameConfig()).forEach(function (g) {
    loadLedger(g).forEach(function (l) { if (l && l.price != null) { var k = ledgerYMD(l.ts); (agg[k] = agg[k] || { paid: 0 }).paid += l.price; } });
  });
  var cells = '';
  for (var i = 0; i < weeks * 7; i++) {
    var d = schedAdd(gridStart, i), list = (!_schedHide.ev && byStart[d] || []).slice().sort(schedSort);
    var kinds = {}; list.forEach(function (e) { kinds[e.rerun ? 'rerun' : e.kind] = 1; });
    var seen = {}, ic = [];   // 아이콘: 픽업은 캐릭터 얼굴, 나머지는 게임 아이콘 (중복 제거)
    list.forEach(function (e) { var k = e.image ? 'c' + e.game + e.image : 'g' + e.game; if (!seen[k]) { seen[k] = 1; ic.push(e); } });
    var more = ic.length > 4 ? '<span class="sch-more">+' + (ic.length - 3) + '</span>' : '';
    var cls = 'sch-cell' + (d.slice(0, 7) !== ym ? ' sch-cell--out' : '') + (d === today ? ' sch-cell--today' : '') + (d === _schedSel ? ' sch-cell--sel' : '');
    var dow = i % 7;
    var ag = _schedHide.cur ? null : agg[d], paid = ag ? ag.paid : 0, ends = _schedHide.ev ? [] : byEnd[d] || [];
    cells += '<button class="' + cls + '" data-ymd="' + d + '" aria-label="' + d + (list.length ? ' 일정 ' + list.length + '건' : '') + (ends.length ? ' 마감 ' + ends.length + '건' : '') + (ag && ag.gain ? ' 획득 ' + ag.gain.toLocaleString() : '') + (ag && ag.spend ? ' 소모 ' + ag.spend.toLocaleString() : '') + (paid ? ' 결제 ' + paid.toLocaleString() + '원' : '') + '">'
      + '<span class="sch-cell-top"><span class="sch-dnum' + (dow === 0 ? ' sch-dnum--sun' : dow === 6 ? ' sch-dnum--sat' : '') + '">' + (+d.slice(8)) + '</span>'
      + (d === today ? '<span class="sch-today">오늘</span>' : '')
      + '<span class="sch-cell-ics">' + ic.slice(0, ic.length > 4 ? 3 : 4).map(function (e) { return schedEvIcon(e, 'sch-cell-ic'); }).join('') + more + '</span></span>'
      + '<span class="sch-cell-chips">' + SCHED_KINDS.filter(function (k) { return kinds[k.id]; }).map(function (k) { return schedChip(k.id); }).join('')
      + (kinds.rerun ? '<span class="sch-chip sch-lchip--rerun">복각</span>' : '')
      + (ends.length ? '<span class="sch-chip sch-chip--end" title="마감: ' + schedEsc(ends.join(', ')) + '">마감' + (ends.length > 1 ? ' ' + ends.length : '') + '</span>' : '') + '</span>'
      + '<span class="sch-cell-amts">' + ledgerCellHtml(ag) + '</span></button>';
  }
  return schedWdHtml()
    + '<div class="sch-grid">' + cells + '</div>';
}

// ── 주차별 리스트 ──
function schedWeekHtml(evs, today) {
  var ym = _schedMonth, first = ym + '-01';
  var last = toLocalYMD(new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0));
  var favs = schedLoadFavs();
  var list = evs.filter(function (e) {
    if (_schedKindF !== 'all' && e.kind !== _schedKindF) return false;
    if (_schedStatF === 'new' && e.rerun) return false;
    if (_schedStatF === 'rerun' && !e.rerun) return false;
    if (_schedStatF === 'live' && !(e.start <= today && today <= e.end)) return false;
    return true;
  });
  var thisWeek = schedWeekStart(today);
  if (!_schedOpenWeeks) { _schedOpenWeeks = {}; _schedOpenWeeks[thisWeek] = true; _schedOpenWeeks[schedAdd(thisWeek, 7)] = true; }   // 기본: 이번 주 + 다음 주 펼침
  var html = '<div class="sch-filters">'
    + '<div class="sch-frow" role="group" aria-label="종류">' + [['all', '전체']].concat(SCHED_KINDS.map(function (k) { return [k.id, k.label]; })).map(function (o) {
      return '<button class="sch-fbtn' + (_schedKindF === o[0] ? ' sch-fbtn--on' : '') + '" data-kf="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div>'
    + '<div class="sch-frow" role="group" aria-label="상태">' + [['all', '전체'], ['new', '신규'], ['rerun', '복각'], ['live', '진행 중']].map(function (o) {
      return '<button class="sch-fbtn' + (_schedStatF === o[0] ? ' sch-fbtn--on' : '') + '" data-sf="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div></div>';
  var wsFirst = schedWeekStart(first), n = 0;
  for (var ws = wsFirst; ws <= last; ws = schedAdd(ws, 7)) {
    n++;
    var we = schedAdd(ws, 6);
    // 진행 중 필터는 '지금 진행 중'이라 이번 주에 몰아서, 나머지는 시작일이 그 주에 있는 일정
    var inWeek = list.filter(function (e) { return _schedStatF === 'live' ? ws === thisWeek : (e.start >= ws && e.start <= we); }).sort(schedSort);
    var open = !!_schedOpenWeeks[ws], isThis = ws === thisWeek;
    html += '<section class="sch-week' + (isThis ? ' sch-week--this' : '') + '">'
      + '<button class="sch-week-head" data-week="' + ws + '" aria-expanded="' + open + '">'
      + '<span class="sch-week-caret">' + (open ? '▾' : '▸') + '</span>'
      + '<b>' + (+ym.slice(5, 7)) + '월 ' + n + '주차</b>' + (isThis ? '<span class="sch-week-badge">이번 주</span>' : '')
      + '<span class="sch-week-cnt">' + inWeek.length + '건</span>'
      + '<span class="sch-week-range">' + schedMd(ws) + '–' + schedMd(we) + '</span></button>';
    if (open) {
      if (!inWeek.length) html += '<div class="sch-empty">이 주에 시작하는 일정이 없습니다.</div>';
      var byDay = {};
      inWeek.forEach(function (e) { var k = _schedStatF === 'live' ? today : e.start; (byDay[k] = byDay[k] || []).push(e); });
      Object.keys(byDay).sort().forEach(function (d) {
        html += '<div class="sch-wday"><div class="sch-wday-date">' + schedMd(d) + '(' + schedWd(d) + ')</div><div class="sch-wday-list">'
          + byDay[d].map(function (e) { return schedItemHtml(e, today, favs, false); }).join('') + '</div></div>';
      });
    }
    html += '</section>';
  }
  return html;
}

// 일정 한 줄(주차별·상세 공용). detail=true면 진행 막대·메모까지
function schedItemHtml(e, today, favs, detail) {
  var dd = schedDday(e, today);
  var prog = '';
  if (detail && e.start !== e.end && e.start <= today && today <= e.end) {
    var pct = Math.max(2, Math.min(100, Math.round(schedDiff(e.start, today) / Math.max(1, schedDiff(e.start, e.end)) * 100)));
    prog = '<div class="sch-prog"><span style="width:' + pct + '%"></span></div>';
  }
  var sub = schedEsc(schedGameName(e.game)) + ' · ' + schedRange(e) + (e.version && e.kind !== 'version' && e.kind !== 'pay' ? ' · ' + schedEsc(e.version) : '')
    + (e.price ? ' · ' + e.price.toLocaleString() + '원' : '');
  var payBtn = e.kind !== 'pay' ? '' : e.paidDone ? '<span class="sch-lchip sch-lchip--mine">기록됨</span>'
    : '<button class="sch-pay-btn" data-pay="' + schedEsc(e.key) + '" title="오늘 날짜로 재화 기록에 결제 금액 남기기">결제 기록</button>';
  return '<div class="sch-item">' + schedEvIcon(e, 'sch-item-ic')
    + '<div class="sch-item-main"><div class="sch-item-title"><b>' + schedEsc(e.kind === 'version' && /^\d+\.\d+$/.test(e.title) ? e.title + ' 버전' : e.title) + '</b>' + schedLabelChip(e.kind)
    + (e.rerun ? '<span class="sch-lchip sch-lchip--rerun">복각</span>' : '') + (e.src === 'mine' ? '<span class="sch-lchip sch-lchip--mine">내 일정</span>' : '') + '</div>'
    + '<div class="sch-item-sub">' + sub + '</div>' + prog
    + (detail && e.memo ? '<div class="sch-item-memo">' + schedEsc(e.memo) + '</div>' : '') + '</div>'
    + '<span class="sch-dday sch-dday--' + dd.cls + '">' + dd.txt + '</span>' + schedFavBtn(e, favs) + payBtn
    + (detail && window.IS_ADMIN && (e.src === 'shared' || (e.src === 'auto' && e.kind === 'pickup'))
      ? '<button class="sch-fav sch-edit" data-sedit="' + schedEsc(e.key) + '" aria-label="공식 일정 수정" title="공식 일정 수정(전원에게 반영)">✎</button>' : '')
    + '</div>';
}

// ── 관리자: 공식 일정 추가·수정 폼 (시트 안에 표시) ──
function schedEditHtml() {
  var x = _schedEdit, games = Object.keys(getGameConfig());
  var chars = (_schedChars[x.game] || []).slice().sort(function (a, b) { return (b.releaseDate || '') > (a.releaseDate || '') ? 1 : -1; });
  function opt(v, label, sel) { return '<option value="' + schedEsc(v) + '"' + (sel ? ' selected' : '') + '>' + schedEsc(label) + '</option>'; }
  function inp(name, label, type, val, attrs, wide) {
    return '<label class="sch-form-f' + (wide ? ' sch-form-wide' : '') + '"><span>' + label + '</span><input type="' + type + '" name="' + name + '" value="' + schedEsc(val || '') + '"' + (attrs || '') + '></label>';
  }
  function chk(name, label, on) { return '<label class="sch-form-check"><input type="checkbox" name="' + name + '"' + (on ? ' checked' : '') + '> ' + label + '</label>'; }
  return '<form class="sch-form" id="schForm" novalidate>'
    + '<div class="sch-sec-title">' + (x.id ? '공식 일정 수정' : '공식 일정 추가') + ' <span>모든 사용자에게 보여요</span></div>'
    + '<div class="sch-form-grid">'
    + '<label class="sch-form-f"><span>게임</span><select name="game">' + games.map(function (g) { return opt(g, schedGameName(g), g === x.game); }).join('') + '</select></label>'
    + '<label class="sch-form-f"><span>종류</span><select name="kind">' + SCHED_KINDS.filter(function (k) { return k.id !== 'pay' && k.id !== 'gift'; }).map(function (k) { return opt(k.id, k.label, k.id === x.kind); }).join('') + '</select></label>'
    + '<label class="sch-form-f sch-form-wide"><span>캐릭터</span><select name="charId">' + opt('', '없음 (제목 직접 입력)', !x.charId)
    + chars.map(function (c) { return opt(c.id, (c.nameKo || c.name || c.id) + (c.releaseDate ? ' · ' + c.releaseDate : ''), c.id === x.charId); }).join('') + '</select></label>'
    + inp('title', '제목', 'text', x.title, ' maxlength="60" placeholder="캐릭터를 고르면 비워도 돼요"', true)
    + inp('start', '시작', 'date', x.start, ' required')
    + inp('end', '종료', 'date', x.end, '')
    + inp('version', '버전', 'text', x.version, ' maxlength="12" placeholder="예: 3.4"')
    + '<div class="sch-form-f sch-form-checks">' + chk('est', '예상 날짜', x.est) + chk('rerun', '복각', x.rerun) + '</div>'
    + inp('memo', '메모', 'text', x.memo, ' maxlength="120"', true)
    + '</div><div class="sch-form-err" id="schFormErr" role="alert"></div>'
    + '<div class="sch-sheet-foot sch-form-btns">'
    + (x.id ? '<button type="button" class="sch-btn sch-btn--danger" data-sdel="1">삭제</button>' : '')
    + '<button type="button" class="sch-btn" data-scancel="1">취소</button>'
    + '<button type="submit" class="sch-btn sch-btn--primary">저장</button></div></form>';
}
function schedReadForm(f) {
  ['game', 'kind', 'charId', 'title', 'start', 'end', 'version', 'memo'].forEach(function (n) { _schedEdit[n] = String(f.elements[n].value || '').trim(); });
  _schedEdit.est = f.elements.est.checked; _schedEdit.rerun = f.elements.rerun.checked;
}
// 저장 전 검사 — 문제 없으면 '' 반환
function schedValidate(x) {
  var re = /^\d{4}-\d{2}-\d{2}$/;
  if (!getGameConfig()[x.game]) return '게임을 골라 주세요.';
  if (!SCHED_KIND_MAP[x.kind] || x.kind === 'pay') return '종류를 골라 주세요.';
  if (!re.test(x.start)) return '시작 날짜를 넣어 주세요.';
  if (x.end && !re.test(x.end)) return '종료 날짜 형식이 맞지 않아요.';
  if (x.end && x.end < x.start) return '종료 날짜가 시작 날짜보다 앞이에요.';
  if (!x.title && !x.charId) return '캐릭터를 고르거나 제목을 넣어 주세요.';
  return '';
}
function schedDbErr(e) {
  var m = (e && e.message) || '';
  return /relation|does not exist|schema cache/i.test(m) ? '공식 일정 테이블이 아직 없어요. Supabase에서 테이블 생성 SQL을 먼저 실행해 주세요.' : '저장 실패: ' + m;
}
function schedSubmitForm(f) {
  schedReadForm(f);
  var err = schedValidate(_schedEdit), box = f.querySelector('#schFormErr');
  if (err) { box.textContent = err; return; }
  if (!window.saveSharedSchedule) { box.textContent = '로그인 후 저장할 수 있어요.'; return; }
  var btn = f.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = '저장 중…';
  window.saveSharedSchedule(_schedEdit).then(function (r) {
    if (r && r.error) { btn.disabled = false; btn.textContent = '저장'; box.textContent = schedDbErr(r.error); return; }
    _schedEdit = null; schedToast('공식 일정을 저장했어요 — 모든 사용자에게 보여요'); renderCalendarTab();
  });
}
// 결제 예정 → 오늘 날짜로 원장에 결제 메모(price) 추가. 월정액은 만료일 +30일, 패스는 payKey로 '기록됨' 표시
function schedRecordPay(e) {
  var msg = schedGameName(e.game) + ' ' + e.title + ' ' + e.price.toLocaleString() + '원을 오늘 날짜 재화 기록에 남길까요?'
    + (e.payType === 'monthly' ? '\n월정액 만료일도 30일 늘어나요.' : '');
  if (!confirm(msg)) return;
  var arr = loadLedger(e.game), used = {}, ts = Date.now();
  arr.forEach(function (l) { if (l && l.ts != null) used[l.ts] = 1; });
  while (used[ts]) ts++;   // 같은 ts면 동기화 병합에서 한쪽이 사라짐
  var ne = { ts: ts, type: 'memo', memo: e.title, price: e.price };
  if (e.payKey) ne.payKey = e.payKey;
  arr.push(ne);
  saveLedger(e.game, arr);
  var extra = e.payType === 'monthly' ? ' · 만료일 ' + schedMd(extendMonthlyPass(e.game)) : '';
  schedToast(e.title + ' ' + e.price.toLocaleString() + '원 기록했어요' + extra);
  if (typeof renderSidebarSpend === 'function') renderSidebarSpend();
  renderCalendarTab();
}
function schedDeleteShared() {
  var x = _schedEdit;
  if (!x || !x.id || !window.deleteSharedSchedule) return;
  if (!confirm('이 공식 일정을 삭제할까요? 모든 사용자 화면에서 사라져요.')) return;
  window.deleteSharedSchedule(x.id).then(function (r) {
    if (r && r.error) { var b = document.getElementById('schFormErr'); if (b) b.textContent = schedDbErr(r.error); return; }
    _schedEdit = null; schedToast('공식 일정을 삭제했어요'); renderCalendarTab();
  });
}

// ── 날짜 상세 (아래에서 올라오는 창) ──
function schedSheetHtml(evs, today) {
  var d = _schedSel, favs = schedLoadFavs();
  var on = evs.filter(function (e) { return e.start <= d && d <= e.end; }).sort(function (a, b) {
    var sa = a.start === d ? 0 : 1, sb = b.start === d ? 0 : 1;   // 그날 시작하는 일정 먼저, 나머지는 빨리 끝나는 순
    return (sa - sb) || (a.end < b.end ? -1 : a.end > b.end ? 1 : schedSort(a, b));
  });
  var games = _schedFilter === 'all' ? Object.keys(getGameConfig()) : [_schedFilter];
  var rows = _schedFilter === 'all' ? [] : loadLedger(_schedFilter).filter(function (e) { return ledgerYMD(e.ts) === d; }).sort(function (a, b) { return b.ts - a.ts; });
  var rec = _schedFilter !== 'all' ? [] : games.map(function (g) {
    var n = 0, paid = 0;
    loadLedger(g).forEach(function (e) { if (ledgerYMD(e.ts) === d) { n++; if (e.price != null) paid += e.price; } });
    return n ? { g: g, n: n, paid: paid } : null;
  }).filter(Boolean);
  var addGame = _schedFilter !== 'all' ? _schedFilter : (appState.currentGame || games[0]);
  var top = '<div class="sch-sheet-backdrop" data-close="1"></div>'
    + '<section class="sch-sheet" role="dialog" aria-modal="true" aria-label="' + d + ' 상세">'
    + '<div class="sch-sheet-grab"></div>'
    + '<div class="sch-sheet-head"><div><h3>' + d + ' (' + schedWd(d) + ')</h3><span class="sch-sheet-sub">일정 및 재화 기록</span></div>'
    + '<button class="sch-sheet-x" data-close="1" aria-label="닫기">✕</button></div>'
    + '<div class="sch-sheet-body">';
  if (_schedEdit) return top + schedEditHtml() + '</div></section>';
  return top
    + '<div class="sch-sec-title">게임 일정 <span>' + on.length + '건</span></div>'
    + (on.length ? on.map(function (e) { return schedItemHtml(e, today, favs, true); }).join('') : '<div class="sch-empty">이 날 진행 중인 일정이 없습니다.</div>')
    + '<div class="sch-sec-title">재화 기록</div>'
    + (rows.length ? '<div class="ledger-list">' + rows.map(function (e) { return ledgerRowHtml(_schedFilter, e); }).join('') + '</div>' : rec.length ? rec.map(function (r) {
      return '<button class="sch-rec" data-rec="' + r.g + '">' + schedGameIcon(r.g, 'sch-item-ic') + '<span class="sch-rec-name">' + schedEsc(schedGameName(r.g)) + '</span>'
        + '<span class="sch-rec-n">' + r.n + '건' + (r.paid ? ' · 결제 ' + r.paid.toLocaleString() + '원' : '') + '</span><span class="sch-rec-go">기록 보기 ›</span></button>';
    }).join('') : '<div class="sch-empty">이 날 재화 기록이 없습니다.</div>')
    + '<div class="sch-sheet-foot"><button class="sch-btn sch-btn--primary" data-memo="' + addGame + '">＋ ' + schedEsc(schedGameName(addGame)) + ' 메모·결제 추가</button><button class="sch-btn" data-mine="' + addGame + '">＋ ' + schedEsc(schedGameName(addGame)) + '에 내 일정 표시</button>'
    + (window.IS_ADMIN ? '<button class="sch-btn sch-btn--admin" data-sadd="' + addGame + '">＋ 공식 일정 추가 (전원)</button>' : '') + '</div>'
    + '</div></section>';
}

// ── 캘린더 탭 그리기 ──
function renderCalendarTab() {
  var page = document.getElementById('ledgerPage');
  if (!page) return;
  var today = schedToday();
  if (!_schedMonth) _schedMonth = today.slice(0, 7);
  var games = Object.keys(getGameConfig());
  if (_schedFilter !== 'all' && games.indexOf(_schedFilter) === -1) _schedFilter = 'all';
  setThemeGame(_schedFilter === 'all' ? '' : _schedFilter);

  var head = '<div class="sch-toolbar">'
    + '<div class="sch-seg" role="group" aria-label="보기 방식">'
    + [['month', '캘린더'], ['week', '주차별 리스트']].map(function (o) {
      return '<button class="sch-seg-btn' + (_schedView === o[0] ? ' sch-seg-btn--on' : '') + '" data-view="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div>'
    + '<button class="sch-help-btn" data-help="1" aria-expanded="' + _schedHelp + '">? 단축키</button></div>'
    + (_schedHelp ? '<div class="sch-help"><b>단축키</b>'
      + '<span><kbd>[</kbd> 이전 달</span><span><kbd>]</kbd> 다음 달</span><span><kbd>T</kbd> 오늘로</span>'
      + '<span><kbd>V</kbd> 캘린더/주차 전환</span><span><kbd>Esc</kbd> 상세 닫기</span><span><kbd>?</kbd> 안내 펼침/접기</span></div>' : '');

  // 다시 그려도 보던 자리와 펼친 날짜를 유지
  var top = page.scrollTop, sheet = page.querySelector('.sch-sheet-body'), sheetTop = sheet ? sheet.scrollTop : 0;
  var openDays = [].map.call(page.querySelectorAll('.ledger-day-group[open]'), function (x) { return x.dataset.ymd; });
  if (!page.querySelector('.sch-wrap')) page.innerHTML = '<div class="sch-wrap"><div class="sch-loading">일정을 불러오는 중…</div></div>';
  schedEnsureChars(games).then(function () {
    if (!document.getElementById('ledgerPage')) return;
    var evs = schedAllEvents();
    schedMigrateFavs(evs);
    var y = +_schedMonth.slice(0, 4), m = +_schedMonth.slice(5, 7);
    // 게임 고르기는 위쪽 게임 줄이 맡는다. 한 게임만 볼 때는 전체로 돌아가는 버튼을 보여줌
    var filterSel = _schedFilter === 'all' ? '' : '<button class="sch-nav sch-filter-off" id="schAll"><span>' + schedEsc(schedGameName(_schedFilter)) + '만 보는 중 · </span>전체 보기</button>';
    var calHead = '<div class="sch-cal-head"><h2>' + y + '년 ' + m + '월</h2><div class="sch-cal-ctl">'
      + (_schedView === 'week' ? '' : [['ev', '일정'], ['cur', '재화']].map(function (o) {
        return '<button class="sch-fbtn' + (_schedHide[o[0]] ? '' : ' sch-fbtn--on') + '" data-show="' + o[0] + '" aria-pressed="' + !_schedHide[o[0]] + '">' + (_schedHide[o[0]] ? '' : '✓ ') + o[1] + '</button>';
      }).join('')) + filterSel
      + '<button class="sch-nav" data-nav="today">오늘</button>'
      + '<button class="sch-nav sch-nav--ic" data-nav="-1" aria-label="이전 달">‹</button>'
      + '<button class="sch-nav sch-nav--ic" data-nav="1" aria-label="다음 달">›</button></div></div>';
    var body = _schedView === 'week' ? schedWeekHtml(evs, today) : schedMonthHtml(evs, today);
    page.innerHTML = '<div class="sch-wrap">' + schedSummaryHtml(evs, today) + head
      + '<section class="sch-cal sch-cal--' + _schedView + '" aria-label="' + (_schedView === 'week' ? '주차별 리스트' : '월간 캘린더') + '">' + calHead + body + '</section>'
      + (_schedView === 'month' && _schedFilter !== 'all' && !_schedHide.cur ? ledgerMonthHtml(_schedFilter, _schedMonth) : '')
      + (_schedSel ? schedSheetHtml(evs, today) : '') + '</div>';
    schedBind(page, evs);
    page.querySelectorAll('.ledger-day-group').forEach(function (x) { x.open = openDays.indexOf(x.dataset.ymd) !== -1; });
    page.scrollTop = top;
    sheet = page.querySelector('.sch-sheet-body'); if (sheet) sheet.scrollTop = sheetTop;
  });
}

function schedSetView(v) {
  _schedView = v;
  try { localStorage.setItem('pm_sched_view', v); } catch (e) {}
  renderCalendarTab();
}
function schedToggleShow(k) {   // 달력의 일정(ev)·재화(cur) 켜고 끄기 — 이 기기에만 저장
  _schedHide[k] = !_schedHide[k];
  try { localStorage.setItem('pm_sched_hide', JSON.stringify(_schedHide)); } catch (e) {}
}
function schedGoMonth(n) {
  _schedMonth = schedYmShift(_schedMonth || schedToday().slice(0, 7), n);
  _schedOpenWeeks = null;
  renderCalendarTab();
}
function schedGoToday() {
  _schedMonth = schedToday().slice(0, 7); _schedOpenWeeks = null;
  renderCalendarTab();
}

function schedBind(page, evs) {
  page.querySelectorAll('[data-view]').forEach(function (b) { b.onclick = function () { schedSetView(this.dataset.view); }; });
  var hb = page.querySelector('[data-help]'); if (hb) hb.onclick = function () { _schedHelp = !_schedHelp; renderCalendarTab(); };
  page.querySelectorAll('[data-nav]').forEach(function (b) {
    b.onclick = function () { var v = this.dataset.nav; if (v === 'today') schedGoToday(); else schedGoMonth(+v); };
  });
  var gs = page.querySelector('#schAll');
  if (gs) gs.onclick = function () { _schedFilter = 'all'; schedSyncGameBar(); renderCalendarTab(); };
  page.querySelectorAll('.sch-cell').forEach(function (c) {
    c.onclick = function () { _schedSel = this.dataset.ymd; renderCalendarTab(); };
  });
  page.querySelectorAll('[data-week]').forEach(function (b) {
    b.onclick = function () { _schedOpenWeeks[this.dataset.week] = !_schedOpenWeeks[this.dataset.week]; renderCalendarTab(); };
  });
  page.querySelectorAll('[data-kf]').forEach(function (b) { b.onclick = function () { _schedKindF = this.dataset.kf; renderCalendarTab(); }; });
  page.querySelectorAll('[data-sf]').forEach(function (b) { b.onclick = function () { _schedStatF = this.dataset.sf; renderCalendarTab(); }; });
  page.querySelectorAll('[data-fav]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); schedToggleFav(this.dataset.fav); }; });
  page.querySelectorAll('[data-pay]').forEach(function (b) {
    b.onclick = function (ev) { ev.stopPropagation(); var e = evs.filter(function (x) { return x.key === b.dataset.pay; })[0]; if (e) schedRecordPay(e); };
  });
  page.querySelectorAll('[data-close]').forEach(function (b) { b.onclick = function () { _schedSel = null; _schedEdit = null; renderCalendarTab(); }; });
  // 관리자 공식 일정 편집
  page.querySelectorAll('[data-sadd]').forEach(function (b) {
    b.onclick = function () {
      _schedEdit = { id: null, game: this.dataset.sadd, kind: 'pickup', charId: '', title: '', version: '', start: _schedSel, end: '', est: false, rerun: false, memo: '' };
      renderCalendarTab();
    };
  });
  page.querySelectorAll('[data-sedit]').forEach(function (b) {
    b.onclick = function (ev) {
      ev.stopPropagation();
      var e = evs.filter(function (x) { return x.key === b.dataset.sedit; })[0];
      if (!e) return;
      // 자동 픽업은 id 없이 → 저장 시 새 공식 일정으로 추가되고 같은 캐릭터 자동 픽업을 대체
      _schedEdit = { id: e.src === 'shared' ? e.id : null, game: e.game, kind: e.kind, charId: e.charId || '', title: e.src === 'shared' ? e.rawTitle : '',
        version: e.version || '', start: e.start, end: e.src === 'shared' ? e.rawEnd : e.end, est: !!e.est, rerun: !!e.rerun, memo: e.memo || '' };
      renderCalendarTab();
    };
  });
  var sf = page.querySelector('#schForm');
  if (sf) {
    sf.elements.game.onchange = function () { schedReadForm(sf); _schedEdit.charId = ''; renderCalendarTab(); };   // 게임 바꾸면 캐릭터 목록 다시
    sf.onsubmit = function (ev) { ev.preventDefault(); schedSubmitForm(sf); };
    sf.querySelector('[data-scancel]').onclick = function () { _schedEdit = null; renderCalendarTab(); };
    var del = sf.querySelector('[data-sdel]'); if (del) del.onclick = schedDeleteShared;
  }
  page.querySelectorAll('[data-act]').forEach(function (b) {
    b.onclick = function () {
      if (this.dataset.act === 'week') { _schedMonth = schedToday().slice(0, 7); _schedOpenWeeks = null; _schedStatF = 'all'; schedSetView('week'); }
      else { _schedMonth = schedToday().slice(0, 7); _schedSel = schedToday(); renderCalendarTab(); }
    };
  });
  page.querySelectorAll('[data-rec]').forEach(function (b) {
    b.onclick = function () {
      _schedFilter = appState.currentGame = _currencyTab = this.dataset.rec; schedSyncGameBar();   // 날짜 창은 그대로 두고 그 게임 내역을 보여줌
      renderCalendarTab();
    };
  });
  page.querySelectorAll('[data-show]').forEach(function (b) { b.onclick = function () { schedToggleShow(this.dataset.show); renderCalendarTab(); }; });
  // 재화 기록 추가·수정·삭제 (app.js)
  if (_schedFilter !== 'all') _ledgerGame = _schedFilter;
  page.querySelectorAll('[data-memo]').forEach(function (b) { b.onclick = function () { _ledgerGame = this.dataset.memo; ledgerAddMemo(); }; });
  page.querySelectorAll('.ledger-memo-btn').forEach(function (b) { b.onclick = function () { ledgerSetMemo(+this.dataset.ts); }; });
  page.querySelectorAll('.ledger-del-btn').forEach(function (b) { b.onclick = function () { ledgerDelete(+this.dataset.ts); }; });
  var ve = page.querySelector('#lvbEditVer'); if (ve) ve.onclick = function () { openPlannerConfigModal(_schedFilter); };
  page.querySelectorAll('[data-mine]').forEach(function (b) {
    b.onclick = function () { openCalBadgeMenu(this.dataset.mine, _schedSel); };
  });
}

// 게임 줄의 선택 표시를 캘린더 필터와 맞춤 (전체면 선택 없음)
function schedSyncGameBar() {
  document.querySelectorAll('#gameList .game-card').forEach(function (c) { c.classList.toggle('active', c.dataset.game === _schedFilter); });
}

// 단축키 — 캘린더 탭이 보일 때만, 입력 중이 아닐 때
document.addEventListener('keydown', function (e) {
  var tab = document.getElementById('tabLedger');
  if (!tab || tab.style.display === 'none' || e.ctrlKey || e.metaKey || e.altKey) return;
  var t = e.target, tag = t && t.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
  if (document.querySelector('.char-detail-overlay')) return;   // 모달 열려 있으면 무시
  var k = e.key;
  if (_schedEdit && k !== 'Escape') return;   // 편집 중엔 Esc만 (입력값 날아가지 않게)
  if (k === '[') schedGoMonth(-1);
  else if (k === ']') schedGoMonth(1);
  else if (k === 't' || k === 'T') schedGoToday();
  else if (k === 'v' || k === 'V') schedSetView(_schedView === 'week' ? 'month' : 'week');
  else if (k === '?') { _schedHelp = !_schedHelp; renderCalendarTab(); }
  else if (k === 'Escape' && _schedEdit) { _schedEdit = null; renderCalendarTab(); }
  else if (k === 'Escape' && _schedSel) { _schedSel = null; renderCalendarTab(); }
  else return;
  e.preventDefault();
});
