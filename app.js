// ── STATE ─────────────────────────────────────────────────────────────────────

var appState = {
  config: null,
  currentGame: null,
  characters: [],
  rosters: {}
};

// ── INTERNAL ──────────────────────────────────────────────────────────────────
// Section 9: Character Detail Modal state

var _detailCharId = null;
var _detailChar   = null;
var _detailDraft  = null;

var _charEdits    = {};
var _charAdds     = [];
var _editCharId   = null;
var _editDraft    = null;
var _editIsCreate = false;

var CHAR_ROLES    = ['attack', 'stun', 'anomaly', 'support', 'defense', 'rupture'];
var CHAR_ELEMENTS = ['physical', 'fire', 'ice', 'electric', 'ether', 'wind'];
// 라벨은 전 게임 공통(키가 게임별로 달라 충돌 없음). 실제 옵션 목록은 편집 모달에서 현재 게임 데이터로 파생한다.
var CHAR_ROLE_LABELS = {
  attack: '강공', stun: '격파', anomaly: '이상', support: '지원', defense: '방어', rupture: '명파', armorer: '단조', // ZZZ 특성
  nihility: '공허', remembrance: '기억', erudition: '지식', hunt: '수렵', destruction: '파멸',
  harmony: '화합', preservation: '보존', abundance: '풍요', elation: '환락',                                  // HSR 운명
  vanguard: '뱅가드', striker: '스트라이커', defender: '디펜더', guard: '가드', caster: '캐스터',             // 엔드필드 클래스
  sword: '장검', broadblade: '대검', pistols: '권총', gauntlets: '권갑', rectifier: '음율기'                  // 명조 무기
};
var CHAR_ELEMENT_LABELS = {
  physical: '물리', fire: '불', ice: '얼음', electric: '전기', ether: '에테르', wind: '바람', lumiflux: '광휘', // 공통/ZZZ
  thunder: '번개', quantum: '양자', imaginary: '허수',                                                        // HSR
  aero: '기류', glacio: '냉기', fusion: '작열', havoc: '파멸', electro: '전도', spectro: '회절',              // 명조
  nature: '자연'                                                                                              // 엔드필드
};

// ── Game Meta (icon colors & abbreviations) ───────────────────────────────────

var GAME_META = {
  zzz:      { iconText: 'ZZ', iconBg: '#1a0f2e', iconColor: '#fbbf24' },
  hsr:      { iconText: 'SR', iconBg: '#1a1040', iconColor: '#a78bfa' },
  wuwa:     { iconText: 'WW', iconBg: '#0a1f1a', iconColor: '#34d399' },
  endfield: { iconText: 'EF', iconBg: '#0d1f0a', iconColor: '#4ade80' },
  nte:      { iconText: 'NE', iconBg: '#0f1a2e', iconColor: '#60a5fa' },
  silverpalace: { iconText: 'SP', iconBg: '#1f1414', iconColor: '#f0a8a0' },
  ananta:   { iconText: 'AN', iconBg: '#2a0f12', iconColor: '#f87171' }
};

// ── Currency ──────────────────────────────────────────────────────────────────

var _currencyTab      = null;
var _charCustomOrder  = null;

// 카드 그리드를 지원하는 게임과 게임별 표시 설정.
// iconExt: 등급/역할/속성 아이콘 파일 확장자 (zzz는 webp, hsr은 StarRailRes png)
// rarityIcon: 등급 아이콘 파일(rarity_S 등) 보유 여부 — hsr은 없음(5성만 표시라 불필요)
// minRarity: 카드로 표시할 최소 등급 — hsr은 5성만, zzz는 전체
// iconBackdrop: 아이콘 뒤 반투명 검은 배경 (배경 없는 흰색 문양 아이콘의 시인성 확보용)
// roleField: 역할 아이콘에 쓸 필드 (명조는 role이 없어 무기 종류를 대신 표시)
// excludeNamePattern: 카드에서 제외할 플레이어 아바타 계열 이름 패턴
var CARD_GRID_CONFIG = {
  zzz:      { iconExt: '.webp', rarityIcon: true,  minRarity: 0, iconBackdrop: false },
  hsr:      { iconExt: '.png',  rarityIcon: false, minRarity: 5, iconBackdrop: true },
  wuwa:     { iconExt: '.png',  rarityIcon: false, minRarity: 5, iconBackdrop: true, roleField: 'weaponType', excludeNamePattern: /^Rover:/i },
  endfield: { iconExt: '.png',  rarityIcon: false, minRarity: 5, iconBackdrop: true, excludeNamePattern: /^Endministrator/i },
  nte:      { iconExt: '.svg',  rarityIcon: false, minRarity: 4, iconBackdrop: true, roleField: '_noRoleIcon' },
  // 실버 팰리스: 출시 전(2026-12-14)이라 등급·속성·역할 미공개 → 아이콘 없이 카드만
  silverpalace: { iconExt: '.png', rarityIcon: false, minRarity: 0, iconBackdrop: true, roleField: '_noRoleIcon' }
};
// 서버 /api/sync-characters 가 자동 동기화(신규 캐릭터/이미지/아이콘/출시일)를
// 지원하는 게임 목록 — server.js의 SYNC_HANDLERS와 맞춰서 관리한다.
var CARD_SYNC_GAMES = ['hsr', 'wuwa', 'endfield'];
function isCardGridGame(gameId) { return !!CARD_GRID_CONFIG[gameId]; }

// 출시 여부는 releaseDate가 있으면 오늘 날짜와 비교해 동적으로 판단한다.
// (저장된 isReleased 값은 날짜가 지나도 안 바뀌므로, 출시 예정 딱지가 자동으로 떨어지도록)
// 단 추정 날짜(dateEstimated)는 날짜가 지나도 자동 출시 처리하지 않는다 — 확정 전엔 isReleased를 따름(추정이 틀려 미출시 캐릭이 '출시'로 뜨던 문제)
function charIsReleased(dc) {
  if (dc && dc.releaseDate && !dc.dateEstimated) {
    var r = /^\d{8}$/.test(dc.releaseDate)
      ? dc.releaseDate.slice(0, 4) + '-' + dc.releaseDate.slice(4, 6) + '-' + dc.releaseDate.slice(6)
      : dc.releaseDate;
    return r <= toLocalYMD(new Date());
  }
  return !dc || dc.isReleased !== false;
}
var _cardDragging     = false;
var _gameDragging     = false;
var _cardHintDismissed = (function() { try { return localStorage.getItem('pm_card_hint_off') === '1'; } catch(e) { return false; } })();
var _cardQuery = '';          // 보유 캐릭터: 이름 검색어
var _cardOwnedOnly = false;   // 보유 캐릭터: 보유만 보기
var _passOpen = false;        // 재화 탭: 월정액·패스 구성 펼침
var _plannerCurHalf  = 'first';
var _plannerNextHalf = 'first';
var _plannerCurOpen  = false;
var _plannerNextOpen = false;

var DEFAULT_PASS_DATA = {
  zzz: {
    monthly: { composition: '모노크롬 300 + 폴리크롬 2,700', conversion: '18.75뽑' },
    regular: { composition: '폴리크롬 총 1,480 상당',         conversion: '9.25뽑'  }
  },
  hsr: {
    monthly: { composition: '오래된 꿈 300 + 성옥 2,700',    conversion: '18.75뽑' },
    regular: { composition: '성옥 680 + 전용 티켓 4장',       conversion: '8.25뽑'  }
  },
  wuwa: {
    monthly: { composition: '달빛 300 + 별의 소리 2,700',     conversion: '18.75뽑' },
    regular: { composition: '별의 소리 680 + 한정권 5장',     conversion: '9.25뽑'  }
  },
  endfield: {
    monthly: { composition: '오리지오메트리 12 + 오로베릴 6,000', conversion: '13.8뽑' },
    regular: { composition: '오리지오메트리 총 36 + 무기고 티켓 2,400', conversion: '캐릭터 5.4뽑 + 무기 약 10뽑' }
  },
  nte: {
    monthly: { composition: '이상수정 300 + 2,700 (매일 90×30)', conversion: '18.75뽑' },
    regular: { composition: '환석 680 + 무기 선택권 (추정)',        conversion: '약 9뽑'   }
  }
};

var CURRENCY_CONFIG = {
  zzz: {
    name: '젠레스 존 제로',
    currencies: [
      { id: 'monochrome',    name: '모노크롬',          icon: 'assets/icons/zzz/zz1.webp', rate: 160, desc: '160개 = 1뽑', note: null, type: 'common'    },
      { id: 'polychrome',    name: '폴리크롬',          icon: 'assets/icons/zzz/zz2.webp', rate: 160, desc: '160개 = 1뽑', note: null, type: 'common'    },
      { id: 'limitedTicket', name: '기밀 마스터 테이프', icon: 'assets/icons/zzz/zz3.webp', rate: 1,   desc: '1개 = 1뽑',   note: null, type: 'common'    }
    ]
  },
  hsr: {
    name: '붕괴: 스타레일',
    currencies: [
      { id: 'olddream',    name: '오래된 꿈',        icon: 'assets/icons/hsr/hsr1.webp', rate: 160, desc: '160개 = 1뽑', note: null, type: 'common' },
      { id: 'jade',        name: '성옥',            icon: 'assets/icons/hsr/hsr2.webp', rate: 160, desc: '160개 = 1뽑', note: null, type: 'common' },
      { id: 'limitedPass', name: '별의 궤도 전용티켓', icon: 'assets/icons/hsr/hsr3.webp', rate: 1,   desc: '1개 = 1뽑',   note: null, type: 'common' }
    ]
  },
  wuwa: {
    name: '명조: 워더링 웨이브',
    currencies: [
      { id: 'moonlight',   name: '달빛',          icon: 'assets/icons/wuwa/ww1.webp', rate: 160, desc: '160개 = 1뽑', note: null, type: 'common'    },
      { id: 'astrite',     name: '별의 소리',      icon: 'assets/icons/wuwa/ww2.webp', rate: 160, desc: '160개 = 1뽑', note: null, type: 'common'    },
      { id: 'limitedTide', name: '금빛 파도의 무늬', icon: 'assets/icons/wuwa/ww3.webp', rate: 1,   desc: '1개 = 1뽑',   note: null, type: 'character' },
      { id: 'tideRipple',  name: '울린 조수의 무늬', icon: 'assets/icons/wuwa/ww4.webp', rate: 1,   desc: '1개 = 1뽑',   note: null, type: 'weapon'    }
    ]
  },
  endfield: {
    name: '아크나이츠: 엔드필드',
    currencies: [
      { id: 'derivedOriginium', name: '파생 오리지늄',      icon: 'assets/icons/endfield/ef0.webp', rate: 500, desc: '500개 = 1뽑', note: null, type: 'common'    },
      { id: 'crystal',          name: '오로베릴',          icon: 'assets/icons/endfield/ef1.webp', rate: 500, desc: '500개 = 1뽑', note: null, type: 'common'    },
      { id: 'limitedPermit',    name: '헤드헌팅 채용 허가증', icon: 'assets/icons/endfield/ef2.webp', rate: 1,   desc: '1개 = 1뽑',   note: null, type: 'character' },
      { id: 'armoryToken',      name: '무기고 증표',        icon: 'assets/icons/endfield/ef3.webp', rate: 198, desc: '198개 = 1뽑', note: null, type: 'weapon', pullValue: 594 }
    ]
  },
  nte: {
    name: '이환',
    currencies: [
      { id: 'nteCur1', name: '이상수정',   icon: 'assets/icons/nte/nte1.webp', rate: 160, desc: '160개 = 1뽑', note: null, type: 'common'    },
      { id: 'nteCur2', name: '환석',       icon: 'assets/icons/nte/nte2.webp', rate: 160, desc: '160개 = 1뽑', note: null, type: 'common'    },
      { id: 'nteCur3', name: '진실의 주사위', icon: 'assets/icons/nte/nte3.webp', rate: 1, desc: '1개 = 1뽑', note: null, type: 'character' },
      { id: 'nteCur4', name: '삼중 열쇠',   icon: 'assets/icons/nte/nte4.webp', rate: 1, desc: '10개 = 10뽑 (10개 단위)', note: null, type: 'weapon'    }
    ]
  },
  // 출시 전 게임 — 정식 재화 명칭·천장이 공개되면 채운다(지금은 + 재화 추가로 직접 입력)
  silverpalace: { name: '실버 팰리스', currencies: [] },
  ananta:       { name: '무한대',     currencies: [] }   // 캐릭터 가챠 없음(전원 스토리 획득) → 카드 없음
};

// supplyPulls: 버전별 배포 재화 = 버전당 무과금 수급(한정 캐릭터 배너용 뽑기, 월정액·패스·상시·무기전용 제외) — 출시·주년·새 시즌 버전 빼고 최근 버전 평균(2026-11).
//   명조 3.1·3.2·3.4~3.7(WuWaBuild) / 젠레스 2.1~2.3·3.2·3.3 / 엔드필드 1.1~1.6(Neptune Impact) / 이환 1.1·1.2·1.4(NTEBuild)
// monthlyPulls·passPulls: 버전당 월정액·패스로 더 받는 뽑수(같은 출처의 월정액/패스 시나리오 차이 + 게임별 패스 구성)
var GACHA_CONFIG = {
  zzz:      { charPity: 90, weaponPity: 80, pullCost: 160, packagePrice: 117800, packagePulls: 50, supplyPulls: 101, monthlyPulls: 23, passPulls: 9 },
  hsr:      { charPity: 90, weaponPity: 80, pullCost: 160, packagePrice: 117800, packagePulls: 50 },
  wuwa:     { charPity: 80, weaponPity: 80, pullCost: 160, packagePrice: 117800, packagePulls: 50, supplyPulls: 95, monthlyPulls: 24, passPulls: 9 },
  endfield: { charPity: 80, weaponPity: 80, pullCost: 160, packagePrice: 130000, packagePulls: 50, supplyPulls: 91, monthlyPulls: 17, passPulls: 5 },
  nte:      { charPity: 90, weaponPity: 80, pullCost: 160, packagePrice: 117800, packagePulls: 50, supplyPulls: 95, monthlyPulls: 23, passPulls: 8 }
};

// 뽑기 원가 — 깡트럭 뽑당 원 + 평균 명함/전무 뽑수(기댓값). 엔드필드는 재화 구조가 달라
// 뽑당 원가가 조금 높고, 전무는 대부분 부산물로 충당돼 실질 합계(sumAvg)를 따로 둔다.
var PULL_COST = {
  hsr:      { won: 2356, charAvg: 94, weaponAvg: 65 },
  zzz:      { won: 2356, charAvg: 94, weaponAvg: 65 },
  wuwa:     { won: 2356, charAvg: 87, weaponAvg: 55 },
  nte:      { won: 2356, charAvg: 70, weaponAvg: 60 },
  endfield: { won: 2600, charAvg: 79, weaponAvg: 56, sumAvg: 86, note: '전무는 대부분 부산물로 충당' }
};

// ── INTERNAL ──────────────────────────────────────────────────────────────────
// Section 1: Utilities

function getRosterKey(gameId) {
  return "pickup_manager_roster_" + gameId;
}

// ── INTERNAL ──────────────────────────────────────────────────────────────────
// Section 2: Data Loading

function loadConfig() {
  return fetch("data/config.json")
    .then(function(res) { return res.json(); })
    .catch(function(err) {
      console.error("config 로드 실패:", err);
      throw err;
    });
}

function loadGachaRules(gameId) {
  return fetch('data/gachaRules/' + gameId + '.json')
    .then(function(res) { return res.json(); })
    .catch(function() { return null; });
}

// 배포 버전(index.html의 app.js?v=…)을 읽어 데이터 fetch에 붙인다.
// 배포할 때마다 값이 바뀌므로, 카드 데이터(characters/meta/banner)가 배포 즉시
// 자동 갱신되고(브라우저 캐시 무효화), 배포 사이엔 캐시를 재사용한다.
function assetVersion() {
  try {
    var ss = document.getElementsByTagName('script');
    for (var i = 0; i < ss.length; i++) {
      var m = (ss[i].src || '').match(/[?&]v=(\d+)/);
      if (m) return m[1];
    }
  } catch (e) {}
  return '';
}

function loadGameData(gameId) {
  var v = assetVersion();
  var q = v ? '?v=' + v : '';
  return fetch("data/games/" + gameId + "/characters.json" + q)
    .then(function(res) { return res.json(); })
    .then(function(chars) { return { characters: chars }; })
    .catch(function(err) {
      console.error("게임 데이터 로드 실패 [" + gameId + "]:", err);
      throw err;
    });
}

function loadRoster(gameId) {
  try {
    var saved = localStorage.getItem(getRosterKey(gameId));
    if (saved) {
      return JSON.parse(saved);
    }
    return { gameId: gameId, updatedAt: new Date().toISOString(), characters: [] };
  } catch (err) {
    console.warn("로스터 로드 실패 [" + gameId + "]:", err);
    return { gameId: gameId, updatedAt: new Date().toISOString(), characters: [] };
  }
}

function syncRosterFromFile() {
  return fetch('data/user/roster.json')
    .then(function(res) {
      if (!res.ok) throw new Error('status ' + res.status);
      return res.json();
    })
    .then(function(data) {
      var games = data.games || {};
      var supported = (appState.config && appState.config.supportedGames) || ['zzz', 'hsr', 'wuwa', 'endfield'];
      var migrated = false;
      for (var i = 0; i < supported.length; i++) {
        var gid = supported[i];
        var gameData = games[gid] || { updatedAt: '', characters: [] };
        var hasJson = gameData.characters && gameData.characters.length > 0;

        var localRaw  = localStorage.getItem(getRosterKey(gid));
        var localData = null;
        var hasLocal  = false;
        if (localRaw) {
          try { localData = JSON.parse(localRaw); } catch (e) {}
          hasLocal = !!(localData && localData.characters && localData.characters.length > 0);
        }

        if (hasJson && hasLocal) {
          var jsonTime  = gameData.updatedAt  || '';
          var localTime = localData.updatedAt || '';
          if (localTime > jsonTime) {
            appState.rosters[gid] = localData;
            migrated = true;
          } else {
            appState.rosters[gid] = {
              gameId: gid,
              updatedAt: gameData.updatedAt || new Date().toISOString(),
              characters: gameData.characters
            };
            localStorage.setItem(getRosterKey(gid), JSON.stringify(appState.rosters[gid]));
          }
        } else if (hasJson) {
          appState.rosters[gid] = {
            gameId: gid,
            updatedAt: gameData.updatedAt || new Date().toISOString(),
            characters: gameData.characters
          };
          localStorage.setItem(getRosterKey(gid), JSON.stringify(appState.rosters[gid]));
        } else if (hasLocal) {
          appState.rosters[gid] = localData;
          migrated = true;
        }
      }
      if (migrated && IS_LOCAL_DEV) {
        fetch('http://localhost:3001/api/save-roster', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildRosterPayload())
        }).catch(function(err) {
          console.warn('[roster] migration 저장 실패:', err.message);
        });
        console.log('[roster] localStorage → roster.json migration 완료');
      }
    })
    .catch(function(err) {
      console.warn('[roster] roster.json 로드 실패, localStorage 사용:', err.message);
    });
}

// ── INTERNAL ──────────────────────────────────────────────────────────────────
// Section 3: Data Saving

var IS_LOCAL_DEV = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

function buildRosterPayload() {
  var now = new Date().toISOString();
  var supported = (appState.config && appState.config.supportedGames) || ['zzz', 'hsr', 'wuwa', 'endfield'];
  var games = {};
  for (var i = 0; i < supported.length; i++) {
    var gid = supported[i];
    if (appState.rosters[gid]) {
      games[gid] = {
        updatedAt: appState.rosters[gid].updatedAt || now,
        characters: appState.rosters[gid].characters || []
      };
    } else {
      games[gid] = { updatedAt: now, characters: [] };
    }
  }
  return { version: '1.0', updatedAt: now, games: games };
}

function saveRoster(gameId) {
  try {
    var roster = appState.rosters[gameId];
    roster.updatedAt = new Date().toISOString();
    localStorage.setItem(getRosterKey(gameId), JSON.stringify(roster));
  } catch (err) {
    console.error("로스터 저장 실패:", err);
  }
  if (!IS_LOCAL_DEV) return;   // roster.json 파일 저장은 로컬 개발 서버 전용 — 배포본에선 매번 실패 요청만 남김
  fetch('http://localhost:3001/api/save-roster', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildRosterPayload())
  }).catch(function(err) {
    console.warn('[roster] roster.json 저장 실패 (서버 미실행 시 정상):', err.message);
  });
}

// 전체 백업: pickup_manager_* 키 통째(메모·원장·재화·플래너·로스터·월정액 등 전부)
function exportPersonalSettings() {
  var keys = {};
  for (var i = 0; i < localStorage.length; i++) {
    var k = localStorage.key(i);
    if (k && k.indexOf('pickup_manager_') === 0) keys[k] = localStorage.getItem(k);
  }
  var settings = { version: 2, exportedAt: new Date().toISOString(), keys: keys };
  var blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
  var url  = URL.createObjectURL(blob);
  var a    = document.createElement('a');
  a.href     = url;
  a.download = 'pickup_backup_' + toLocalYMD(new Date()) + '.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// 불러온 재화 수량을 '지금 편집한 값'으로 표시 — 안 그러면 서버의 더 최근 _ts에 져서 복원이 무시됨
function restampCurrency(json) {
  try {
    var o = JSON.parse(json) || {}, now = Date.now();
    o._ts = {};
    Object.keys(o).forEach(function(id) { if (id !== '_ts') o._ts[id] = now; });
    return JSON.stringify(o);
  } catch (e) { return json; }
}

function importPersonalSettings() {
  var input   = document.createElement('input');
  input.type  = 'file';
  input.accept = '.json';
  input.onchange = function(e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(ev) {
      try {
        var settings = JSON.parse(ev.target.result);
        if (settings.keys) {
          // v2 전체 백업: pickup_manager_* 키 통째 복원 (setItem=현재 계정 Supabase에도 반영)
          if (!confirm('백업 파일 내용으로 현재 데이터를 덮어씁니다. 계속할까요?')) return;
          Object.keys(settings.keys).forEach(function(k) {
            if (k.indexOf('pickup_manager_') === 0) { try { localStorage.setItem(k, k.indexOf('pickup_manager_currency_') === 0 ? restampCurrency(settings.keys[k]) : settings.keys[k]); } catch(err) {} }
          });
          // 새로고침 전에 서버 업로드 완료를 기다림 — 안 그러면 디바운스 업로드가 안 뜨고 reload 시 옛 서버가 복원분을 덮음
          if (window.flushSync) {
            window.flushSync().then(function(ok) {
              if (ok) { alert('전체 백업을 복원했습니다(서버 반영 완료). 새로고침합니다.'); location.reload(); }
              else { alert('복원했지만 서버 업로드에 실패했습니다.\n인터넷 확인 후 잠시 뒤 자동 재시도됩니다. 성공 전엔 새로고침하지 마세요. (내용은 이 기기엔 이미 반영됨)'); }
            });
          } else { alert('전체 백업을 복원했습니다. 새로고침합니다.'); location.reload(); }
          return;
        }
        // v1 구버전 파일 호환 (로스터+재화만)
        if (settings.rosters) {
          Object.keys(settings.rosters).forEach(function(gid) { appState.rosters[gid] = settings.rosters[gid]; saveRoster(gid); });
          if (settings.currency) Object.keys(settings.currency).forEach(function(gid) {
            try { localStorage.setItem('pickup_manager_currency_' + gid, restampCurrency(JSON.stringify(settings.currency[gid]))); } catch(err) {}
          });
          if (isCardGridGame(appState.currentGame)) renderCardGrid();
          if (document.getElementById('tabCurrency').style.display !== 'none') renderCurrencyPage();
          alert('개인 설정을 불러왔습니다.');
          return;
        }
        alert('올바른 백업 파일이 아닙니다.');
      } catch(err) {
        alert('파일을 읽는 중 오류가 발생했습니다.');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

// ── INTERNAL ──────────────────────────────────────────────────────────────────
// Section 4: State Mutations

// 저장 목록(순서·사용자 생성)을 유지하며 source(characters.json)와 병합한다. (캐릭터 탭·일정 캘린더 공용)
// 게임별로 정본이 다르다:
//  - 동기화 게임(CARD_SYNC_GAMES: hsr/wuwa/endfield)은 "카드 데이터 갱신"으로
//    localStorage에 최신 데이터가 들어오므로 localStorage를 정본으로 유지한다.
//    (여기서 source로 덮으면 동기화된 이름/이미지가 리포 값으로 되돌아가 깨진다)
//  - 비동기 게임(nte/zzz)은 리포 source가 정본 → 기존 캐릭터도 source 최신값으로
//    대체해 이름·속성 정정(예: 잔코우→잔홍)이 캐시된 사용자에게도 반영되게 한다.
// 두 경우 모두: source에 새로 추가된 캐릭터는 append, 사용자 생성 캐릭터는 보존.
function mergeSavedCharacters(gameId, sourceChars) {
  var savedChars = loadCharactersFromLocalStorage(gameId);
  if (!savedChars || !savedChars.length) return sourceChars;
  var sourceWins = CARD_SYNC_GAMES.indexOf(gameId) === -1;
  var srcById = {}, used = {}, merged = [];
  for (var i = 0; i < sourceChars.length; i++) srcById[sourceChars[i].id] = sourceChars[i];
  for (var j = 0; j < savedChars.length; j++) {
    var sc = savedChars[j];
    if (!sc || used[sc.id]) continue;
    // 동기화 게임도 image는 리포 값 사용 — 이미지 파일명 변경(.png→.webp) 시 저장된 옛 이름이 덮어써 깨지는 것 방지
    // 출시 정보(날짜·출시 여부·추정 표시)도 리포 값 — 주간 자동 갱신이 검증해 고친 값이 캐시된 사용자에게도 반영되게
    var src = srcById[sc.id];
    if (src) merged.push(sourceWins ? src : Object.assign({}, sc, { image: src.image || sc.image, releaseDate: src.releaseDate || sc.releaseDate, isReleased: src.isReleased, dateEstimated: src.dateEstimated, pickupEnd: src.pickupEnd, pickupEndEstimated: src.pickupEndEstimated }));
    else merged.push(sc);  // 사용자 생성 캐릭터
    used[sc.id] = true;
  }
  for (var k = 0; k < sourceChars.length; k++) {
    if (!used[sourceChars[k].id]) { merged.push(sourceChars[k]); used[sourceChars[k].id] = true; }
  }
  return merged;
}

function setGame(gameId) {
  appState.currentGame = gameId;
  return loadGameData(gameId)
    .then(function(data) {
      if (appState.currentGame !== gameId) return;   // 그사이 다른 게임 선택됨 → 늦게 온 응답 무시
      appState.characters = mergeSavedCharacters(gameId, data.characters);

      appState.rosters[gameId] = loadRoster(gameId);   // 저장소가 정본(다른 기기 동기화분 반영) — saveRoster가 즉시 저장하므로 유실 없음

      _charCustomOrder = null; // 게임 전환 시 카드 순서 캐시 초기화 (게임별 저장 키가 다름)

      if (isCardGridGame(gameId)) {
        renderCardGrid();
      } else {
        renderPlaceholder("캐릭터를 선택하고 분석하기를 누르세요.");
      }
    })
    .catch(function() {
      renderError("게임 데이터를 불러오지 못했습니다.");
    });
}

function toggleRosterCharacter(characterId) {
  if (!appState.currentGame || !appState.rosters[appState.currentGame]) return;
  var roster = appState.rosters[appState.currentGame];
  var idx = -1;
  for (var i = 0; i < roster.characters.length; i++) {
    if (roster.characters[i].characterId === characterId) {
      idx = i;
      break;
    }
  }

  if (idx !== -1) {
    // 보유를 풀면 돌파·전무·메모도 함께 지워지므로, 적어 둔 것이 있으면 먼저 묻는다
    var had = roster.characters[idx];
    if ((had.dupeLevel || had.memo || had.isLeveledUp || (had.weapon && had.weapon.hasSignature)) &&
        !confirm('보유를 해제하면 이 캐릭터의 돌파·전무·육성·메모 기록이 지워집니다. 해제할까요?')) return;
    roster.characters.splice(idx, 1);
  } else {
    roster.characters.push({
      characterId: characterId,
      dupeLevel: 0,
      weapon: { hasSignature: false, refinement: 0 },
      isLeveledUp: false,
      memo: ''
    });
  }

  saveRoster(appState.currentGame);

  if (isCardGridGame(appState.currentGame)) {
    renderCardGrid();
  }
}

function loadCharCustomOrder(gameId) {
  try { return JSON.parse(localStorage.getItem('pickup_manager_char_order_' + gameId) || 'null'); } catch(e) { return null; }
}

function saveCharCustomOrder(gameId, order) {
  try { localStorage.setItem('pickup_manager_char_order_' + gameId, JSON.stringify(order)); } catch(e) {}
}

// ── INTERNAL ──────────────────────────────────────────────────────────────────
// Section 5: Analysis

// ── INTERNAL ──────────────────────────────────────────────────────────────────
// Section 6: Rendering

function renderGameSelect() {
  var config = getGameConfig();
  var list = document.getElementById('gameList');
  list.innerHTML = '';

  var gameIds = Object.keys(config);
  for (var i = 0; i < gameIds.length; i++) {
    var gameId = gameIds[i];
    var meta = GAME_META[gameId] || { iconText: gameId.slice(0, 2).toUpperCase(), iconBg: '#1a1a2e', iconColor: 'var(--muted)' };
    // 기본 게임은 icon.webp, 직접 추가한 게임은 icon.png일 수 있음 → webp 먼저(404 줄임), 없으면 png
    var iconInner = '<img src="assets/icons/' + gameId + '/icon.webp" alt="" '
      + 'style="width:100%;height:100%;object-fit:cover;border-radius:6px;" '
      + 'onerror="if(this.src.indexOf(\'.png\')===-1){this.src=\'assets/icons/' + gameId + '/icon.png\'}else{this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'}" />'
      + '<span style="display:none;width:100%;height:100%;align-items:center;justify-content:center;">' + meta.iconText + '</span>';
    var iconHtml = '<span class="game-card-icon" style="background:' + meta.iconBg + ';color:' + meta.iconColor + '">' + iconInner + '</span>';
    var btn = document.createElement('button');
    btn.className = 'game-card' + (gameId === appState.currentGame ? ' active' : '');
    btn.dataset.game = gameId;
    btn.draggable = !window.matchMedia || window.matchMedia('(pointer: fine)').matches;   // 터치 기기는 길게 누르기 방식(init의 touch)만 — 기본 드래그와 겹치지 않게
    btn.innerHTML = iconHtml + '<span class="game-card-name">' + escAttr(config[gameId].name || gameId) + '</span>';
    list.appendChild(btn);
  }
}

// 카드는 지우지 않고 숨기기만 한다 — 드래그 순서 저장이 화면의 전체 카드를 읽으므로, 빼면 숨은 카드의 순서가 사라짐
function applyCardFilter() {
  var q = _cardQuery.trim().toLowerCase(), shown = 0;
  document.querySelectorAll('#resultsPanel .char-card').forEach(function(c) {
    var ok = (!_cardOwnedOnly || c.classList.contains('owned')) && c.dataset.name.indexOf(q) !== -1;
    c.style.display = ok ? '' : 'none';
    if (ok) shown++;
  });
  var empty = document.getElementById('cardEmpty');
  if (empty) empty.style.display = shown ? 'none' : '';
}

function renderCardGrid() {
  var gameId  = appState.currentGame;
  var cfg     = CARD_GRID_CONFIG[gameId] || CARD_GRID_CONFIG.zzz;
  var imgBase = 'assets/images/' + gameId + '/';
  var _av = assetVersion(); var imgQ = _av ? '?v=' + _av : '';   // 배포 버전으로 이미지 캐시버스팅(교체 시 즉시 반영)
  var roster = appState.rosters[gameId] || { characters: [] };
  var ownedMap = {};
  for (var o = 0; o < roster.characters.length; o++) {
    ownedMap[roster.characters[o].characterId] = roster.characters[o];  // 돌파/전무 뱃지용 전체 엔트리
  }

  var html = '';

  if (!_cardHintDismissed) {
    html += '<div class="card-hint-bar" id="cardHintBar">' +
      '<span class="card-hint-item"><span class="card-hint-icon">👆</span> 클릭 — 보유 편집</span>' +
      '<span class="card-hint-sep">·</span>' +
      '<span class="card-hint-item"><span class="card-hint-icon">✌</span> 더블클릭 — 보유 토글</span>' +
      '<span class="card-hint-sep">·</span>' +
      '<span class="card-hint-item"><span class="card-hint-icon">✥</span> 드래그 — 순서 변경</span>' +
      '<button class="card-hint-close" id="cardHintClose">✕</button>' +
      '</div>';
  }

  if (_charCustomOrder === null) {
    _charCustomOrder = loadCharCustomOrder(gameId) || [];
  }

  // 게임별 최소 등급 필터 (hsr은 5성만, zzz는 전체)
  // 플레이어 아바타 항목(개척자/로버 등)은 카드에서 제외
  var sortedChars = appState.characters.filter(function(c) {
    var dc = _charEdits[c.id] ? Object.assign({}, c, _charEdits[c.id]) : c;
    if (((dc.name || '') + (dc.nameKo || '')).indexOf('{NICKNAME}') !== -1) return false;
    if (cfg.excludeNamePattern && cfg.excludeNamePattern.test(dc.name || '')) return false;
    return (dc.rarity || 5) >= cfg.minRarity;
  });
  if (_charCustomOrder.length > 0) {
    var orderMap = {};
    for (var oi = 0; oi < _charCustomOrder.length; oi++) orderMap[_charCustomOrder[oi]] = oi;
    sortedChars.sort(function(a, b) {
      var ia = orderMap[a.id] !== undefined ? orderMap[a.id] : -1;  // 커스텀 순서에 없는 신규 캐릭터는 최상단
      var ib = orderMap[b.id] !== undefined ? orderMap[b.id] : -1;
      return ia - ib;
    });
  } else {
    sortedChars.sort(function(a, b) {
      var da = _charEdits[a.id] ? Object.assign({}, a, _charEdits[a.id]) : a;
      var db = _charEdits[b.id] ? Object.assign({}, b, _charEdits[b.id]) : b;
      var ga = !charIsReleased(da) ? 0 : (da.releaseDate ? 1 : 2);
      var gb = !charIsReleased(db) ? 0 : (db.releaseDate ? 1 : 2);
      if (ga !== gb) return ga - gb;
      if (ga === 1) {
        var ra = /^\d{8}$/.test(da.releaseDate) ? da.releaseDate.slice(0,4)+'-'+da.releaseDate.slice(4,6)+'-'+da.releaseDate.slice(6) : da.releaseDate;
        var rb = /^\d{8}$/.test(db.releaseDate) ? db.releaseDate.slice(0,4)+'-'+db.releaseDate.slice(4,6)+'-'+db.releaseDate.slice(6) : db.releaseDate;
        if (ra > rb) return -1;
        if (ra < rb) return 1;
        if ((db.rarity || 0) !== (da.rarity || 0)) return (db.rarity || 0) - (da.rarity || 0);
        var oa = da.releaseOrder || 999999;
        var ob = db.releaseOrder || 999999;
        if (oa !== ob) return oa - ob;
      }
      var na = da.nameKo || da.name || '';
      var nb = db.nameKo || db.name || '';
      return na < nb ? -1 : na > nb ? 1 : 0;
    });
  }

  var ownedCount = sortedChars.filter(function(c) { return ownedMap[c.id]; }).length;
  html += '<div class="card-tools">' +
    '<input class="card-search" id="cardSearch" type="search" placeholder="캐릭터 이름 검색" aria-label="캐릭터 이름 검색" value="' + escAttr(_cardQuery) + '">' +
    '<button class="card-owned-btn' + (_cardOwnedOnly ? ' card-owned-btn--on' : '') + '" id="cardOwnedOnly" aria-pressed="' + _cardOwnedOnly + '">보유만 보기</button>' +
    '<span class="card-count">보유 <b>' + ownedCount + '</b> / ' + sortedChars.length + '</span></div>';

  html += '<div class="card-grid">';

  for (var i = 0; i < sortedChars.length; i++) {
    var char = sortedChars[i];
    var dc = _charEdits[char.id] ? Object.assign({}, char, _charEdits[char.id]) : char;
    var owned = ownedMap[char.id] ? true : false;

    var elementFile = dc.specialElement
      ? 'element_' + dc.specialElement + cfg.iconExt
      : (dc.element ? 'element_' + dc.element + cfg.iconExt : '');
    var rarityFile = !cfg.rarityIcon ? ''
      : dc.rarity === 5 ? 'rarity_S' + cfg.iconExt
      : (dc.rarity === 4 ? 'rarity_A' + cfg.iconExt : '');
    var roleVal = dc[cfg.roleField || 'role'];
    var roleFile = roleVal ? 'role_' + roleVal + cfg.iconExt : '';

    html += '<div class="char-card' + (owned ? ' owned' : '') + '" draggable="true" data-char-id="' + char.id + '" data-name="' + escAttr(((dc.nameKo || '') + ' ' + (dc.name || '')).toLowerCase()) + '">';
    if (dc.image) {
      html += '<img class="char-card-image" src="' + imgBase + escAttr(dc.image) + imgQ + '" alt="' + escAttr(dc.name) + '" loading="lazy" onerror="this.style.visibility=\'hidden\'">';
    } else {
      html += '<div class="char-card-image char-card-no-img"></div>';
    }
    var iconCls = 'char-card-icon' + (cfg.iconBackdrop ? ' char-card-icon--backdrop' : '');
    // 좌상단 스택: [랭크(ZZZ만)] → [출시예정] → [돌파] → [전무] 순. 랭크 없으면 출시예정이 최상단.
    html += '<div class="char-card-icons"><div class="char-card-icons-left">';
    if (rarityFile) html += '<img class="' + iconCls + '" src="' + imgBase + rarityFile + '" alt="" onerror="this.style.visibility=\'hidden\'">';
    if (!charIsReleased(dc)) html += '<span class="card-badge card-badge--upcoming">출시 예정</span>';
    if (owned) {
      var oe = ownedMap[char.id];
      html += '<span class="card-badge card-badge--dupe">' + ((oe.dupeLevel || 0) > 0 ? oe.dupeLevel + '돌' : '명함') + '</span>';
      if (oe.weapon && oe.weapon.hasSignature) html += '<span class="card-badge card-badge--weapon">전무R' + (oe.weapon.refinement || 1) + '</span>';   // 전무 정련(R1~R5) 표시
    }
    html += '</div><div class="char-card-icons-right">';
    if (roleFile) html += '<img class="' + iconCls + '" src="' + imgBase + roleFile + '" alt="" onerror="this.style.visibility=\'hidden\'">';
    if (elementFile) html += '<img class="' + iconCls + '" src="' + imgBase + elementFile + '" alt="" onerror="this.style.visibility=\'hidden\'">';
    html += '</div></div>';
    html += '<div class="char-card-name">' + escAttr(dc.nameKo || dc.name) + '</div>';
    html += '</div>';
  }

  html += '<div class="char-card-add"><div class="char-card-add-icon">+</div>' +
    '<div class="char-card-add-label">캐릭터 추가</div></div>';
  html += '</div><p class="card-empty" id="cardEmpty" style="display:none">조건에 맞는 캐릭터가 없습니다.</p>';

  var panel = document.getElementById('resultsPanel');
  var typing = document.activeElement && document.activeElement.id === 'cardSearch';   // 동기화로 다시 그려도 입력이 끊기지 않게
  panel.innerHTML = html;
  applyCardFilter();
  var search = document.getElementById('cardSearch');
  if (typing) { search.focus(); search.setSelectionRange(_cardQuery.length, _cardQuery.length); }
  search.addEventListener('input', function() { _cardQuery = this.value; applyCardFilter(); });
  document.getElementById('cardOwnedOnly').addEventListener('click', function() {
    _cardOwnedOnly = !_cardOwnedOnly;
    this.classList.toggle('card-owned-btn--on', _cardOwnedOnly);
    this.setAttribute('aria-pressed', _cardOwnedOnly);
    applyCardFilter();
  });

  // 일반 카드: 클릭=분석 열기, 더블클릭=보유 토글
  var regularCards = panel.querySelectorAll('.char-card');
  for (var j = 0; j < regularCards.length; j++) {
    (function(card) {
      var charId = card.getAttribute('data-char-id');
      var clickTimer = null;
      card.addEventListener('click', function(e) {
        if (_cardDragging) return;
        clearTimeout(clickTimer);
        clickTimer = setTimeout(function() { openCharacterDetail(charId); }, 220);
      });
      card.addEventListener('dblclick', function(e) {
        clearTimeout(clickTimer);
        toggleRosterCharacter(charId);
      });
    })(regularCards[j]);
  }

  var addCard = panel.querySelector('.char-card-add');
  if (addCard) addCard.onclick = openCharacterCreate;

  var hintClose = document.getElementById('cardHintClose');
  if (hintClose) {
    hintClose.addEventListener('click', function() {
      _cardHintDismissed = true;
      try { localStorage.setItem('pm_card_hint_off', '1'); } catch(e) {}
      var bar = document.getElementById('cardHintBar');
      if (bar) bar.remove();
    });
  }

  // 드래그앤드롭 순서 변경 (placeholder 방식)
  var grid = panel.querySelector('.card-grid');
  var dragSrcId = null;
  var dragPlaceholder = null;

  grid.addEventListener('dragstart', function(e) {
    var card = e.target.closest('.char-card');
    if (!card) { e.preventDefault(); return; }
    dragSrcId = card.getAttribute('data-char-id');
    _cardDragging = true;

    dragPlaceholder = document.createElement('div');
    dragPlaceholder.className = 'card-drag-placeholder';
    grid.insertBefore(dragPlaceholder, card.nextSibling);

    setTimeout(function() { card.classList.add('card-dragging'); }, 0);
    e.dataTransfer.effectAllowed = 'move';
  });

  grid.addEventListener('dragend', function() {
    panel.querySelectorAll('.char-card.card-dragging').forEach(function(c) { c.classList.remove('card-dragging'); });
    if (dragPlaceholder && dragPlaceholder.parentNode) dragPlaceholder.parentNode.removeChild(dragPlaceholder);
    dragPlaceholder = null;
    setTimeout(function() { _cardDragging = false; }, 0);
  });

  grid.addEventListener('dragover', function(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (!dragPlaceholder) return;
    var card = e.target.closest('.char-card:not(.card-dragging)');
    if (!card) return;
    var rect = card.getBoundingClientRect();
    if (e.clientX < rect.left + rect.width / 2) {
      grid.insertBefore(dragPlaceholder, card);
    } else {
      grid.insertBefore(dragPlaceholder, card.nextSibling);
    }
  });

  grid.addEventListener('drop', function(e) {
    e.preventDefault();
    if (!dragSrcId || !dragPlaceholder) return;
    var srcCard = panel.querySelector('[data-char-id="' + dragSrcId + '"]');
    if (srcCard && dragPlaceholder.parentNode) {
      dragPlaceholder.parentNode.insertBefore(srcCard, dragPlaceholder);
      dragPlaceholder.parentNode.removeChild(dragPlaceholder);
      dragPlaceholder = null;
    }
    var allCards = Array.from(panel.querySelectorAll('.char-card'));
    _charCustomOrder = allCards.map(function(c) { return c.getAttribute('data-char-id'); });
    saveCharCustomOrder(gameId, _charCustomOrder);
    renderCardGrid();
  });
}

function openCharacterDetail(charId) {
  _detailCharId = charId;
  _detailChar = null;
  for (var i = 0; i < appState.characters.length; i++) {
    if (appState.characters[i].id === charId) { _detailChar = appState.characters[i]; break; }
  }
  if (!_detailChar) return;

  var roster = appState.rosters[appState.currentGame] || { characters: [] };
  var entry = null;
  for (var j = 0; j < roster.characters.length; j++) {
    if (roster.characters[j].characterId === charId) { entry = roster.characters[j]; break; }
  }

  _detailDraft = entry ? {
    owned:        true,
    dupeLevel:    entry.dupeLevel  || 0,
    hasSignature: entry.weapon ? (entry.weapon.hasSignature || false) : false,
    refinement:   entry.weapon ? (entry.weapon.refinement   || 1)     : 1,
    isLeveledUp:  entry.isLeveledUp || false,
    memo:         entry.memo || ''
  } : {
    owned: false, dupeLevel: 0, hasSignature: false,
    refinement: 1, isLeveledUp: false, memo: ''
  };

  renderCharacterDetailModal();
  document.getElementById('charDetailModal').style.display = 'block';
}

function syncDetailMemo() {
  var el = document.getElementById('det-memo');
  if (el) _detailDraft.memo = el.value;
}

function renderCharacterDetailModal() {
  var char   = _detailChar;
  var d      = _detailDraft;
  var dis    = d.owned ? '' : ' disabled';
  var disSig = (d.owned && d.hasSignature) ? '' : ' disabled';

  var releaseLabel = charIsReleased(char)
    ? '<span class="detail-release detail-release-out">출시</span>'
    : '<span class="detail-release detail-release-pre">출시 예정</span>';

  var dupeHtml = '';
  for (var i = 0; i <= 6; i++) {
    dupeHtml += '<button class="num-btn' + (d.dupeLevel === i ? ' active' : '') + '"' + dis +
      ' onclick="detailSetDupe(' + i + ')">' + i + '</button>';
  }

  var refHtml = '';
  for (var r = 1; r <= 5; r++) {
    refHtml += '<button class="num-btn' + (d.refinement === r ? ' active' : '') + '"' + disSig +
      ' onclick="detailSetRefinement(' + r + ')">R' + r + '</button>';
  }

  var safeMemo = (d.memo || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');

  var html =
    '<div class="char-detail-overlay" onclick="if(event.target===this)closeCharacterDetail()">' +
    '<div class="char-detail-panel">' +
    '<div class="detail-header">' +
    '<div class="detail-header-info">' +
    '<span class="detail-header-name">' + escAttr(char.nameKo || char.name) + '</span>' +
    releaseLabel +
    '</div>' +
    '<button class="detail-close-btn" onclick="closeCharacterDetail()">&#x2715;</button>' +
    '</div>' +
    '<div class="detail-body">' +
    '<div class="detail-row"><label class="detail-label">보유 여부</label>' +
    '<button class="toggle-btn' + (d.owned ? ' active' : '') + '" onclick="detailToggleOwned()">' +
    (d.owned ? '보유' : '미보유') + '</button></div>' +
    '<div class="detail-row"><label class="detail-label">돌파 수</label>' +
    '<div class="num-btn-group">' + dupeHtml + '</div></div>' +
    '<div class="detail-row"><label class="detail-label">전무 보유</label>' +
    '<button class="toggle-btn' + (d.hasSignature ? ' active' : '') + '"' + dis +
    ' onclick="detailToggleSignature()">' + (d.hasSignature ? '보유' : '미보유') + '</button></div>' +
    '<div class="detail-row"><label class="detail-label">전무 정련</label>' +
    '<div class="num-btn-group">' + refHtml + '</div></div>' +
    '<div class="detail-row"><label class="detail-label">육성 완료</label>' +
    '<button class="toggle-btn' + (d.isLeveledUp ? ' active' : '') + '"' + dis +
    ' onclick="detailToggleLeveledUp()">' + (d.isLeveledUp ? '완료' : '미완료') + '</button></div>' +
    '<div class="detail-row"><label class="detail-label">메모</label>' +
    '<input class="detail-memo-input" id="det-memo" type="text" maxlength="100"' +
    ' value="' + safeMemo + '"' + dis + ' placeholder="최대 100자"></div>' +
    '</div>' +
    '<div class="detail-footer">' +
    '<button class="detail-gear-btn" onclick="openCharacterEditFromModal()">&#9881;&#65039;</button>' +
    '<button class="detail-delete-btn" onclick="deleteCharacterFromDetail()">삭제</button>' +
    '<button class="detail-btn-cancel" onclick="closeCharacterDetail()">취소</button>' +
    '<button class="detail-btn-save" onclick="saveCharacterDetail()">저장</button>' +
    '</div></div></div>';

  document.getElementById('charDetailModal').innerHTML = html;
}

function detailToggleOwned() {
  syncDetailMemo();
  _detailDraft.owned = !_detailDraft.owned;
  renderCharacterDetailModal();
}

function detailToggleSignature() {
  syncDetailMemo();
  _detailDraft.hasSignature = !_detailDraft.hasSignature;
  renderCharacterDetailModal();
}

function detailToggleLeveledUp() {
  syncDetailMemo();
  _detailDraft.isLeveledUp = !_detailDraft.isLeveledUp;
  renderCharacterDetailModal();
}

function detailSetDupe(level) {
  syncDetailMemo();
  _detailDraft.dupeLevel = level;
  renderCharacterDetailModal();
}

function detailSetRefinement(level) {
  syncDetailMemo();
  _detailDraft.refinement = level;
  renderCharacterDetailModal();
}

function saveCharacterDetail() {
  if (!_detailCharId || !appState.currentGame) return;
  syncDetailMemo();

  var roster = appState.rosters[appState.currentGame];
  var idx = -1;
  for (var i = 0; i < roster.characters.length; i++) {
    if (roster.characters[i].characterId === _detailCharId) { idx = i; break; }
  }

  if (_detailDraft.owned) {
    var entry = {
      characterId: _detailCharId,
      dupeLevel:   _detailDraft.dupeLevel,
      weapon:      { hasSignature: _detailDraft.hasSignature, refinement: _detailDraft.refinement },
      isLeveledUp: _detailDraft.isLeveledUp,
      memo:        _detailDraft.memo
    };
    if (idx !== -1) { roster.characters[idx] = entry; } else { roster.characters.push(entry); }
  } else {
    if (idx !== -1) { roster.characters.splice(idx, 1); }
  }

  _persistAndReanalyze();
  closeCharacterDetail();
}

// roster 변경 후 저장 + 로스터/분석/카드 갱신 (모달 저장·인라인 컨트롤 공용)
function _persistAndReanalyze() {
  saveRoster(appState.currentGame);
  if (isCardGridGame(appState.currentGame)) renderCardGrid();
}

function deleteCharacterFromDetail() {
  if (!_detailCharId) return;
  if (!confirm('"' + (_detailChar && (_detailChar.nameKo || _detailChar.name) || _detailCharId) + '" 캐릭터를 삭제하시겠습니까?')) return;
  var id = _detailCharId;
  appState.characters = appState.characters.filter(function(c) { return c.id !== id; });
  saveCharactersToLocalStorage(appState.currentGame);
  closeCharacterDetail();
  renderCardGrid();
}

function closeCharacterDetail() {
  _detailCharId = null;
  _detailChar   = null;
  _detailDraft  = null;
  var modal = document.getElementById('charDetailModal');
  modal.style.display = 'none';
  modal.innerHTML = '';
}

function openCharacterEditFromModal() {
  var charId = _detailCharId;
  closeCharacterDetail();
  openCharacterEdit(charId);
}

// ── INTERNAL ──────────────────────────────────────────────────────────────────
// Section 10: Character Manager (Edit / Create)

function openCharacterEdit(charId) {
  _editCharId   = charId;
  _editIsCreate = false;
  var base = null;
  for (var i = 0; i < appState.characters.length; i++) {
    if (appState.characters[i].id === charId) { base = appState.characters[i]; break; }
  }
  if (!base) {
    for (var j = 0; j < _charAdds.length; j++) {
      if (_charAdds[j].id === charId) { base = _charAdds[j]; break; }
    }
  }
  if (!base) return;
  var cur = _charEdits[charId] ? Object.assign({}, base, _charEdits[charId]) : base;
  _editDraft = {
    name:           cur.name || '',
    nameKo:         cur.nameKo || '',
    image:          cur.image || '',
    rarity:         cur.rarity || 5,
    role:           cur.role || '',
    weaponType:     cur.weaponType || '',
    element:        cur.element || '',
    specialElement: cur.specialElement || '',
    releaseDate:    cur.releaseDate || '',
    releaseOrder:   cur.releaseOrder || null,
    isReleased:     cur.isReleased !== false
  };
  renderCharacterEditModal();
  document.getElementById('charEditModal').style.display = 'block';
}

function openCharacterCreate() {
  _editCharId   = null;
  _editIsCreate = true;
  _editDraft = {
    id: '', name: '', nameKo: '', image: '',
    rarity: 5, role: '', weaponType: '', element: '',
    specialElement: '', releaseDate: '', releaseOrder: null, isReleased: true
  };
  renderCharacterEditModal();
  document.getElementById('charEditModal').style.display = 'block';
}

// 편집할 포지션 필드 — 이환(_noRoleIcon)은 아이콘만 숨기는 표식이라 실제 값은 role에 저장
function charEditRoleField() {
  var rf = (CARD_GRID_CONFIG[appState.currentGame] || {}).roleField;
  return (!rf || rf === '_noRoleIcon') ? 'role' : rf;
}

function renderCharacterEditModal() {
  var d        = _editDraft;
  var isCreate = _editIsCreate;

  // 게임별 포지션 필드: 명조는 role이 없어 weaponType(무기)을 편집한다.
  var _rf      = charEditRoleField();
  var posValue = _rf === 'weaponType' ? (d.weaponType || '') : (d.role || '');
  var posLabel = _rf === 'weaponType' ? '무기' : '역할';

  // ZZZ 전용 하드코딩 대신 현재 게임 데이터에서 실제 값을 파생. 편집 중인 값은 항상 포함해 유실을 막는다.
  function _distinctVals(field, keep) {
    var seen = {}, out = [];
    for (var i = 0; i < appState.characters.length; i++) {
      var v = appState.characters[i][field];
      if (v && !seen[v]) { seen[v] = 1; out.push(v); }
    }
    if (keep && !seen[keep]) out.push(keep);
    return out.sort();
  }
  function _selOpts(vals, sel, labels) {
    var h = '<option value="">-</option>';
    for (var i = 0; i < vals.length; i++) {
      h += '<option value="' + vals[i] + '"' + (sel === vals[i] ? ' selected' : '') + '>' + (labels[vals[i]] || vals[i]) + '</option>';
    }
    return h;
  }
  var roleOpts = _selOpts(_distinctVals(_rf, posValue), posValue, CHAR_ROLE_LABELS);
  var elemOpts = _selOpts(_distinctVals('element', d.element), d.element, CHAR_ELEMENT_LABELS);

  var topSection = isCreate
    ? '<div class="edit-row"><label class="edit-label">ID <span class="edit-required">*</span></label>' +
      '<div class="edit-id-wrap"><input class="edit-input" id="edit-id-field" type="text" value="' + (d.id || '') + '" ' +
      'placeholder="영문 소문자, 언더스코어" oninput="validateCreateId(this.value)">' +
      '<span class="edit-id-hint" id="edit-id-hint"></span></div></div>'
    : '<div class="edit-id-display"><span class="edit-id-label">ID</span><span class="edit-id-value">' + _editCharId + '</span></div>';

  var html =
    '<div class="char-detail-overlay" onclick="if(event.target===this)closeCharacterEdit()">' +
    '<div class="char-detail-panel char-edit-panel">' +
    '<div class="detail-header">' +
    '<span class="detail-header-name">' + (isCreate ? '캐릭터 추가' : '캐릭터 수정') + '</span>' +
    '<button class="detail-close-btn" onclick="closeCharacterEdit()">&#x2715;</button>' +
    '</div>' +
    '<div class="detail-body">' +
    topSection +
    '<div class="edit-row"><label class="edit-label">이름 (영문)</label>' +
    '<input class="edit-input" id="edit-name" type="text" value="' + (d.name || '').replace(/"/g, '&quot;') + '"></div>' +
    '<div class="edit-row"><label class="edit-label">이름 (한글)</label>' +
    '<input class="edit-input" id="edit-nameKo" type="text" value="' + (d.nameKo || '').replace(/"/g, '&quot;') + '"></div>' +
    '<div class="edit-row"><label class="edit-label">이미지 파일</label>' +
    '<input class="edit-input" id="edit-image" type="text" value="' + (d.image || '').replace(/"/g, '&quot;') + '" placeholder="예: 벨리나.webp"></div>' +
    '<div class="edit-row"><label class="edit-label">희귀도</label>' +
    '<select class="edit-select" id="edit-rarity">' +
    (d.rarity === 6 || appState.characters.some(function(c) { return c.rarity === 6; }) ? '<option value="6"' + (d.rarity === 6 ? ' selected' : '') + '>6성</option>' : '') +
    '<option value="5"' + (d.rarity === 5 ? ' selected' : '') + '>S (5성)</option>' +
    '<option value="4"' + (d.rarity === 4 ? ' selected' : '') + '>A (4성)</option>' +
    '</select></div>' +
    '<div class="edit-row"><label class="edit-label">' + posLabel + '</label>' +
    '<select class="edit-select" id="edit-role">' + roleOpts + '</select></div>' +
    '<div class="edit-row"><label class="edit-label">속성</label>' +
    '<select class="edit-select" id="edit-element">' + elemOpts + '</select></div>' +
    '<div class="edit-row"><label class="edit-label">특수속성</label>' +
    '<input class="edit-input" id="edit-specialElement" type="text" value="' + escAttr(d.specialElement) + '" placeholder="MIYABI / YIXUAN / SHUNGUANG"></div>' +
    '<div class="edit-row"><label class="edit-label">출시일</label>' +
    '<input class="edit-input" id="edit-releaseDate" type="text" value="' + escAttr(d.releaseDate) + '" placeholder="yyyy-mm-dd"></div>' +
    '<div class="edit-row"><label class="edit-label">출시 순서</label>' +
    '<input class="edit-input" id="edit-releaseOrder" type="number" min="1" value="' + (d.releaseOrder || '') + '" placeholder="미입력 시 자동"></div>' +
    '<div class="edit-row"><label class="edit-label">출시 여부</label>' +
    '<button class="toggle-btn' + (d.isReleased ? ' active' : '') + '" onclick="editToggleReleased()">' + (d.isReleased ? '출시' : '출시 예정') + '</button></div>' +
    '</div>' +
    '<div class="detail-footer">' +
    '<button class="detail-btn-cancel" onclick="closeCharacterEdit()">취소</button>' +
    '<button class="detail-btn-save" id="edit-save-btn"' + (isCreate && !d.id ? ' disabled' : '') +
    ' onclick="saveCharacterEdit()">' + (isCreate ? '추가' : '저장') + '</button>' +
    '</div></div></div>';

  document.getElementById('charEditModal').innerHTML = html;
}

function editToggleReleased() {
  _editDraft.isReleased = !_editDraft.isReleased;
  var btn = document.querySelector('[onclick="editToggleReleased()"]');
  if (btn) {
    btn.classList.toggle('active', _editDraft.isReleased);
    btn.textContent = _editDraft.isReleased ? '출시' : '출시 예정';
  }
}

function validateCreateId(rawId) {
  var sanitized = rawId.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
  _editDraft.id = sanitized;
  var hint    = document.getElementById('edit-id-hint');
  var saveBtn = document.getElementById('edit-save-btn');

  if (!sanitized) {
    if (hint) { hint.textContent = 'ID는 필수입니다.'; hint.className = 'edit-id-hint hint-error'; }
    if (saveBtn) saveBtn.disabled = true;
    return;
  }

  var isDupe = false;
  for (var i = 0; i < appState.characters.length; i++) {
    if (appState.characters[i].id === sanitized) { isDupe = true; break; }
  }
  if (!isDupe) {
    for (var j = 0; j < _charAdds.length; j++) {
      if (_charAdds[j].id === sanitized) { isDupe = true; break; }
    }
  }

  if (isDupe) {
    if (hint) { hint.textContent = '중복된 ID입니다.'; hint.className = 'edit-id-hint hint-error'; }
    if (saveBtn) saveBtn.disabled = true;
  } else {
    if (hint) { hint.textContent = sanitized !== rawId ? '→ ' + sanitized : ''; hint.className = 'edit-id-hint hint-ok'; }
    if (saveBtn) saveBtn.disabled = false;
  }
}

function saveCharacterEdit() {
  if (_editIsCreate && !_editDraft.id) return;

  function gv(id) { var el = document.getElementById(id); return el ? el.value : ''; }
  var updates = {
    name:           gv('edit-name'),
    nameKo:         gv('edit-nameKo'),
    image:          gv('edit-image'),
    rarity:         parseInt(gv('edit-rarity')) || 5,
    element:        gv('edit-element') || null,
    specialElement: gv('edit-specialElement') || null,
    releaseDate:    gv('edit-releaseDate'),
    releaseOrder:   parseInt(gv('edit-releaseOrder')) || null,
    isReleased:     _editDraft.isReleased
  };
  // 포지션 값은 게임별 필드에 저장 (명조=weaponType, 그 외=role)
  var _saveRf = charEditRoleField();
  updates[_saveRf] = gv('edit-role') || null;

  if (_editIsCreate) {
    var newChar = Object.assign({ id: _editDraft.id, gameId: appState.currentGame, basePerformance: null }, updates);
    appState.characters.push(newChar);
  } else {
    for (var si = 0; si < appState.characters.length; si++) {
      if (appState.characters[si].id === _editCharId) {
        appState.characters[si] = Object.assign({}, appState.characters[si], updates);
        break;
      }
    }
  }
  _charEdits = {};
  _charAdds  = [];
  saveCharactersToLocalStorage(appState.currentGame);

  renderCardGrid();
  closeCharacterEdit();
}

function saveCharactersToLocalStorage(gameId) {
  try { localStorage.setItem('pickup_manager_characters_' + gameId, JSON.stringify(appState.characters)); } catch(e) {}
}

function loadCharactersFromLocalStorage(gameId) {
  try {
    var raw = localStorage.getItem('pickup_manager_characters_' + gameId);
    return raw ? JSON.parse(raw) : null;
  } catch(e) { return null; }
}

function closeCharacterEdit() {
  _editCharId   = null;
  _editDraft    = null;
  _editIsCreate = false;
  var modal = document.getElementById('charEditModal');
  modal.style.display = 'none';
  modal.innerHTML = '';
}

function renderPlaceholder(message) {
  document.getElementById("resultsPanel").innerHTML =
    '<div class="results-placeholder"><p>' + message + '</p></div>';
}

function renderError(message) {
  document.getElementById("resultsPanel").innerHTML =
    '<div class="results-placeholder results-error"><p>' + message + '</p></div>';
}

// ── PUBLIC ────────────────────────────────────────────────────────────────────
// Section 7: Public Event Handlers

// ── 게임별 포인트 색 ── 게임 관리 창에서 고른 색 > 기본 게임 색 > 기본 파랑(직접 추가한 게임·캘린더 전체 보기)
var GAME_COLORS = { zzz: '#c9e632', hsr: '#b39cff', wuwa: '#7fd0e6', endfield: '#f2dc4e', nte: '#35d6c0', silverpalace: '#ff9d8a', ananta: '#ff9ac2' };
var DEFAULT_COLOR = '#5b9dff';
var _themeGame = '';
function loadGameColors() { try { var o = JSON.parse(localStorage.getItem('pickup_manager_game_colors') || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
// 두 번째 색(그라데이션)은 '게임id:2'에 따로 둠 — 이미 저장된 한 가지 색은 그대로 유효
function saveGameColor(gameId, hex, hex2) {   // hex가 없으면 기본색으로 되돌림
  var o = loadGameColors();
  delete o[gameId]; delete o[gameId + ':2'];
  if (hex) o[gameId] = hex;
  if (hex2) o[gameId + ':2'] = hex2;
  try { localStorage.setItem('pickup_manager_game_colors', JSON.stringify(o)); } catch (e) {}
}
function parseHex(t) {   // 'ff5c39' · '#FF5C39' · '#f53' → '#ff5c39', 색 코드가 아니면 null
  var m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(t).trim());
  return m && '#' + (m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]).toLowerCase();
}
function gameColors(gameId) {   // [색, 그라데이션 끝 색 또는 null]
  var o = loadGameColors();
  return [parseHex(o[gameId]) || GAME_COLORS[gameId] || DEFAULT_COLOR, parseHex(o[gameId + ':2'])];
}
// 어두운 색을 골라도 어두운 바탕에서 글자가 읽히도록(명암비 4.5 이상) 흰색을 필요한 만큼만 섞음
function readableAccent(hex) {
  var rgb = [1, 3, 5].map(function(i) { return parseInt(hex.substr(i, 2), 16); });
  function lum(c) {
    var l = c.map(function(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
  }
  var bg = lum([19, 24, 34]);   // --surface
  while ((lum(rgb) + 0.05) / (bg + 0.05) < 4.5) rgb = rgb.map(function(v) { return Math.min(255, Math.ceil(v + (255 - v) * 0.08)); });
  return 'rgb(' + rgb.join(',') + ')';
}
function paintAccent(hex, hex2) {
  var st = document.documentElement.style;
  st.setProperty('--accent', readableAccent(hex));
  if (hex2) st.setProperty('--accent2', readableAccent(hex2)); else st.removeProperty('--accent2');
}
function setThemeGame(gameId) { _themeGame = gameId || ''; paintAccent.apply(null, gameColors(_themeGame)); }

function onGameChange(gameId) {
  setThemeGame(gameId);
  if (gameId !== appState.currentGame) _cardQuery = '';
  if (!gameId) {
    appState.currentGame = null;
    renderPlaceholder("게임을 선택해주세요.");
    return;
  }
  var config = getGameConfig();
  if ((config[gameId] && config[gameId].isCustom) || !isCardGridGame(gameId)) {   // 카드 없는 게임(커스텀·무한대)
    appState.currentGame = gameId;
    appState.characters = [];
    renderPlaceholder("이 게임은 캐릭터 카드가 없습니다.\n보유 재화 탭에서 재화를 관리할 수 있습니다.");
    return;
  }
  setGame(gameId);
}

// ── INTERNAL ──────────────────────────────────────────────────────────────────
// Section 10: Currency

function getGachaConfig(gameId) {
  var cfg = getGameConfig()[gameId] || {};
  var def = GACHA_CONFIG[gameId] || { charPity: 90, weaponPity: 80, pullCost: 160, packagePrice: 0, packagePulls: 0 };
  return {
    charPity:     cfg.charPity     != null ? cfg.charPity     : def.charPity,
    weaponPity:   cfg.weaponPity   != null ? cfg.weaponPity   : def.weaponPity,
    pullCost:     cfg.pullCost     != null ? cfg.pullCost     : def.pullCost,
    packagePrice: cfg.packagePrice != null ? cfg.packagePrice : def.packagePrice,
    packagePulls: cfg.packagePulls != null ? cfg.packagePulls : def.packagePulls,
    supplyPulls:  cfg.supplyPulls  != null ? cfg.supplyPulls  : (def.supplyPulls || 0),   // 버전당 수급 뽑수(목표 달성 수급 토글용)
    monthlyPulls: cfg.monthlyPulls != null ? cfg.monthlyPulls : (def.monthlyPulls || 0),
    passPulls:    cfg.passPulls    != null ? cfg.passPulls    : (def.passPulls || 0)
  };
}

function saveGachaConfig(gameId, charPity, weaponPity, pullCost, packagePrice, packagePulls, supplyPulls, monthlyPulls, passPulls) {
  var config = getGameConfig();
  if (!config[gameId]) return;
  config[gameId].charPity     = charPity;
  config[gameId].weaponPity   = weaponPity;
  config[gameId].pullCost     = pullCost;
  config[gameId].packagePrice = packagePrice;
  config[gameId].packagePulls = packagePulls;
  config[gameId].supplyPulls  = supplyPulls;
  config[gameId].monthlyPulls = monthlyPulls;
  config[gameId].passPulls    = passPulls;
  saveGameConfig(config);
}

function editCurrencyType(gameId, curId, type) {
  var config = getGameConfig();
  if (!config[gameId]) return;
  var currencies = config[gameId].currencies;
  for (var i = 0; i < currencies.length; i++) {
    if (currencies[i].id === curId) { currencies[i].type = type; break; }
  }
  saveGameConfig(config);
}

function calcPitySummary(gameId) {
  var cfg = getGameConfig()[gameId];
  if (!cfg) return null;
  var saved  = loadCurrencyData(gameId);
  var gacha  = getGachaConfig(gameId);
  var common = 0, charOnly = 0, weaponOnly = 0;
  (cfg.currencies || []).forEach(function(cur) {
    var pulls = Math.floor(Math.max(0, parseInt(saved[cur.id]) || 0) / (cur.rate || 1));
    var t = cur.type || 'common';
    if      (t === 'character') charOnly   += pulls;
    else if (t === 'weapon')    weaponOnly += pulls;
    else                        common     += pulls;
  });
  // 공용 재화 배분(표시용): 캐릭터 목표(현재 버전 → 다음 버전 순)에 먼저 쓰고, 남은 공용만 무기 쪽으로.
  // 캐릭터 목표가 없으면 공용은 전부 캐릭터 쪽. 목표 부족분 계산은 calcVersionGoals가 따로 한다.
  var charAvg = (PULL_COST[gameId] && PULL_COST[gameId].charAvg) || gacha.charPity;
  var pd = loadPlannerData(gameId);
  var charNeed = [pd.cur.firstHalf, pd.cur.secondHalf, pd.next.firstHalf, pd.next.secondHalf].reduce(function(s, h) {
    return s + Math.max(0, parseInt(h && h.charGoal) || 0) * charAvg;
  }, 0);
  var commonToChar = charNeed > 0 ? Math.min(common, Math.max(0, charNeed - charOnly)) : common;
  var totalChar   = charOnly + commonToChar;
  var totalWeapon = weaponOnly + (common - commonToChar);
  return {
    commonPulls:        common,
    characterOnlyPulls: charOnly,
    weaponOnlyPulls:    weaponOnly,
    // 상단 '지금 보유' 줄의 캐릭터/무기 배분 표시용
    charPulls:          totalChar,
    weaponPulls:        totalWeapon,
    charPity:           gacha.charPity,
    weaponPity:         gacha.weaponPity,
    // 목표·부족·과금 계산은 평균 기댓값(charAvg/weaponAvg) 기준으로 — 천장(최악)이 아닌 현실 기댓값
    charAvg:            charAvg,
    weaponAvg:          (PULL_COST[gameId] && PULL_COST[gameId].weaponAvg) || gacha.weaponPity
  };
}

function refreshPitySummary(gameId) {
  var pity = calcPitySummary(gameId);
  if (!pity) return;
  var el;
  el = document.getElementById('pityCharPulls');   if (el) el.textContent = pity.charPulls;
  el = document.getElementById('pityWeaponPulls'); if (el) el.textContent = pity.weaponPulls;
}

// ── Planner helpers ───────────────────────────────────────────

// 버전 플래너 기본값 (어드민 계정 기준 현재 버전/시작일).
// 신규·빈 계정은 이 값으로 시작하고, loadPlannerData가 버전 종료일이 지나면 다음 버전으로 자동 이월한다.
// 값이 실제와 달라지면 여기만 갱신하면 전 계정 기본값이 바뀐다(어드민이 관리).
var DEFAULT_PLANNER = {
  hsr:      { version: '4.4', startDate: '2026-07-15' },
  zzz:      { version: '3.1', startDate: '2026-07-29' },
  wuwa:     { version: '3.5', startDate: '2026-07-10' },
  endfield: { version: '1.4', startDate: '2026-07-16' },
  nte:      { version: '1.3', startDate: '2026-08-19' }
};

function loadPlannerData(gameId) {
  try {
    var raw = localStorage.getItem('pickup_manager_planner_' + gameId);
    var pd  = raw ? JSON.parse(raw) : {};
    // 목표(cur/next)는 개인 데이터 — 구버전 평면 구조에서 마이그레이션
    if (!pd.cur) {
      pd.cur = {
        firstHalf:  { charGoal: parseInt(pd.charGoal)      || 0, weaponGoal: parseInt(pd.weaponGoal)      || 0 },
        secondHalf: { charGoal: 0, weaponGoal: 0 }
      };
    }
    if (!pd.next) {
      pd.next = {
        firstHalf:  { charGoal: parseInt(pd.nextCharGoal)  || 0, weaponGoal: parseInt(pd.nextWeaponGoal)  || 0 },
        secondHalf: { charGoal: 0, weaponGoal: 0 }
      };
    }
    // 버전/기간은 공유(어드민) 값 우선 → 없으면 코드 기본값. 게임 공통 사실이라 개인 저장분을 덮어쓴다.
    var shared = (window.getSharedPlanner && window.getSharedPlanner(gameId)) || null;
    // 어드민이 따로 지정한 다음 버전(이름·종료일). 시작일은 항상 현재 종료일(같은 날)이라 저장값은 안 씀
    var sharedNext = (window.getSharedPlanner && window.getSharedPlanner(gameId + ':next')) || null;
    var def    = DEFAULT_PLANNER[gameId] || {};
    // 자동 갱신 파일(data/versions.js, 공식 발표 교차확인) — 관리자 입력이 묵어 있으면 이 값이 더 최신
    var file = (window.VERSION_SCHEDULE && window.VERSION_SCHEDULE[gameId]) || null;
    if (file && !file.startDate) file = null;
    var fileNext = (file && file.endDate && file.next && file.next.version) ? { version: file.next.version, startDate: file.endDate, endDate: file.next.endDate || '' } : null;
    var base = (file && (!shared || file.startDate > shared.startDate)) ? file : shared;   // 시작일 늦은 쪽, 같으면 관리자 값
    var tieEnd = (base && base === shared && file && file.startDate === shared.startDate) ? (file.endDate || '') : '';   // 같은 버전인데 관리자 종료일이 비었으면 파일 값
    pd.version   = base ? base.version   : (def.version   || '');
    pd.startDate = base ? base.startDate : (def.startDate || '');
    pd.endDate   = base ? (base.endDate || tieEnd) : '';
    // 종료일이 지났으면 다음 버전으로 자동 진행. 종료일 = 다음 버전 시작일(같은 날 겹침) → 그날 정오(12:00)에 교체.
    // 종료일은 어드민이 넣은 실제 날짜 우선, 없으면 화면에 보이는 자동 종료일(시작+42일) — 어드민이 한동안 안 고쳐도
    // 지난 버전들을 연달아 넘김(2026-11: 젠레스가 3.1 설정에서 3.2에 멈춰 있던 문제). 로컬 날짜로 파싱(UTC 밀림 방지)
    // 지정된 다음 버전은 저장 때의 시작일(= 그때 현재 종료일)이 이 경계와 같을 때만 씀 — 공유 현재값이 묵어 있어도 엉뚱한 단계로 안 건너뜀
    function _nextAt(endYmd) {
      return [sharedNext, fileNext].filter(function (n) { return n && n.version && n.startDate === endYmd; })[0] || null;
    }
    for (var _g = 0; pd.version && _g < 24; _g++) {
      var _end = pd.endDate || plannerAutoEndDate(pd.startDate);
      var _em  = /^(\d{4})-(\d{2})-(\d{2})/.exec(_end || '');
      if (!_em || new Date() < new Date(+_em[1], +_em[2] - 1, +_em[3], 12, 0, 0)) break;
      var _nx = _nextAt(_end);
      var nv  = _nx ? _nx.version : plannerNextVersion(pd.version);
      if (!nv) break;
      pd.version = nv; pd.startDate = _end; pd.endDate = _nx ? (_nx.endDate || '') : '';   // 지정값이면 그 종료일까지 확정
    }
    // 화면용 다음 버전: 이 경계에 지정값이 있으면 그것, 아니면 자동(이름 +0.1, 종료 = 시작+42일)
    var _nxNow = _nextAt(pd.endDate || plannerAutoEndDate(pd.startDate));
    pd.nextVersion = _nxNow ? _nxNow.version : plannerNextVersion(pd.version);
    pd.nextEndDate = _nxNow ? (_nxNow.endDate || '') : '';
    // 목표 이월: 자동 진행/어드민 갱신으로 현재 버전이 목표 설정 시점(_seenVer)과 달라지면 cur←next 1회.
    // 결정론적이라 재로드해도 _seenVer==현재버전이면 재이월 안 함 → 목표 유실 없음.
    // 버전이 앞으로 갈 때만 이월 — 공유값 로드 전 코드 기본값(옛 버전)이 잠깐 잡히거나 어드민이 날짜를 되돌려도 목표 안 날아감
    if (pd.version && pd._seenVer && plannerVerCmp(pd.version, pd._seenVer) > 0) {
      pd.cur = pd.next;
      pd.next = { firstHalf: { charGoal: 0, weaponGoal: 0 }, secondHalf: { charGoal: 0, weaponGoal: 0 } };
      pd._seenVer = pd.version;
      savePlannerData(gameId, pd);
    } else if (pd.version && !pd._seenVer) {
      pd._seenVer = pd.version;
      savePlannerData(gameId, pd);
    }
    return pd;
  } catch(e) {
    var d = DEFAULT_PLANNER[gameId] || {};
    return {
      version: d.version || '', startDate: d.startDate || '', endDate: '',
      cur:  { firstHalf: { charGoal: 0, weaponGoal: 0 }, secondHalf: { charGoal: 0, weaponGoal: 0 } },
      next: { firstHalf: { charGoal: 0, weaponGoal: 0 }, secondHalf: { charGoal: 0, weaponGoal: 0 } }
    };
  }
}

function savePlannerData(gameId, data) {
  try {
    localStorage.setItem('pickup_manager_planner_' + gameId, JSON.stringify(data));
  } catch(e) {}
}

function plannerAutoEndDate(startStr) {
  if (!startStr) return '';
  var d = new Date(startStr);
  if (isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + 42);
  return toLocalYMD(d);
}

function plannerVerCmp(a, b) {
  var x = String(a).split('.'), y = String(b).split('.');
  return ((parseInt(x[0]) || 0) - (parseInt(y[0]) || 0)) || ((parseInt(x[1]) || 0) - (parseInt(y[1]) || 0));
}

function plannerNextVersion(vStr) {
  var s = String(vStr || '').trim();
  var parts = s.split('.');
  if (parts.length < 2 || !s) return '';
  return parseInt(parts[0] || 0) + '.' + (parseInt(parts[1] || 0) + 1);
}

// ── Planner Calc (계산 전용 순수 함수) ────────────────────────

function calcSingleVersionPhases(halfDataList, startPity) {
  var commonRemain     = startPity.commonPulls        || 0;
  var charSpecRemain   = startPity.characterOnlyPulls || 0;
  var weaponSpecRemain = startPity.weaponOnlyPulls    || 0;
  var totalCharReq = 0, totalWeaponReq = 0, totalSf = 0;
  var totalCharGoalCount = 0, totalWeaponGoalCount = 0;
  var halfSf = [];

  halfDataList.forEach(function(halfData) {
    var cGoal = Math.max(0, parseInt(halfData.charGoal)   || 0);
    var wGoal = Math.max(0, parseInt(halfData.weaponGoal) || 0);
    totalCharGoalCount   += cGoal;
    totalWeaponGoalCount += wGoal;
    var cReq = cGoal * (startPity.charAvg   || startPity.charPity   || 1);
    var wReq = wGoal * (startPity.weaponAvg || startPity.weaponPity || 1);

    var cFromSpec   = Math.min(charSpecRemain, cReq);
    charSpecRemain -= cFromSpec;
    var cNeedCommon = cReq - cFromSpec;

    var wFromSpec    = Math.min(weaponSpecRemain, wReq);
    weaponSpecRemain -= wFromSpec;
    var wNeedCommon  = wReq - wFromSpec;

    var totalNeedCommon = cNeedCommon + wNeedCommon;
    var phaseSf         = Math.max(0, totalNeedCommon - commonRemain);
    commonRemain        = Math.max(0, commonRemain - totalNeedCommon);
    totalSf        += phaseSf;
    totalCharReq   += cReq;
    totalWeaponReq += wReq;
    halfSf.push({ hasGoal: cGoal > 0 || wGoal > 0, sf: phaseSf });
  });

  return {
    phases: {
      commonPulls:         startPity.commonPulls        || 0,
      characterOnlyPulls:  startPity.characterOnlyPulls || 0,
      weaponOnlyPulls:     startPity.weaponOnlyPulls    || 0,
      totalCharRequired:   totalCharReq,
      totalWeaponRequired: totalWeaponReq,
      totalShortfall:      totalSf,
      hasAnyGoal:          (totalCharReq + totalWeaponReq) > 0,
      totalCharGoalCount:  totalCharGoalCount,
      totalWeaponGoalCount:totalWeaponGoalCount,
      halfSf:              halfSf
    },
    residual: {
      commonPulls:        commonRemain,
      characterOnlyPulls: charSpecRemain,
      weaponOnlyPulls:    weaponSpecRemain,
      charPity:           startPity.charPity,
      weaponPity:         startPity.weaponPity,
      charAvg:            startPity.charAvg,
      weaponAvg:          startPity.weaponAvg
    }
  };
}

// 이번 → 다음 버전 순으로 보유 재화를 소비(이번 버전에서 남은 재화가 다음 버전으로)
function calcVersionGoals(pd, pity) {
  var cur  = calcSingleVersionPhases([pd.cur.firstHalf, pd.cur.secondHalf], pity);
  var next = calcSingleVersionPhases([pd.next.firstHalf, pd.next.secondHalf], cur.residual);
  return { cur: cur, next: next };
}

function testPlannerCalcInvariant() {
  function run(desc, pity, pd, expTotalSf) {
    var r  = calcVersionGoals(pd, pity);
    var sf = r.cur.phases.totalShortfall + r.next.phases.totalShortfall;
    if (sf === expTotalSf) console.log('[TEST OK] ' + desc + ' | totalSf=' + sf);
    else console.error('[TEST FAIL] ' + desc, { totalSf: sf, expTotalSf: expTotalSf });
    return sf === expTotalSf;
  }

  var allPass = true;
  // 승인 예시: 공용167 + 캐릭터전용3 + 무기전용0, 목표 캐릭터270 + 무기80
  var p1 = { commonPulls: 167, characterOnlyPulls: 3, weaponOnlyPulls: 0,
             charPulls: 170, weaponPulls: 167, charPity: 90, weaponPity: 80 };
  allPass &= run('승인예시: 공167+캐전3+무전0, 목표캐270+무80 → 부족180',
    p1,
    { cur:  { firstHalf:{charGoal:0,weaponGoal:0}, secondHalf:{charGoal:3,weaponGoal:1} },
      next: { firstHalf:{charGoal:0,weaponGoal:0}, secondHalf:{charGoal:0,weaponGoal:0} } },
    180);

  allPass &= run('분산목표: 현재후반캐2+무1 / 다음전반캐1 → 부족180 동일',
    p1,
    { cur:  { firstHalf:{charGoal:0,weaponGoal:0}, secondHalf:{charGoal:2,weaponGoal:1} },
      next: { firstHalf:{charGoal:1,weaponGoal:0}, secondHalf:{charGoal:0,weaponGoal:0} } },
    180);

  allPass &= run('목표 없음 → 부족0',
    p1,
    { cur:  { firstHalf:{charGoal:0,weaponGoal:0}, secondHalf:{charGoal:0,weaponGoal:0} },
      next: { firstHalf:{charGoal:0,weaponGoal:0}, secondHalf:{charGoal:0,weaponGoal:0} } },
    0);

  // 보유 충분 케이스
  var p2 = { commonPulls: 400, characterOnlyPulls: 50, weaponOnlyPulls: 20,
             charPulls: 450, weaponPulls: 420, charPity: 90, weaponPity: 80 };
  allPass &= run('보유충분: 공400+캐전50+무전20, 목표캐1+무1 → 부족0',
    p2,
    { cur:  { firstHalf:{charGoal:1,weaponGoal:1}, secondHalf:{charGoal:0,weaponGoal:0} },
      next: { firstHalf:{charGoal:0,weaponGoal:0}, secondHalf:{charGoal:0,weaponGoal:0} } },
    0);

  console.log(allPass ? '[planner] 모든 계산 검증 통과' : '[planner] 계산 검증 실패 항목 있음');
  return !!allPass;
}

// ── Planner Render (표시 전용 — 계산 없음) ────────────────────

// 목표 달성 카드: 버전마다 [목표 → 보유로 채운 만큼 / 부족 → 금액 · 확률] 한 줄 + 합계.
// 지금 손에 있는 재화만 쓴다(앞으로 들어올 재화는 획득 여부를 확인할 수 없어 넣지 않음).
// 수급 토글(버전별 배포 재화·월정액·패스): 켠 것의 버전당 뽑수를 합쳐 보유 막대 위에 0부터 겹쳐 그림
// (계산엔 안 넣음 — 이미 받은 몫이 보유에 섞여 있어서). on = { supply, monthly, pass }
// [토글 키, 토글 이름, 막대·아랫줄 짧은 이름, 설정 필드]
var SUPPLY_TOGGLES = [['supply', '버전별 배포 재화', '배포 재화', 'supplyPulls'], ['monthly', '월정액', '월정액', 'monthlyPulls'], ['pass', '패스', '패스', 'passPulls']];
// 켠 수급 항목을 배포 재화 → 월정액 → 패스 순으로 이어 붙인 색 구간.
// 띠 전체는 실제 합계 비율(최대 막대 폭)이되, 각 구간은 라벨이 들어갈 만큼 최소 폭을 보장 — 작은 패스도 '패스 9'가 보이게(눈금은 근사)
function supplyBands(sParts, need) {
  if (!sParts.length) return '';
  var pct = Math.min(100, sParts.reduce(function(a, p) { return a + p[1]; }, 0) / need * 100);
  return '<div class="goal-bar-supply-wrap" style="min-width:' + pct.toFixed(1) + '%">'
    + sParts.map(function(p) {
        return '<div class="goal-bar-supply goal-bar-supply--' + p[2] + '" style="flex:' + p[1] + ' 1 0"><span>' + p[0] + ' ' + p[1] + '</span></div>';
      }).join('')
    + '</div>';
}

function manwon(sf, gacha) {   // 약 22.9만 원 (1만 원 미만은 원 단위)
  var w = Math.round(sf / gacha.packagePulls * gacha.packagePrice);
  return '약 ' + (w >= 10000 ? Math.round(w / 1000) / 10 + '만 원' : w.toLocaleString() + '원');
}

// 재화 탭 맨 위 네 칸 중 '이번 버전 부족'·'예상 금액'
function paintKpis(row, gacha, sim) {
  var short = document.getElementById('kpiShort'), cost = document.getElementById('kpiCost');
  if (!short || !cost) return;
  function put(el, big, small, cls) { el.innerHTML = '<b class="' + (cls || '') + '">' + big + '</b><small>' + small + '</small>'; }
  var sf = row.ph.totalShortfall, hasPkg = gacha.packagePrice > 0 && gacha.packagePulls > 0;
  if (!row.ph.hasAnyGoal) {
    put(short, '–', '버전 플래너에서 목표를 정하면 계산합니다');
    put(cost, '–', '목표 없음');
    return;
  }
  put(short, Math.round(sf) + '뽑', '달성 확률 ' + (sim ? (sim.rate * 100).toFixed(1) + '%' : '--'), sf > 0 ? '' : 'goal-ok');
  if (sf > 0 && !hasPkg) put(cost, '–', '게임 관리의 천장 설정에서 1트럭 정보를 넣으면 계산합니다');
  else put(cost, sf > 0 ? manwon(sf, gacha).replace('약 ', '') : '0원', sf > 0 ? '이번 버전 목표까지' : '지금 재화로 충분합니다', sf > 0 ? 'goal-short' : 'goal-ok');
}

// 지금 진행 중이거나 3주 안에 시작하는 픽업 캐릭터 (일정 캘린더와 같은 데이터)
function renderPicks(gameId) {
  var today = schedToday();
  return schedEventsForGame(gameId).filter(function(e) {
    return e.kind === 'pickup' && e.image && e.end >= today && schedDiff(today, e.start) <= 21;
  }).sort(schedSort).slice(0, 4).map(function(e) {
    return '<div class="pick" title="' + escAttr(e.title + ' ' + schedRange(e)) + '"><img src="assets/images/' + e.game + '/' + escAttr(e.image) + '" alt="">'
      + '<div>' + escAttr(e.title) + '<small>' + schedDday(e, today).txt + (e.start > today ? ' 시작' : '') + '</small></div></div>';
  }).join('');
}

function renderGoalCard(rows, pity, gacha, sims, on) {
  var sParts = SUPPLY_TOGGLES.filter(function(t) { return on[t[0]] && gacha[t[3]] > 0; }).map(function(t) { return [t[2], gacha[t[3]], t[0]]; });
  var supply = sParts.reduce(function(a, p) { return a + p[1]; }, 0);
  var supplyText = sParts.length > 1 ? sParts.map(function(p) { return p[0] + ' ' + p[1]; }).join(' + ') + ' = ' + supply + '뽑' : (sParts.length ? sParts[0][0] + ' ' + supply + '뽑' : '');
  var supplyHint = SUPPLY_TOGGLES.some(function(t) { return on[t[0]] && !(gacha[t[3]] > 0); })
    ? '<p class="planner-hint-text">게임 관리 → ⚙ 천장 설정에서 버전별 배포 재화·월정액·패스 값을 넣으면 막대에 겹쳐 보여줍니다.</p>' : '';
  var head = '<div class="goal-card-head"><span class="goal-card-title">목표 달성</span>'
    + SUPPLY_TOGGLES.map(function(t) { return '<button type="button" class="goal-supply-toggle goal-supply-toggle--' + t[0] + (on[t[0]] ? ' is-on' : '') + '" data-act="' + t[0] + '" aria-pressed="' + !!on[t[0]] + '">' + t[1] + '</button>'; }).join('')
    + '<span class="goal-card-own">지금 보유 ' + (pity.charPulls + pity.weaponPulls) + '뽑 (캐릭터 ' + pity.charPulls + ' · 무기 ' + pity.weaponPulls + ')</span></div>';
  if (!rows[0].ph.hasAnyGoal && !rows[1].ph.hasAnyGoal) {
    return '<div class="goal-card">' + head + supplyHint + '<p class="planner-hint-text">위 버전 카드의 전반/후반에 캐릭터·무기 목표를 넣으면 부족한 뽑기와 금액을 계산합니다.</p></div>';
  }
  var hasPkg = gacha.packagePrice > 0 && gacha.packagePulls > 0;
  var totalSf = 0;

  var rowsHtml = rows.map(function(r, i) {
    var ph = r.ph;
    if (!ph.hasAnyGoal) {
      return '<div class="goal-row goal-row--dim"><div class="goal-row-head"><span class="goal-ver">' + r.label + '</span><span class="goal-sub">목표 없음</span></div></div>';
    }
    var need = ph.totalCharRequired + ph.totalWeaponRequired;
    var sf   = ph.totalShortfall;
    var have = need - sf;
    var left = r.left.commonPulls + r.left.characterOnlyPulls + r.left.weaponOnlyPulls;
    totalSf += sf;
    var haveW = Math.round(have / need * 100);
    var sub = r.dday ? [r.dday] : [], parts = [];
    if (ph.totalCharGoalCount)   { sub.push('캐릭터 ' + ph.totalCharGoalCount);  parts.push('캐릭터 ' + ph.totalCharGoalCount + '×' + pity.charAvg); }
    if (ph.totalWeaponGoalCount) { sub.push('무기 ' + ph.totalWeaponGoalCount); parts.push('무기 ' + ph.totalWeaponGoalCount + '×' + pity.weaponAvg); }
    var rate = sims[i] ? (sims[i].rate * 100).toFixed(1) + '%' : '--';
    return [
      '<div class="goal-row">',
      '<div class="goal-row-head"><span class="goal-ver">' + r.label + '</span><span class="goal-sub">' + sub.join(' · ') + '</span>',
      '<span class="goal-rate">달성 확률 ' + rate + '</span></div>',
      '<div class="goal-bar">',
      have > 0 ? '<div class="goal-bar-have" style="width:' + haveW + '%">' + (haveW >= 12 ? '보유 ' + Math.round(have) : '') + '</div>' : '',
      sf > 0 ? '<div class="goal-bar-short">' + (100 - haveW >= 12 ? '부족 ' + Math.round(sf) : '') + '</div>' : '',
      supplyBands(sParts, need),
      '</div>',
      '<div class="goal-row-foot"><span>필요 ' + Math.round(need) + '뽑 = ' + parts.join(' + ') + (i === 1 ? ' · 이번 버전에서 남는 재화 ' + Math.round(r.start) : '') + (supply ? ' · ' + supplyText : '') + '</span>',
      sf > 0
        ? '<strong class="goal-short">' + (hasPkg ? manwon(sf, gacha) : '부족 ' + Math.round(sf) + '뽑') + '</strong>'
        : '<strong class="goal-ok">충분 · ' + Math.round(left) + '뽑 남음</strong>',
      '</div>',
      '</div>'
    ].join('');
  }).join('');

  var total = totalSf > 0
    ? '<span>합계 부족 ' + Math.round(totalSf) + '뽑</span>'
      + (hasPkg ? '<span><strong>' + manwon(totalSf, gacha) + '</strong> <small>· ' + gacha.packagePulls + '뽑 패키지 ' + (totalSf / gacha.packagePulls).toFixed(1) + '개</small></span>' : '')
    : '<span class="goal-ok">지금 보유 재화로 목표 달성 가능</span>';
  return '<div class="goal-card">' + head + supplyHint + rowsHtml + '<div class="goal-total">' + total + '</div></div>';
}

// 과금 계산 칸: 버전별 전반/후반 예상 과금 + 필요 트럭·총 예상 금액 (부족 뽑수 ÷ 1트럭 뽑수 × 1트럭 가격)
function renderPlannerCost(rows, gacha) {
  if (!(gacha.packagePrice > 0 && gacha.packagePulls > 0)) {
    return '<p class="planner-hint-text">게임 관리 → ⚙ 천장 설정에서 1트럭 정보를 입력하면 과금을 계산합니다.</p>';
  }
  function won(sf) { return Math.round(sf / gacha.packagePulls * gacha.packagePrice); }
  function cell(h, halfLabel) {
    return [
      '<div class="cost-phase-cell' + (!h.hasGoal ? ' cost-phase-cell--dim' : '') + '">',
      '<span class="cost-phase-label">' + halfLabel + '</span>',
      '<span class="cost-phase-amount">' + won(h.sf).toLocaleString() + '원</span>',
      '</div>'
    ].join('');
  }
  function verCard(r, isCur) {
    var h = r.ph.halfSf;
    if (!h[0].hasGoal && !h[1].hasGoal) return '';
    return [
      '<div class="cost-ver-card' + (isCur ? ' cost-ver-card--cur' : '') + '">',
      '<div class="cost-ver-label">' + r.label + '</div>',
      '<div class="cost-ver-halves">', cell(h[0], '전반'), cell(h[1], '후반'), '</div>',
      '</div>'
    ].join('');
  }
  var cards   = verCard(rows[0], true) + verCard(rows[1], false);
  if (!cards) return '<p class="planner-hint-text">목표를 넣으면 예상 금액이 나옵니다.</p>';
  var totalSf = rows[0].ph.totalShortfall + rows[1].ph.totalShortfall;
  return [
    cards ? '<div class="planner-cum-title">구간별 예상 과금</div>' + cards + '<div class="planner-cost-divider"></div>' : '',
    totalSf === 0 ? '<p class="planner-hint-text planner-hint-text--ok" style="margin-bottom:6px">과금 없이 달성 가능합니다.</p>' : '',
    '<div class="planner-calc-rows planner-calc-rows--cost">',
    '<div class="planner-cr"><span>필요 트럭</span><strong>' + (totalSf / gacha.packagePulls).toFixed(1) + '</strong><span>트럭</span></div>',
    '<div class="planner-cr"><span>총 예상 금액</span><strong>' + won(totalSf).toLocaleString() + '</strong><span>원</span></div>',
    '</div>'
  ].join('');
}

function updatePlannerResult(gameId, pd) {
  var pity  = calcPitySummary(gameId);
  if (!pity) return;
  refreshPitySummary(gameId);   // 캐릭터 목표가 바뀌면 캐릭터/무기 보유 배분도 달라짐
  var gacha = getGachaConfig(gameId);
  var r     = calcVersionGoals(pd, pity);
  var nextVer = pd.nextVersion || plannerNextVersion(pd.version);
  var cr = r.cur.residual;
  var rows = [
    { label: '이번 버전' + (pd.version ? ' ' + escAttr(pd.version) : ''), ph: r.cur.phases,  left: cr, dday: plannerDDay(pd.endDate || plannerAutoEndDate(pd.startDate)).text },
    { label: '다음 버전' + (nextVer ? ' ' + escAttr(nextVer) : ''),        ph: r.next.phases, left: r.next.residual, start: cr.commonPulls + cr.characterOnlyPulls + cr.weaponOnlyPulls }
  ];
  function paint(sims) {
    paintKpis(rows[0], gacha, sims[0]);
    var el = document.getElementById('plannerCalcResult');
    if (el) el.innerHTML = renderGoalCard(rows, pity, gacha, sims, { supply: !!pd.showSupply, monthly: !!pd.showMonthly, pass: !!pd.showPass });
  }
  paint([null, null]);
  var costEl = document.getElementById('plannerCostResult');
  if (costEl) costEl.innerHTML = renderPlannerCost(rows, gacha);
  if (rows[0].ph.hasAnyGoal || rows[1].ph.hasAnyGoal) {
    getGachaRulesCached(gameId).then(function(rules) {
      paint([computePlannerSim(rows[0].ph, rules, gameId), computePlannerSim(rows[1].ph, rules, gameId)]);
    });
  }
}

function plannerDDay(effEnd) {
  if (!effEnd) return { text: '', cls: '' };
  var today = new Date(); today.setHours(0,0,0,0);
  var end   = new Date(effEnd); end.setHours(0,0,0,0);
  var diff  = Math.round((end - today) / 86400000);
  if (diff > 0)  return { text: 'D-' + diff,  cls: 'planner-dday--active' };
  if (diff === 0)return { text: 'D-Day',       cls: 'planner-dday--today'  };
  return           { text: '종료됨',           cls: 'planner-dday--ended'  };
}

function renderPlannerSummaryHtml(pd, gameId) {
  var startDate = pd.startDate || '';
  var endDate   = pd.endDate   || '';
  var autoEnd   = (startDate && !endDate) ? plannerAutoEndDate(startDate) : '';
  var effEnd    = endDate || autoEnd;
  var nextVer   = pd.nextVersion || plannerNextVersion(pd.version);
  var nextStart = effEnd || '';   // 다음 버전 시작일 = 현재 버전 종료일(같은 날)
  var nextEnd   = nextStart ? (pd.nextEndDate || plannerAutoEndDate(nextStart)) : '';
  var dd        = plannerDDay(effEnd);

  if (!pd.version && !startDate) return '';

  function halfToggle(pfx, open, activeHalf) {
    var fA = open && activeHalf === 'first';
    var sA = open && activeHalf === 'second';
    return [
      '<div class="planner-half-toggle">',
      '<button class="planner-half-btn' + (fA ? ' planner-half-btn--active' : '') + '" id="planner' + pfx + 'FirstBtn">전반</button>',
      '<button class="planner-half-btn' + (sA ? ' planner-half-btn--active' : '') + '" id="planner' + pfx + 'SecondBtn">후반</button>',
      '</div>'
    ].join('');
  }

  // 전반/후반 실제 날짜 구간 (후반 시작 = schedMidOf, 캘린더와 같은 규칙)
  function _md(x) { return x ? x.slice(5).replace('-', '/') : '?'; }
  function halfSchedHtml(s, e) {
    if (!s) return '';
    var mid = schedMidOf(gameId, s, e, pd.firstHalfDays);
    return '<div class="planner-half-sched">'
         + '<span class="phs-first">전반 ' + _md(s) + '~' + _md(mid) + '</span>'
         + '<span class="phs-second">후반 ' + _md(mid) + '~' + _md(e || '') + '</span>'
         + '</div>';
  }

  function goalInputs(domPfx, halfData) {
    return [
      '<div class="planner-sum-inputs">',
      '<div class="planner-sum-goal-row">',
      '<label class="planner-sum-goal-label">캐릭터</label>',
      '<input class="planner-input planner-num planner-num--sm" id="plan' + domPfx + 'CharGoal" type="number" min="0" step="1" value="' + (halfData.charGoal || 0) + '" />',
      '<span class="planner-unit">명</span>',
      '<label class="planner-sum-goal-label">무기</label>',
      '<input class="planner-input planner-num planner-num--sm" id="plan' + domPfx + 'WeaponGoal" type="number" min="0" step="1" value="' + (halfData.weaponGoal || 0) + '" />',
      '<span class="planner-unit">개</span>',
      '</div>',
      '</div>'
    ].join('');
  }

  var curHalfData = _plannerCurHalf === 'first' ? pd.cur.firstHalf : pd.cur.secondHalf;
  var curCard = [
    '<div class="planner-sum-card planner-sum-card--cur">',
    '<div class="planner-sum-card-info">',
    '<div class="planner-sum-next-label">현재 버전</div>',
    '<div class="planner-sum-top">',
    pd.version ? '<span class="planner-sum-ver">' + escAttr(pd.version) + '</span>' : '',
    dd.text    ? '<span class="planner-dday ' + dd.cls + '">' + dd.text + '</span>' : '',
    '</div>',
    (startDate || effEnd) ? '<div class="planner-sum-range">' + escAttr((startDate||'?') + ' ~ ' + (effEnd||'?')) + '</div>' : '',
    '</div>',
    '<div class="planner-sum-card-goal">',
    '<div class="planner-sum-goal-section-label">현재 버전 목표</div>',
    halfSchedHtml(startDate, effEnd),
    halfToggle('Cur', _plannerCurOpen, _plannerCurHalf),
    _plannerCurOpen ? goalInputs('Cur', curHalfData) : '',
    '</div>',
    '</div>'
  ].join('');

  if (!nextVer || !effEnd) {
    return '<div class="planner-summary">' + curCard + '</div>';
  }

  var nextHalfData = _plannerNextHalf === 'first' ? pd.next.firstHalf : pd.next.secondHalf;
  var nextCard = [
    '<div class="planner-sum-card planner-sum-card--next">',
    '<div class="planner-sum-card-info">',
    '<div class="planner-sum-next-label">다음 버전</div>',
    '<div class="planner-sum-next-ver">' + escAttr(nextVer) + '</div>',
    '<div class="planner-sum-range">' + escAttr(nextStart + ' ~ ' + nextEnd) + '</div>',
    '</div>',
    '<div class="planner-sum-card-goal">',
    '<div class="planner-sum-goal-section-label">다음 버전 목표</div>',
    halfSchedHtml(nextStart, nextEnd),
    halfToggle('Next', _plannerNextOpen, _plannerNextHalf),
    _plannerNextOpen ? goalInputs('Next', nextHalfData) : '',
    '</div>',
    '</div>'
  ].join('');

  return '<div class="planner-summary">' + curCard + nextCard + '</div>';
}

function renderPlannerSection(gameId) {
  var pd = loadPlannerData(gameId);
  return [
    '<div class="planner-section">',
    '  <div class="planner-title">버전 플래너<button class="planner-config-btn" id="plannerConfigBtn">⚙</button></div>',
    '  <div id="plannerSummary">' + renderPlannerSummaryHtml(pd, gameId) + '</div>',
    '  <div class="planner-bottom-row">',   // 두 칸 내용은 렌더 직후 updatePlannerResult가 채움
    '    <div class="planner-group planner-group--full">',
    '      <div id="plannerCalcResult"></div>',
    '    </div>',
    '    <div class="planner-group planner-group--half">',
    '      <div class="planner-group-label">과금 계산</div>',
    '      <div id="plannerCostResult"></div>',
    '    </div>',
    '  </div>',
    '</div>'
  ].join('');
}

function bindPlannerEvents(gameId) {
  function hk(half) { return half === 'first' ? 'firstHalf' : 'secondHalf'; }

  function flushGoalInputs(pd) {
    var curCg  = document.getElementById('planCurCharGoal');
    var curWg  = document.getElementById('planCurWeaponGoal');
    var nextCg = document.getElementById('planNextCharGoal');
    var nextWg = document.getElementById('planNextWeaponGoal');
    if (curCg)  pd.cur[hk(_plannerCurHalf)]   = { charGoal: parseInt(curCg.value)  || 0, weaponGoal: parseInt(curWg  ? curWg.value  : 0) || 0 };
    if (nextCg) pd.next[hk(_plannerNextHalf)] = { charGoal: parseInt(nextCg.value) || 0, weaponGoal: parseInt(nextWg ? nextWg.value : 0) || 0 };
  }

  function refreshSummary(pd) {
    var sumEl = document.getElementById('plannerSummary');
    if (sumEl) sumEl.innerHTML = renderPlannerSummaryHtml(pd, gameId);
  }

  function refreshResult(pd) {
    updatePlannerResult(gameId, pd);
  }

  var calcBox = document.getElementById('plannerCalcResult');
  if (calcBox) calcBox.addEventListener('click', function(e) {
    var btn = e.target.closest && e.target.closest('[data-act]');
    var key = btn && { supply: 'showSupply', monthly: 'showMonthly', pass: 'showPass' }[btn.dataset.act];
    if (!key) return;
    var pd = loadPlannerData(gameId);
    pd[key] = !pd[key];
    savePlannerData(gameId, pd);
    refreshResult(pd);
  });

  var cfgBtn = document.getElementById('plannerConfigBtn');
  if (cfgBtn) cfgBtn.addEventListener('click', function() { openPlannerConfigModal(gameId); });

  var summaryEl = document.getElementById('plannerSummary');
  if (!summaryEl) return;

  summaryEl.addEventListener('input', function(e) {
    if (!e.target.classList.contains('planner-input')) return;
    var pd = loadPlannerData(gameId);
    flushGoalInputs(pd);
    savePlannerData(gameId, pd);
    refreshResult(pd);
  });

  summaryEl.addEventListener('click', function(e) {
    var btn = e.target.closest ? e.target.closest('button') : (e.target.tagName === 'BUTTON' ? e.target : null);
    if (!btn) return;
    var id = btn.id;

    var halfMap = {
      plannerCurFirstBtn:   { which: 'cur',  half: 'first'  },
      plannerCurSecondBtn:  { which: 'cur',  half: 'second' },
      plannerNextFirstBtn:  { which: 'next', half: 'first'  },
      plannerNextSecondBtn: { which: 'next', half: 'second' }
    };
    var m = halfMap[id];
    if (!m) return;

    var pd = loadPlannerData(gameId);
    flushGoalInputs(pd);
    savePlannerData(gameId, pd);

    if (m.which === 'cur') {
      if (_plannerCurHalf === m.half && _plannerCurOpen) {
        _plannerCurOpen = false;
      } else {
        _plannerCurHalf = m.half;
        _plannerCurOpen = true;
      }
    } else {
      if (_plannerNextHalf === m.half && _plannerNextOpen) {
        _plannerNextOpen = false;
      } else {
        _plannerNextHalf = m.half;
        _plannerNextOpen = true;
      }
    }

    pd = loadPlannerData(gameId);
    refreshSummary(pd);
    refreshResult(pd);
  });
}

function loadPassData(gameId) {
  try {
    var raw = localStorage.getItem('pickup_manager_pass_' + gameId);
    if (raw) return JSON.parse(raw);
  } catch(e) {}
  // 복사본 반환 — 원본을 그대로 주면 패스 설정 저장 시 기본값 객체가 메모리에서 바뀜
  return JSON.parse(JSON.stringify(DEFAULT_PASS_DATA[gameId] || { monthly: { composition: '', conversion: '' }, regular: { composition: '', conversion: '' } }));
}

function savePassData(gameId, data) {
  try { localStorage.setItem('pickup_manager_pass_' + gameId, JSON.stringify(data)); } catch(e) {}
}

function renderPassCards(gameId) {
  var data = loadPassData(gameId);
  function card(title, type) {
    var d = (data[type] || {});
    var comp = d.composition || '';
    var conv = d.conversion  || '';
    return [
      '<div class="pass-card">',
      '  <div class="pass-card-header">',
      '    <span class="pass-card-title">' + title + '</span>',
      '  </div>',
      '  <div class="pass-card-body">',
      '    <div class="pass-card-row"><span class="pass-card-label">구성</span><span class="pass-card-value">' + (comp || '<span class="pass-empty">미등록</span>') + '</span></div>',
      '    <div class="pass-card-row pass-card-row--end"><span class="pass-card-label">환산</span><span class="pass-card-value pass-conversion">' + (conv || '') + '</span></div>',
      '  </div>',
      '  <button class="mp-cfg-btn pass-edit-btn pass-card-edit-btn" data-game="' + gameId + '" data-type="' + type + '" title="수정">⚙</button>',
      '</div>'
    ].join('');
  }
  return [
    '<div class="pass-cards">',
    card('월정액', 'monthly'),
    card('버전 패스', 'regular'),
    '</div>'
  ].join('');
}

function openPassEditModal(gameId, type) {
  var data  = loadPassData(gameId);
  var d     = data[type] || { composition: '', conversion: '' };
  var title = type === 'monthly' ? '월정액' : '버전 패스';
  var modal = document.getElementById('passEditModal');
  modal.innerHTML = [
    '<div class="char-detail-overlay" onclick="if(event.target===this)closePassEditModal()">',
    '<div class="char-detail-panel" style="max-width:420px;">',
    '<div class="detail-header">',
    '  <span class="detail-header-name">' + title + ' 수정</span>',
    '  <button class="detail-close-btn" onclick="closePassEditModal()">&#x2715;</button>',
    '</div>',
    '<div class="detail-body" style="padding:16px 20px;display:flex;flex-direction:column;gap:14px;">',
    '  <div class="edit-row"><label class="edit-label">구성</label>',
    '  <input class="edit-input" id="passEditComp" type="text" value="' + d.composition.replace(/"/g, '&quot;') + '" placeholder="예) 재화명 300 + 재화명 2,700"></div>',
    '  <div class="edit-row"><label class="edit-label">환산</label>',
    '  <input class="edit-input" id="passEditConv" type="text" value="' + d.conversion.replace(/"/g, '&quot;') + '" placeholder="예) 18.75뽑"></div>',
    '  <div class="edit-row"><label class="edit-label">가격 (원)</label>',
    '  <input class="edit-input" id="passEditPrice" type="text" inputmode="numeric" value="' + (d.price || '') + '" placeholder="' + (type === 'monthly' ? '5900' : '12000') + '"></div>',
    (type === 'regular'
      ? '  <label class="pass-auto-row"><input type="checkbox" id="passEditAuto"' + (d.auto ? ' checked' : '') + '> 매 버전 구매 — 캘린더에 다음 버전 패스 결제 예정 표시</label>'
      : '  <div class="pass-auto-row pass-auto-note">월정액은 만료일이 있으면 캘린더에 결제 예정으로 표시돼요</div>'),
    '</div>',
    '<div class="detail-footer">',
    '  <button class="detail-btn-cancel" onclick="closePassEditModal()">취소</button>',
    '  <button class="detail-btn-save" onclick="savePassEditModal(\'' + gameId + '\',\'' + type + '\')">저장</button>',
    '</div>',
    '</div></div>'
  ].join('');
  modal.style.display = 'block';
}

function savePassEditModal(gameId, type) {
  var comp = document.getElementById('passEditComp').value.trim();
  var conv = document.getElementById('passEditConv').value.trim();
  var price = parseInt(document.getElementById('passEditPrice').value.replace(/[^0-9]/g, ''), 10) || 0;
  var auto = document.getElementById('passEditAuto');
  var data = loadPassData(gameId);
  data[type] = { composition: comp, conversion: conv, price: price, auto: !!(auto && auto.checked) };
  savePassData(gameId, data);
  closePassEditModal();
  renderCurrencyPage();
}

function closePassEditModal() {
  var modal = document.getElementById('passEditModal');
  modal.style.display = 'none';
  modal.innerHTML = '';
}

function loadMonthlyPassEndDate(gameId) {
  try { return localStorage.getItem('pickup_manager_monthly_pass_' + gameId) || ''; } catch(e) { return ''; }
}

function saveMonthlyPassEndDate(gameId, dateStr) {
  try { localStorage.setItem('pickup_manager_monthly_pass_' + gameId, dateStr); } catch(e) {}
}
// 월정액 +30일 (재화 화면 +30일 버튼 · 캘린더 결제 기록 공용). 새 만료일 반환
function extendMonthlyPass(gameId) {
  var endDate = loadMonthlyPassEndDate(gameId);
  var base    = passResetToday();
  if (endDate) {
    var d = new Date(endDate); d.setHours(0,0,0,0);
    if (d > base) base = d;   // 이미 만료됐으면 오늘부터 30일 (지난 날짜에 더하면 그대로 만료)
  }
  base.setDate(base.getDate() + 30);
  var newEnd = toLocalYMD(base);
  saveMonthlyPassEndDate(gameId, newEnd);
  return newEnd;
}

// 로컬 타임존 기준 YYYY-MM-DD. toISOString()은 UTC로 변환돼 KST(UTC+9)에선 하루 밀리는
// 버그가 있어(예: +30일이 D-29로 저장됨) 로컬 날짜 문자열을 직접 만든다.
function toLocalYMD(d) {
  var y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
  return y + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}

// 게임 일일 리셋 05:00 기준의 '오늘'. 00:00~04:59는 아직 전날로 취급 → 하루 차감이 자정이 아닌 05:00에 일어난다.
var PASS_RESET_HOUR = 5;
function passResetToday() {
  var d = new Date(Date.now() - PASS_RESET_HOUR * 3600000);
  d.setHours(0, 0, 0, 0);
  return d;
}

function calcMonthlyPassDays(endDateStr) {
  if (!endDateStr) return null;
  var today = passResetToday();
  var end   = new Date(endDateStr); end.setHours(0,0,0,0);
  return Math.ceil((end - today) / 86400000);
}

// 월정액 일일 지급 설정: {currency: 재화id, amount: 하루 지급 수량} — 배지 ⚙ 팝업에서 편집(게임별)
function loadMonthlyDaily(gid) { try { var r = localStorage.getItem('pickup_manager_monthly_daily_' + gid); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
function saveMonthlyDaily(gid, obj) { try { localStorage.setItem('pickup_manager_monthly_daily_' + gid, JSON.stringify(obj)); } catch (e) {} }
function monthlyLastCredit(gid) { try { return localStorage.getItem('pickup_manager_monthly_lastcredit_' + gid) || ''; } catch (e) { return ''; } }

// 월정액 일일 지급 처리 — 총량은 안 바꾸고, 지급재화가 늘어난 그 기록의 증가분 중 일일수량만큼을
// 유료로 표기(freeDelta = delta − 유료분). 즉 +150이면 무료 60·유료 90으로 쪼갬. 하루 1회.
// entry(원장 항목)를 제자리에서 수정. 조건 안 맞으면 그대로 둠.
function applyMonthlyDailyToEntry(gid, entry) {
  if (window.syncInFlight) return;   // 서버 최신본 당겨오는 중이면 '오늘 이미 지급했는지'가 오래된 값 → 월정액 중복등록 방지 위해 보류
  var d = loadMonthlyDaily(gid);
  if (!d || d.currency !== entry.currency || !(parseInt(d.amount) > 0)) return;  // 지급재화가 바뀐 재화일 때만
  if (!(entry.delta > 0)) return;                            // 증가분만
  var days = calcMonthlyPassDays(loadMonthlyPassEndDate(gid));
  if (days === null || days < 0) return;                     // 미설정/만료
  var todayYmd = toLocalYMD(passResetToday());
  if (monthlyLastCredit(gid) === todayYmd) return;           // 오늘 이미 처리함
  var paid = Math.min(parseInt(d.amount), entry.delta);      // 증가분보다 크면 증가분까지만
  entry.freeDelta = entry.delta - paid;                      // 나머지는 무료 (총량/delta 불변)
  entry.monthlySub = true;                                   // 월정액 표기 플래그 — 유료분(delta−freeDelta)이 0이면 태그 자체가 안 뜸
  try { localStorage.setItem('pickup_manager_monthly_lastcredit_' + gid, todayYmd); } catch (e) {}
}

function monthlyPassState(gameId) {
  var end  = loadMonthlyPassEndDate(gameId);
  var days = calcMonthlyPassDays(end);
  var over = days === null || days <= 0;
  return { label: end ? (over ? '만료' : 'D-' + days) : '없음', cls: 'mp-badge ' + (over ? 'mp-badge--expired' : days <= 7 ? 'mp-badge--warn' : 'mp-badge--ok'),
    note: end ? end + ' 만료' : '⚙에서 만료일을 정할 수 있습니다' };
}
function refreshMonthlyPassBadge(gameId) {
  var badge = document.getElementById('monthlyPassBadge'), st = monthlyPassState(gameId);
  if (!badge) return;
  badge.className = st.cls;
  document.getElementById('mpDays').textContent = st.label;
  document.getElementById('mpNote').textContent = st.note;
}
function renderMonthlyPassBadge(gameId) {
  var st      = monthlyPassState(gameId);
  var cfg     = getGameConfig()[gameId];
  var curOpts = ((cfg && cfg.currencies) || []).map(function(c) { return '<option value="' + c.id + '">' + escAttr(c.name) + '</option>'; }).join('');
  return [
    '<div class="' + st.cls + '" id="monthlyPassBadge">',
    '  <span class="mp-days" id="mpDays">' + st.label + '</span>',
    '  <button class="mp-add-btn" id="mpAddBtn" data-game="' + gameId + '">+30일</button>',
    '  <button class="mp-cfg-btn" id="mpCfgBtn" data-game="' + gameId + '" title="날짜·일일지급 설정">⚙</button>',
    '  <div class="mp-cfg-popup" id="mpCfgPopup" style="display:none;">',
    '    <div class="mp-cfg-field"><span class="mp-cfg-lbl">만료일</span><input type="date" id="mpCfgDate" class="mp-cfg-input"></div>',
    '    <div class="mp-cfg-field"><span class="mp-cfg-lbl">일일 지급</span>',
    '      <select id="mpCfgCur" class="mp-cfg-input">' + curOpts + '</select>',
    '      <input type="number" inputmode="numeric" id="mpCfgAmount" class="mp-cfg-input mp-cfg-amt" placeholder="수량">',
    '    </div>',
    '    <div class="mp-cfg-hint">그날 첫 재화 변경 시 이 수량이 유료재화로 자동 기입됩니다</div>',
    '    <button class="mp-cfg-save" id="mpCfgSave">적용</button>',
    '  </div>',
    '</div>'
  ].join('');
}

function loadCurrencyData(gameId) {
  try {
    var raw = localStorage.getItem("pickup_manager_currency_" + gameId);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

// ── 재화 거래 내역(영수증) 원장 ── append-only, pickup_manager_ 접두사 → 계정별 Supabase 동기화(영구)
// 삭제 표식(tombstone): 지운 항목 ts 목록. 병합이 합집합이라 삭제가 되살아나는 걸 막음(어느 기기서 지워도 유지).
function loadLedgerTombstone(gameId) {
  try { var r = localStorage.getItem('pickup_manager_ledgerdel_' + gameId); var a = r ? JSON.parse(r) : []; return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
function loadLedger(gameId) {
  try {
    var raw = localStorage.getItem('pickup_manager_ledger_' + gameId);
    var arr = raw ? JSON.parse(raw) : [];
    var del = loadLedgerTombstone(gameId);
    if (del.length) { var s = {}; del.forEach(function (t) { s[t] = 1; }); arr = arr.filter(function (e) { return !(e && s[e.ts]); }); }  // 지운 항목 제외
    return arr;
  } catch (e) { return []; }
}
// 내용이 바뀐 기존 항목엔 수정 시각(mt) 기록 — 동기화 병합이 같은 항목이면 더 최근 수정본을 택함(다른 기기의 낡은 사본이 덮지 않게)
function saveLedger(gameId, arr) {
  try {
    var key = 'pickup_manager_ledger_' + gameId, prev = {}, now = Date.now();
    try { (JSON.parse(localStorage.getItem(key)) || []).forEach(function (e) { if (e) prev[e.ts] = JSON.stringify(e); }); } catch (e) {}
    arr.forEach(function (e) { if (e && prev[e.ts] && prev[e.ts] !== JSON.stringify(e)) e.mt = now; });
    localStorage.setItem(key, JSON.stringify(arr));
  } catch (e) {}
}

// 달력 날짜별 커스텀 뱃지 — 더블클릭으로 추가/편집. 개인 저장(pickup_manager_ 접두사 → 계정 동기화).
function loadCalBadges(gameId) {
  try { var raw = localStorage.getItem('pickup_manager_calbadge_' + gameId); return raw ? JSON.parse(raw) : {}; }
  catch (e) { return {}; }
}
function saveCalBadges(gameId, obj) {
  try { localStorage.setItem('pickup_manager_calbadge_' + gameId, JSON.stringify(obj)); } catch (e) {}
}
var _lastLedgerTs = 0;
// 같은 밀리초에 두 항목이 생기면 ts가 겹쳐 병합(union)에서 하나가 사라짐 → 이 기기 내에서 단조 증가로 유일 ts 보장
function newLedgerTs() {
  var t = Date.now();
  if (t <= _lastLedgerTs) t = _lastLedgerTs + 1;
  _lastLedgerTs = t;
  return t;
}
// 변경량 수정 반영: 편집 항목과 같은 재화의 이후(ts>=) 자동항목 잔고를 diff만큼 이동 + 현재 보유재화도 diff 반영.
// (delta가 diff만큼 바뀌면 그 시점 이후 running 잔고 전부 같은 양만큼 이동하고, 현재 보유량도 그만큼 달라짐)
function _ledgerApplyDeltaEdit(arr, editedEntry, diff) {
  if (!diff) return;
  arr.forEach(function (x) {
    if (x.type === 'auto' && x.currency === editedEntry.currency && x.ts >= editedEntry.ts && x.balanceAfter != null) {
      x.balanceAfter += diff;
    }
  });
  var data = loadCurrencyData(_ledgerGame);
  var cur = parseInt(data[editedEntry.currency]) || 0;
  saveCurrencyItem(_ledgerGame, editedEntry.currency, Math.max(0, cur + diff));   // 음수 방지, _ts 스탬프→동기화
}
function appendLedger(gameId, entry) {
  var arr = loadLedger(gameId);
  arr.push(entry);
  saveLedger(gameId, arr);
}
// 재화 id → 표시 이름
function currencyName(gameId, curId) {
  var cfg = getGameConfig()[gameId];
  if (cfg) { for (var i = 0; i < cfg.currencies.length; i++) if (cfg.currencies[i].id === curId) return cfg.currencies[i].name; }
  return curId || '';
}

var _ledgerGame = null;
var _ledgerMonth = null;  // 보고 있는 월 'YYYY-MM' (null이면 오늘이 속한 달)
var _ledgerDay = null;    // 달력에서 선택한 날 'YYYY-MM-DD' (null이면 월 전체)

// 달력 커스텀 일정 뱃지 타입 (subgamecals 스타일 — 색상·아이콘으로 구분). 더블클릭으로 추가.
var CAL_BADGE_TYPES = [
  { id: 'pickup',  label: '픽업',           short: '픽업',    icon: '★',  color: '#e5486d' },
  { id: 'update',  label: '업데이트',        short: '업데이트', icon: '⚡', color: '#e5a34d' },
  { id: 'stream',  label: '공식방송',        short: '방송',    icon: '📺', color: '#40c4d6' },
  { id: 'event',   label: '이벤트',          short: '이벤트',  icon: '🎉', color: '#3ea877' },
  { id: 'offline', label: '오프라인 이벤트', short: '오프라인', icon: '📍', color: '#8b7cff' },
  { id: 'release', label: '출시',            short: '출시',    icon: '🚀', color: '#c98c42' }
];
var CAL_BADGE_MAP = {};
CAL_BADGE_TYPES.forEach(function(t) { CAL_BADGE_MAP[t.id] = t; });
var _calClickTimer = null, _calClickYmd = null;  // 단일/더블 클릭 판별

// ts → 'YYYY-MM'
function ledgerYM(ts) {
  var d = new Date(ts);
  var m = d.getMonth() + 1;
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m;
}
function ledgerGoMonth(ym) {
  _ledgerMonth = ym;
  _ledgerDay = null;
  ledgerRerender();
}

// 내역 탭이 보이면 다시 그림
function ledgerRerender() {
  var tab = document.getElementById('tabLedger');
  if (tab && tab.style.display !== 'none') renderLedgerPage();
  renderSidebarSpend();  // 과금액 갱신
}

function ledgerYMD(ts) {
  var d = new Date(ts), p = function(n){ return n < 10 ? '0' + n : '' + n; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
// 'YYYY-MM' 을 delta개월 이동
function ymShift(ym, delta) {
  var d = new Date(parseInt(ym.slice(0, 4), 10), parseInt(ym.slice(5, 7), 10) - 1 + delta, 1);
  var mm = d.getMonth() + 1;
  return d.getFullYear() + '-' + (mm < 10 ? '0' : '') + mm;
}
// 게임별 재화→재화(기준재화) 환산 함수 반환. rate + pullValue(뽑 가치) 반영.
function ledgerRates(gameId) {
  var rate = {}, pullVal = {};
  [(typeof CURRENCY_CONFIG !== 'undefined' ? CURRENCY_CONFIG[gameId] : null), getGameConfig()[gameId]].forEach(function(cfg) {
    if (cfg && cfg.currencies) cfg.currencies.forEach(function(c) {
      if (rate[c.id] == null) { rate[c.id] = c.rate || 1; if (c.pullValue != null) pullVal[c.id] = c.pullValue; }
    });
  });
  var baseRate = 1;
  Object.keys(rate).forEach(function(k) { if (rate[k] > baseRate) baseRate = rate[k]; });
  return function(e) {
    var r = rate[e.currency] || baseRate;
    var pv = pullVal[e.currency] != null ? pullVal[e.currency] : baseRate;
    return Math.round(e.delta * (pv / r));
  };
}
// 원장 한 줄 HTML (auto / memo 공용) — 모달·페이지 공용
function ledgerRowHtml(gameId, e) {
  if (e.type === 'memo') {
    return '<div class="ledger-row ledger-row--memo">'
      + '<span class="ledger-date">' + ledgerFmtDate(e.ts) + '</span>'
      + '<span class="ledger-memo-mark">📝</span>'
      + '<span class="ledger-memo-text">' + ledgerEsc(e.memo)
        + (e.price != null ? '<span class="ledger-price"> · ' + e.price.toLocaleString() + '원</span>' : '')
        + '</span>'
      + '<button class="ledger-memo-btn" data-ts="' + e.ts + '" title="메모 수정">✎</button>'
      + '<button class="ledger-del-btn" data-ts="' + e.ts + '" title="삭제">🗑</button>'
      + '</div>';
  }
  var sign = e.delta > 0 ? '+' : '';
  var cls  = e.delta > 0 ? 'ledger-gain' : 'ledger-spend';
  return '<div class="ledger-row">'
    + '<span class="ledger-date">' + ledgerFmtDate(e.ts) + '</span>'
    + '<span class="ledger-cur">' + ledgerEsc(currencyName(gameId, e.currency)) + '</span>'
    + '<span class="ledger-delta ' + cls + '">' + sign + e.delta.toLocaleString() + '</span>'
    + '<span class="ledger-balance">' + (e.balanceAfter != null ? e.balanceAfter.toLocaleString() : '') + '</span>'
    + '<button class="ledger-memo-btn" data-ts="' + e.ts + '" title="이 항목 메모">📝</button>'
    + '<button class="ledger-del-btn" data-ts="' + e.ts + '" title="삭제">🗑</button>'
    + (function() {
        var split = (e.freeDelta != null && e.freeDelta !== e.delta);
        if (!e.memo && e.price == null && !split) return '';
        var s = '<span class="ledger-memo-text ledger-memo-inline">';
        if (split) s += '<span class="ledger-split-tag">무료 ' + e.freeDelta.toLocaleString() + ' · ' + (e.monthlySub ? '월정액 ' : '') + '유료 ' + (e.delta - e.freeDelta).toLocaleString() + '</span>';
        if (e.memo) s += (split ? ' ' : '') + ledgerEsc(e.memo);
        if (e.price != null) s += '<span class="ledger-price">' + ((e.memo || split) ? ' · ' : '') + e.price.toLocaleString() + '원</span>';
        return s + '</span>';
      })()
    + '</div>';
}
function ledgerSelectDay(ymd) {
  _ledgerDay = (_ledgerDay === ymd) ? null : ymd;  // 같은 날 다시 누르면 해제(월 전체)
  renderLedgerPage();
}

// 달력 날짜 더블클릭 → 일정 뱃지 유형 선택(여러 개 토글 가능)
function openCalBadgeMenu(gameId, ymd) {
  var modal = document.getElementById('ledgerModal');
  if (!modal) return;
  var dayLabel = parseInt(ymd.slice(5, 7), 10) + '월 ' + parseInt(ymd.slice(8, 10), 10) + '일';
  function curArr() { var a = loadCalBadges(gameId)[ymd]; if (!Array.isArray(a)) a = a ? [a] : []; return a; }
  var cur = curArr();
  var chips = CAL_BADGE_TYPES.map(function(t) {
    var on = cur.indexOf(t.id) !== -1;
    return '<button class="calbadge-chip' + (on ? ' calbadge-chip--on' : '') + '" data-type="' + t.id + '" style="--cbc:' + t.color + '">'
      + '<span class="calbadge-ic">' + t.icon + '</span>' + t.label + '</button>';
  }).join('');
  modal.innerHTML =
    '<div class="char-detail-overlay" id="cbmOverlay">'
    + '<div class="char-detail-panel" style="width:320px;">'
    + '<div class="detail-header"><div class="detail-header-info"><div class="detail-header-name">' + dayLabel + ' 일정 뱃지</div></div>'
    + '<button class="detail-close-btn" id="cbmClose">✕</button></div>'
    + '<div class="detail-body" style="gap:10px;"><div class="calbadge-grid">' + chips + '</div>'
    + '<p style="font-size: var(--fs-xs);color:var(--muted);margin:2px 0 0;">칩을 눌러 켜고/끄세요 · 여러 개 선택 가능</p></div>'
    + '</div></div>';
  modal.style.display = 'block';
  var close = function() { modal.style.display = 'none'; modal.innerHTML = ''; renderLedgerPage(); };
  document.getElementById('cbmClose').onclick = close;
  document.getElementById('cbmOverlay').onclick = function(e) { if (e.target === this) close(); };
  modal.querySelectorAll('.calbadge-chip').forEach(function(btn) {
    btn.onclick = function() {
      var type = this.dataset.type;
      var all = loadCalBadges(gameId);
      var arr = curArr();
      var i = arr.indexOf(type);
      if (i === -1) arr.push(type); else arr.splice(i, 1);
      if (arr.length) all[ymd] = arr; else delete all[ymd];
      saveCalBadges(gameId, all);
      this.classList.toggle('calbadge-chip--on');
    };
  });
}

// 상단 바 총 과금액 (전 게임 합산, 올해·이번 달) — 모든 탭에 표시
function renderSidebarSpend() {
  var el = document.getElementById('sidebarSpend');
  if (!el) return;
  var year = String(new Date().getFullYear());
  var curYm = ledgerYM(new Date().getTime());
  var yearSum = 0, monthSum = 0;
  try {
    Object.keys(getGameConfig()).forEach(function(g) {
      loadLedger(g).forEach(function(e) {
        if (e.price != null) {
          var eym = ledgerYM(e.ts);
          if (eym.slice(0, 4) === year) yearSum += e.price;
          if (eym === curYm) monthSum += e.price;
        }
      });
    });
  } catch (e) {}
  var mine = document.getElementById('menuSpend');
  if (mine) mine.textContent = year + '년 과금 ' + yearSum.toLocaleString() + '원';
  el.innerHTML = '<span class="ssp-label">과금</span>'
    + '<span class="ssp-year">' + year + '년 <b>' + yearSum.toLocaleString() + '원</b></span>'
    + '<span class="ssp-sep">·</span>'
    + '<span>이번 달 <b>' + monthSum.toLocaleString() + '원</b></span>';
}

function renderLedgerPage() {
  var gameId = _currencyTab || appState.currentGame;
  if (gameId !== _ledgerGame) { _ledgerMonth = null; _ledgerDay = null; }  // 게임 바뀌면 최신 월로
  _ledgerGame = gameId;
  // 재화 기록은 캘린더 탭의 '재화 기록' 보기 안(#ledgerBody)에 그린다. 다른 보기면 캘린더 탭 전체를 다시 그림
  var page = document.getElementById('ledgerBody');
  if (!page) { if (typeof renderCalendarTab === 'function') renderCalendarTab(); return; }
  if (!gameId) { page.innerHTML = '<div class="ledger-empty">게임을 선택하세요.</div>'; return; }

  var all = loadLedger(gameId).slice().sort(function(a, b) { return b.ts - a.ts; });
  var toJaehwa = ledgerRates(gameId);
  if (!_ledgerMonth) _ledgerMonth = ledgerYM(Date.now());   // 기본은 오늘이 속한 달(기록 없는 새 달이어도)
  var y = parseInt(_ledgerMonth.slice(0, 4), 10), m = parseInt(_ledgerMonth.slice(5, 7), 10);

  var monthEntries = all.filter(function(e) { return ledgerYM(e.ts) === _ledgerMonth; });
  // 재화 type: 공용(common)은 환산해 획득/소모 합산, 뽑기권(character/weapon)은 환산 안 하고 개수로 따로 집계
  var typeOf = {}, rateOf = {};
  [(typeof CURRENCY_CONFIG !== 'undefined' ? CURRENCY_CONFIG[gameId] : null), getGameConfig()[gameId]].forEach(function(cfg) {
    if (cfg && cfg.currencies) cfg.currencies.forEach(function(c) { if (typeOf[c.id] == null) { typeOf[c.id] = c.type || 'common'; rateOf[c.id] = c.rate || 1; } });
  });
  // 뽑기권 분류: 캐/무 전용뽑권 + '공용 뽑기권'(type common인데 rate 1 = 1장=1뽑, 예: 스타레일 전용권·젠레스 마스터테이프).
  // null = 진짜 공용재화(rate>1, 예: 성옥·환석) → 환산 대상.
  function _ticketBucket(cid) {
    var t = typeOf[cid];
    if (t === 'character') return 'char';
    if (t === 'weapon') return 'weapon';
    if ((t === 'common' || t == null) && rateOf[cid] === 1) return 'common';
    return null;
  }
  function _isTicket(cid) { return _ticketBucket(cid) !== null; }
  var dayAgg = {}, mGain = 0, mSpend = 0, mTChar = 0, mTWeapon = 0, mTCommon = 0;
  monthEntries.forEach(function(e) {
    var d = ledgerYMD(e.ts);
    if (!dayAgg[d]) dayAgg[d] = { gain: 0, spend: 0, paid: 0, tChar: 0, tWeapon: 0, tCommon: 0 };
    if (e.type === 'auto') {
      var b = _ticketBucket(e.currency);
      if (b === 'char')        { dayAgg[d].tChar   += e.delta; mTChar   += e.delta; }   // 캐뽑권 개수(그대로)
      else if (b === 'weapon') { dayAgg[d].tWeapon += e.delta; mTWeapon += e.delta; }   // 무뽑권 개수(그대로)
      else if (b === 'common') { dayAgg[d].tCommon += e.delta; mTCommon += e.delta; }   // 공용뽑권 개수(rate1, 그대로)
      else { var v = toJaehwa(e); if (v > 0) { dayAgg[d].gain += v; mGain += v; } else { dayAgg[d].spend += -v; mSpend += -v; } }
    }
    if (e.price != null) dayAgg[d].paid += e.price;
  });

  // 유료/무료 집계 (월/연/총)
  var curYear = _ledgerMonth.slice(0, 4);
  var mPaid = 0, mPaidN = 0, mFree = 0, yPaid = 0, yPaidN = 0, yFree = 0, tPaid = 0, tPaidN = 0;
  all.forEach(function(e) {
    var ym = ledgerYM(e.ts), iy = ym.slice(0, 4) === curYear, im = ym === _ledgerMonth;
    // 유료: 직접 입력한 가격(원)
    if (e.price != null) { tPaid += e.price; tPaidN++; if (iy) { yPaid += e.price; yPaidN++; } if (im) { mPaid += e.price; mPaidN++; } }
    // 무료 획득: 공용재화만(뽑기권 제외). 분할됐으면 무료분(freeDelta)만, 아니면 (가격 없는) 전체 획득
    if (e.type === 'auto' && e.delta > 0 && !_isTicket(e.currency)) {
      var freeAmt = (e.freeDelta != null) ? e.freeDelta : (e.price != null ? 0 : e.delta);
      if (freeAmt > 0) { var v = toJaehwa({ currency: e.currency, delta: freeAmt }); if (iy) yFree += v; if (im) mFree += v; }
    }
  });

  // 버전 캘린더: 현재 버전 + 앞뒤 버전 시작일(42일 주기)을 날짜별로 마킹
  var pd = loadPlannerData(gameId);
  var verMarks = {};    // 'YYYY-MM-DD' -> 버전 문자열
  var curVerInfo = null;
  if (pd.version && pd.startDate && !isNaN(new Date(pd.startDate).getTime())) {
    // 현재 버전 실제 종료일(관리자 지정 endDate 우선). 버전 주기 = 실제 길이 → 42일 고정 가정 제거
    // (엔드필드 1.4는 7/16~9/2 = 48일이라 +42로 추정하면 다음 버전 시작이 어긋남)
    var _curEnd = pd.endDate || plannerAutoEndDate(pd.startDate);
    var _period = Math.round((new Date(_curEnd) - new Date(pd.startDate)) / 86400000);
    if (!(_period > 0)) _period = 42;
    var _addDays = function(ymd, n) { var d = new Date(ymd); d.setDate(d.getDate() + n); return toLocalYMD(d); };
    // 앞으로: 현재→다음 경계는 실제 종료일, 그 이후는 실제 주기로 추정
    var _nextVer = pd.nextVersion || plannerNextVersion(pd.version);
    var _v = pd.version, _s = pd.startDate;
    for (var _f = 0; _f < 12 && _v && _s; _f++) {
      verMarks[_s] = _v;
      var _ns = (_f === 0) ? _curEnd : (_f === 1 && pd.nextEndDate) ? pd.nextEndDate : _addDays(_s, _period);
      var _nv = (_f === 0) ? _nextVer : plannerNextVersion(_v);
      if (!_ns || !_nv) break;
      _v = _nv; _s = _ns;
    }
    // 뒤로: 같은 실제 주기로 소급
    var _pv = pd.version, _ps = pd.startDate;
    for (var _b = 0; _b < 12; _b++) {
      var _pp = _pv.split('.'), _mi = parseInt(_pp[1] || 0);
      if (_mi <= 0) break;
      _ps = _addDays(_ps, -_period);
      _pv = parseInt(_pp[0] || 0) + '.' + (_mi - 1);
      verMarks[_ps] = _pv;
    }
    var _st = new Date(pd.startDate); _st.setHours(0, 0, 0, 0);
    var _td2 = new Date(); _td2.setHours(0, 0, 0, 0);
    curVerInfo = { ver: pd.version, start: pd.startDate, end: _curEnd, dplus: Math.round((_td2 - _st) / 86400000), next: _nextVer };
  }
  // 날짜 → 그 날의 버전, 버전 → 은은한 배경색
  var verBounds = Object.keys(verMarks).sort().map(function(k) { return { d: k, v: verMarks[k] }; });
  function verForDay(ymd) { var f = null; for (var i = 0; i < verBounds.length; i++) { if (verBounds[i].d <= ymd) f = verBounds[i].v; else break; } return f; }
  var VER_COLORS = ['rgba(109,94,252,.13)', 'rgba(76,150,120,.13)', 'rgba(201,140,66,.12)', 'rgba(88,150,220,.13)', 'rgba(201,95,125,.12)', 'rgba(120,126,150,.14)'];
  var VER_COLORS_SOLID = ['#6d5efc', '#3ea877', '#c98c42', '#4f8fdc', '#d15d7d', '#7a7e96'];
  function _verIdx(v) { var p = String(v).split('.'); return (parseInt(p[0] || 0) * 10 + parseInt(p[1] || 0)) % VER_COLORS.length; }
  function verColor(v) { return v ? VER_COLORS[_verIdx(v)] : ''; }
  function verColorSolid(v) { return v ? VER_COLORS_SOLID[_verIdx(v)] : ''; }

  // 버전 전반/후반 분할 (후반 시작 = schedMidOf, 캘린더와 같은 규칙)
  function ledgerMd(ymd) { return ymd ? (parseInt(ymd.slice(5, 7), 10) + '/' + parseInt(ymd.slice(8, 10), 10)) : ''; }
  var verSchedule = [];  // {ver, start, end, mid}
  for (var _vi = 0; _vi < verBounds.length; _vi++) {
    var _vs = verBounds[_vi].d;
    var _ve = (_vi + 1 < verBounds.length) ? verBounds[_vi + 1].d : plannerAutoEndDate(_vs);
    var _vm = schedMidOf(gameId, _vs, _ve, pd.firstHalfDays);
    verSchedule.push({ ver: verBounds[_vi].v, start: _vs, end: _ve, mid: _vm });
  }
  var halfStart = {};  // 후반 시작일 → '후반' (달력 배지)
  verSchedule.forEach(function(vp) { if (vp.mid && vp.mid !== vp.start) halfStart[vp.mid] = '후반'; });

  // 달력 셀
  var firstWd = new Date(y, m - 1, 1).getDay();
  var daysIn = new Date(y, m, 0).getDate();
  var todayYmd = ledgerYMD(new Date().getTime());
  var wd = ['일', '월', '화', '수', '목', '금', '토'];
  var calBadges = loadCalBadges(gameId);   // 날짜별 커스텀 일정 뱃지(더블클릭)
  var cells = '';
  for (var i = 0; i < firstWd; i++) cells += '<div class="lcal-cell lcal-blank"></div>';
  for (var day = 1; day <= daysIn; day++) {
    var ymd = _ledgerMonth + '-' + (day < 10 ? '0' : '') + day;
    var ag = dayAgg[ymd];
    var col = (firstWd + day - 1) % 7;
    var cls = 'lcal-cell' + (ag ? ' lcal-has' : '') + (_ledgerDay === ymd ? ' lcal-sel' : '') + (todayYmd === ymd ? ' lcal-today' : '') + (col === 0 ? ' lcal-sun' : col === 6 ? ' lcal-sat' : '');
    var vbg = verColor(verForDay(ymd));
    cells += '<div class="' + cls + '" data-ymd="' + ymd + '"' + (vbg ? ' style="background:' + vbg + '"' : '') + '>'
      + '<span class="lcal-date">' + day + '</span>'
      + (verMarks[ymd] ? '<span class="lcal-ver' + (curVerInfo && verMarks[ymd] === curVerInfo.ver ? ' lcal-ver-cur' : '') + '">v' + verMarks[ymd] + ' 전반</span>' : '')
      + (halfStart[ymd] ? '<span class="lcal-ver lcal-ver-half">후반</span>' : '')
      + (calBadges[ymd] ? (Array.isArray(calBadges[ymd]) ? calBadges[ymd] : [calBadges[ymd]]).map(function(tid) { var t = CAL_BADGE_MAP[tid]; return t ? '<span class="lcal-badge-ev" style="--cbc:' + t.color + '">' + t.icon + '<b>' + t.label + '</b></span>' : ''; }).join('') : '')
      + (ag && ag.gain ? '<span class="lcal-amt lcal-gain">+' + ag.gain.toLocaleString() + '</span>' : '')
      + (ag && ag.spend ? '<span class="lcal-amt lcal-spend">−' + ag.spend.toLocaleString() + '</span>' : '')
      + (ag && (ag.tChar || ag.tWeapon || ag.tCommon) ? '<span class="lcal-amt lcal-ticket">🎟' + [ag.tChar ? '캐' + (ag.tChar > 0 ? '+' : '') + ag.tChar : '', ag.tWeapon ? '무' + (ag.tWeapon > 0 ? '+' : '') + ag.tWeapon : '', ag.tCommon ? '공용' + (ag.tCommon > 0 ? '+' : '') + ag.tCommon : ''].filter(Boolean).join(' ') + '</span>' : '')
      + (ag && ag.paid ? '<span class="lcal-amt lcal-paid">₩' + ag.paid.toLocaleString() + '</span>' : '')
      + '</div>';
  }

  var WD_KO = ['일', '월', '화', '수', '목', '금', '토'];
  var listHtml;
  if (_ledgerDay) {                                          // 특정 날 선택 → 그 날 기록 그대로(flat)
    var dayList = monthEntries.filter(function(e) { return ledgerYMD(e.ts) === _ledgerDay; });
    listHtml = dayList.length
      ? '<div class="ledger-list">' + dayList.map(function(e) { return ledgerRowHtml(gameId, e); }).join('') + '</div>'
      : '<div class="ledger-empty">이 날 기록이 없습니다.</div>';
  } else {                                                   // 이 달 전체 → 하루 단위 접힘, 클릭하면 시간별로 펼침(네이티브 details 아코디언)
    var order = [], byDay = {};
    monthEntries.forEach(function(e) { var d = ledgerYMD(e.ts); if (!byDay[d]) { byDay[d] = []; order.push(d); } byDay[d].push(e); });  // monthEntries는 최신순 → 날짜도 최신순
    listHtml = order.length ? order.map(function(d) {
      var ag = dayAgg[d] || { gain: 0, spend: 0, paid: 0, tChar: 0, tWeapon: 0, tCommon: 0 };
      var dl = parseInt(d.slice(5, 7), 10) + '/' + parseInt(d.slice(8, 10), 10) + ' (' + WD_KO[new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).getDay()] + ')';  // 로컬 파싱(UTC파싱은 타임존 따라 요일 틀어짐)
      var bits = [];
      if (ag.gain) bits.push('<span class="ledger-sum--gain">획득 +' + ag.gain.toLocaleString() + '</span>');
      if (ag.spend) bits.push('<span class="ledger-sum--spend">소모 −' + ag.spend.toLocaleString() + '</span>');
      var tk = [];
      if (ag.tChar) tk.push('캐뽑권 ' + (ag.tChar > 0 ? '+' : '') + ag.tChar);
      if (ag.tWeapon) tk.push('무뽑권 ' + (ag.tWeapon > 0 ? '+' : '') + ag.tWeapon);
      if (ag.tCommon) tk.push('뽑기권 ' + (ag.tCommon > 0 ? '+' : '') + ag.tCommon);
      if (tk.length) bits.push('<span class="ledger-sum--ticket">' + tk.join(' · ') + '</span>');
      if (ag.paid) bits.push('<span class="ledger-sum--paid">₩' + ag.paid.toLocaleString() + '</span>');
      return '<details class="ledger-day-group">'
        + '<summary class="ledger-day-group-head"><span class="ldg-date">' + dl + '</span>'
        + '<span class="ldg-sum">' + bits.join(' ') + '<span class="ldg-count">' + byDay[d].length + '건</span></span></summary>'
        + '<div class="ledger-list">' + byDay[d].map(function(e) { return ledgerRowHtml(gameId, e); }).join('') + '</div>'
        + '</details>';
    }).join('') : '<div class="ledger-empty">이 달 기록이 없습니다. 재화 수량을 바꾸면 자동으로 남습니다.</div>';
  }
  var dayLabel = _ledgerDay ? (parseInt(_ledgerDay.slice(5, 7), 10) + '월 ' + parseInt(_ledgerDay.slice(8, 10), 10) + '일') : '이 달 전체';
  var _da = _ledgerDay ? (dayAgg[_ledgerDay] || { gain: 0, spend: 0, tChar: 0, tWeapon: 0, tCommon: 0 }) : null;   // 기록 없는 날=0 (월 합계 아님)
  var dGain = _da ? _da.gain : mGain;
  var dSpend = _da ? _da.spend : mSpend;
  var dTChar = _da ? _da.tChar : mTChar;
  var dTWeapon = _da ? _da.tWeapon : mTWeapon;
  var dTCommon = _da ? _da.tCommon : mTCommon;
  var _tkBits = [];
  if (dTChar) _tkBits.push('캐뽑권 ' + (dTChar > 0 ? '+' : '') + dTChar.toLocaleString());
  if (dTWeapon) _tkBits.push('무뽑권 ' + (dTWeapon > 0 ? '+' : '') + dTWeapon.toLocaleString());
  if (dTCommon) _tkBits.push('뽑기권 ' + (dTCommon > 0 ? '+' : '') + dTCommon.toLocaleString());
  var ticketSum = _tkBits.length ? ' <span class="ledger-sum--ticket">' + _tkBits.join(' · ') + '</span>' : '';

  function paidHtml(sum, n) { return '<span class="lps-paid">유료 <b>' + sum.toLocaleString() + '원</b>' + (n ? ' <em>(' + n + ')</em>' : '') + '</span>'; }
  function freeHtml(amt) { return '<span class="lps-free">무료 획득 <b>' + amt.toLocaleString() + '</b></span>'; }

  var verBanner = curVerInfo ? [
    '<div class="ledger-ver-banner">',
    '  <span class="lvb-badge">v' + curVerInfo.ver + '</span>',
    '  <span class="lvb-main">현재 버전 · ' + curVerInfo.start + ' 시작' + (curVerInfo.dplus >= 0 ? ' · D+' + curVerInfo.dplus : '') + '</span>',
    (curVerInfo.next && curVerInfo.end ? '  <span class="lvb-next">다음 v' + curVerInfo.next + ' · ' + curVerInfo.end + '</span>' : ''),
    '  <button class="planner-config-btn lvb-edit" id="lvbEditVer" title="버전 편집(관리자)">⚙</button>',
    '</div>'
  ].join('') : '';

  // 이 달에 걸치는 버전 일정 범례 (달 넘어가는 일정도 시작~종료로 명확히)
  var monthStartYmd = _ledgerMonth + '-01';
  var monthEndYmd = _ledgerMonth + '-' + (daysIn < 10 ? '0' : '') + daysIn;
  var schedRows = verSchedule.filter(function(vp) { return vp.start <= monthEndYmd && vp.end >= monthStartYmd; })
    .map(function(vp) {
      var col = verColorSolid(vp.ver) || 'rgba(255,255,255,.2)';
      var isCur = curVerInfo && vp.ver === curVerInfo.ver;
      return '<div class="lsch-row' + (isCur ? ' lsch-row--cur' : '') + '">'
        + '<span class="lsch-badge" style="background:' + col + '">v' + vp.ver + '</span>'
        + '<span class="lsch-ph"><b>전반</b> ' + ledgerMd(vp.start) + '~' + ledgerMd(vp.mid) + '</span>'
        + '<span class="lsch-ph lsch-ph2"><b>후반</b> ' + ledgerMd(vp.mid) + '~' + ledgerMd(vp.end) + '</span>'
        + '</div>';
    }).join('');
  var schedHtml = schedRows ? '<div class="ledger-sched"><div class="ledger-sched-title">이 달 버전 일정</div>' + schedRows + '</div>' : '';

  page.innerHTML = [
    '<div class="ledger-cal-head">',
    '  <button class="ledger-today-btn" id="lpToday" title="오늘 날짜로 이동">오늘</button>',
    '  <button class="ledger-nav-btn" id="lpPrev" title="이전 달">◀</button>',
    '  <span class="ledger-cal-title">' + y + '년 ' + m + '월</span>',
    '  <button class="ledger-nav-btn" id="lpNext" title="다음 달">▶</button>',
    '</div>',
    verBanner,
    schedHtml,
    '<div class="ledger-cal">',
    '  <div class="lcal-wd">' + wd.map(function(w, ix) { return '<span' + (ix === 0 ? ' class="lcal-sun"' : ix === 6 ? ' class="lcal-sat"' : '') + '>' + w + '</span>'; }).join('') + '</div>',
    '  <div class="lcal-grid">' + cells + '</div>',
    '</div>',
    '<div class="ledger-price-summary">',
    '  <div class="lps-row"><span class="lps-label">이 달</span>' + paidHtml(mPaid, mPaidN) + freeHtml(mFree) + '</div>',
    '  <div class="lps-row"><span class="lps-label">' + curYear + '년</span>' + paidHtml(yPaid, yPaidN) + freeHtml(yFree) + '</div>',
    '  <div class="lps-row lps-total"><span class="lps-label">총합</span>' + paidHtml(tPaid, tPaidN) + '</div>',
    '</div>',
    '<div class="ledger-day-head"><span class="ledger-day-title">' + dayLabel + '</span>',
    '  <span class="ledger-day-sum"><span class="ledger-sum--gain">획득 +' + dGain.toLocaleString() + '</span> <span class="ledger-sum--spend">소모 −' + dSpend.toLocaleString() + '</span>' + ticketSum + '</span>',
    '</div>',
    listHtml,
    '<div class="ledger-page-footer"><button class="detail-btn-cancel" id="lpAddMemo">＋ 메모 추가</button></div>'
  ].join('');

  document.getElementById('lpPrev').addEventListener('click', function() { ledgerGoMonth(ymShift(_ledgerMonth, -1)); });
  document.getElementById('lpNext').addEventListener('click', function() { ledgerGoMonth(ymShift(_ledgerMonth, 1)); });
  document.getElementById('lpToday').addEventListener('click', function() { _ledgerMonth = ledgerYM(Date.now()); _ledgerDay = ledgerYMD(Date.now()); renderLedgerPage(); });
  var _lvbE = document.getElementById('lvbEditVer'); if (_lvbE) _lvbE.addEventListener('click', function() { openPlannerConfigModal(gameId); });
  var addb = document.getElementById('lpAddMemo'); if (addb) addb.addEventListener('click', ledgerAddMemo);
  // 단일클릭=날짜 선택, 더블클릭=일정 뱃지. 단일클릭은 재렌더로 셀을 교체하므로
  // 네이티브 dblclick이 안 잡힌다 → 단일클릭을 살짝 지연시켜 수동 판별.
  page.querySelectorAll('.lcal-cell:not(.lcal-blank)').forEach(function(c) {
    c.addEventListener('click', function() {
      var ymd = this.dataset.ymd; if (!ymd) return;
      if (_calClickTimer && _calClickYmd === ymd) {              // 두 번째 클릭 → 더블클릭
        clearTimeout(_calClickTimer); _calClickTimer = null; _calClickYmd = null;
        openCalBadgeMenu(_ledgerGame, ymd);
        return;
      }
      if (_calClickTimer) clearTimeout(_calClickTimer);
      _calClickYmd = ymd;
      _calClickTimer = setTimeout(function() { _calClickTimer = null; _calClickYmd = null; ledgerSelectDay(ymd); }, 240);
    });
  });
  page.querySelectorAll('.ledger-memo-btn').forEach(function(b) { b.addEventListener('click', function() { ledgerSetMemo(parseInt(this.dataset.ts, 10)); }); });
  page.querySelectorAll('.ledger-del-btn').forEach(function(b) { b.addEventListener('click', function() { ledgerDelete(parseInt(this.dataset.ts, 10)); }); });
}

// 다른 기기의 실시간 동기화가 로컬에 반영됐을 때 현재 보이는 탭을 다시 그림 (auth.js가 호출)
window.onRemoteSync = function () {
  try {
    // 메모리 캐시(로스터·카드 순서)를 저장소에서 다시 읽음 — 안 그러면 다음 저장이 낡은 메모리로 다른 기기 변경분을 덮어씀
    Object.keys(appState.rosters).forEach(function (g) { appState.rosters[g] = loadRoster(g); });
    _charCustomOrder = null;
    var c = document.getElementById('tabCurrency'), l = document.getElementById('tabLedger');
    if (c && c.style.display !== 'none') renderCurrencyPage();
    else if (l && l.style.display !== 'none') renderCalendarTab();
    setThemeGame(_themeGame);   // 다른 기기에서 바꾼 색 반영
    if (appState.currentGame && isCardGridGame(appState.currentGame)) setGame(appState.currentGame);   // 캐릭터 목록 재병합 + 카드 다시 그림
  } catch (e) {}
};

function ledgerFmtDate(ts) {
  var d = new Date(ts), p = function(n) { return n < 10 ? '0' + n : '' + n; };
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
function ledgerEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function ledgerDelete(ts) {
  var arr = loadLedger(_ledgerGame);
  var target = null;
  for (var i = 0; i < arr.length; i++) { if (arr[i].ts === ts) { target = arr[i]; break; } }
  // 자동(재화변경) 기록이면 삭제 = 그 변경 취소 → 보유재화도 delta만큼 되돌림
  var isAuto = !!(target && target.type === 'auto' && typeof target.delta === 'number' && target.delta !== 0);
  var msg = isAuto
    ? '이 기록(' + currencyName(_ledgerGame, target.currency) + ' ' + (target.delta > 0 ? '+' : '') + target.delta.toLocaleString() + ')을 삭제할까요?\n보유재화도 그만큼 ' + (target.delta > 0 ? '줄어듭니다' : '늘어납니다') + '. (되돌릴 수 없음)'
    : '이 내역을 삭제할까요? (되돌릴 수 없음)';
  if (!confirm(msg)) return;
  // 삭제 표식 기록 → 병합/다른 기기에서 되살아나지 않음 (표식도 동기화됨)
  var del = loadLedgerTombstone(_ledgerGame);
  if (del.indexOf(ts) === -1) { del.push(ts); try { localStorage.setItem('pickup_manager_ledgerdel_' + _ledgerGame, JSON.stringify(del)); } catch (e) {} }
  if (isAuto) {
    // 이후 같은재화 잔고 + 현재 보유재화를 delta만큼 되돌림(음수 방지)
    arr.forEach(function (x) {
      if (x.type === 'auto' && x.currency === target.currency && x.ts > target.ts && x.balanceAfter != null) x.balanceAfter -= target.delta;
    });
    var data = loadCurrencyData(_ledgerGame);
    var cur = parseInt(data[target.currency]) || 0;
    saveCurrencyItem(_ledgerGame, target.currency, Math.max(0, cur - target.delta));
  }
  saveLedger(_ledgerGame, arr.filter(function (e) { return e.ts !== ts; }));
  ledgerRerender();
}

function ledgerSetMemo(ts) {
  var arr = loadLedger(_ledgerGame);
  var e = null;
  for (var i = 0; i < arr.length; i++) if (arr[i].ts === ts) { e = arr[i]; break; }
  if (!e) return;
  _openMemoEditor(e);
}

// 새 독립 메모 항목 추가
function ledgerAddMemo() { _openMemoEditor(null); }

// 지정 날짜(YYYY-MM-DD)에 메모를 놓기 위한 ts — 그 날의 현재 시각 기준, 기존 ts와 안 겹치게(union 병합 유실 방지)
function ledgerTsForDate(ymd) {
  var n = new Date(), p = ymd.split('-');
  var t = new Date(+p[0], +p[1] - 1, +p[2], n.getHours(), n.getMinutes(), n.getSeconds(), n.getMilliseconds()).getTime();
  var used = {};
  loadLedger(_ledgerGame).forEach(function (e) { if (e && e.ts != null) used[e.ts] = 1; });
  while (used[t]) t++;
  return t;
}

// entry=null이면 새 메모 생성, 아니면 해당 항목 편집.
// auto 획득 항목은 무료/유료 분할(무료분만 무료 재화로 집계) 입력을 제공한다.
var LEDGER_QUICK_AMTS = [[119000, '트럭'], [65000, '반트럭'], [12000, '패스'], [5900, '월정액']];
function _openMemoEditor(entry) {
  var isNew  = !entry;
  var isAuto = !!(entry && entry.type === 'auto' && entry.delta > 0);   // 유료/무료 split은 획득(양수)만
  var isAutoEdit = !!(entry && entry.type === 'auto');                  // 변경량 편집은 획득·소모 모두
  var memo   = entry ? (entry.memo || '') : '';
  var price  = entry ? entry.price : null;
  var delta  = isAuto ? entry.delta : 0;
  var freeD  = isAuto ? (entry.freeDelta != null ? entry.freeDelta : delta) : 0;
  // 날짜 입력칸: 새 메모 + 기존 항목(메모·재화기록) 모두. 재화기록 날짜변경은 보유재화 불변(재배치만),
  // [잔고] 스냅샷은 그대로라 옮긴 날짜선 실제 잔고와 다르게 보일 수 있음(기록 위치 교정용).
  var showDate = true;
  var defDate  = isNew ? (_ledgerDay || ledgerYMD(Date.now())) : ledgerYMD(entry.ts);

  var quickBtns = LEDGER_QUICK_AMTS.map(function(q) {
    return '<button type="button" class="ledger-quick-btn" data-amt="' + q[0] + '">' + q[0].toLocaleString() + '원<em>' + q[1] + '</em></button>';
  }).join('');
  var splitHtml = isAuto ? [
    '  <div class="ledger-split">',
    '    <div class="ledger-split-title">획득 +' + delta.toLocaleString() + ' 나누기 (개수)</div>',
    '    <div class="ledger-split-row">',
    '      <label>유료 <input type="text" inputmode="numeric" id="ledgerSplitPaid" value="' + (delta - freeD) + '"></label>',
    '      <span>무료 <b id="ledgerSplitFree">' + freeD + '</b></span>',
    '      <label class="ledger-monthly-check"><input type="checkbox" id="ledgerMonthlySub"' + (entry && entry.monthlySub ? ' checked' : '') + '> 월정액</label>',
    '    </div>',
    '    <div class="ledger-split-note">유료분은 재화 환산하지 않습니다(결제 금액은 위 \'가격\'에 입력). 무료분만 무료 재화 획득으로 집계됩니다.</div>',
    '  </div>'
  ].join('') : '';

  var wrap = document.createElement('div');
  wrap.className = 'char-detail-overlay ledger-memo-overlay';
  wrap.innerHTML = [
    '<div class="char-detail-panel ledger-memo-editor">',
    '  <div class="detail-header"><span class="detail-header-name">' + (isNew ? '메모 추가' : (isAutoEdit ? '변경량 · 메모' : '메모 · 가격')) + '</span>',
    '    <button class="detail-close-btn" data-act="cancel">&#x2715;</button></div>',
    '  <div class="ledger-memo-fields">',
    (isAutoEdit ? '    <label class="ledger-memo-field"><span>변경량 (±)</span><input type="text" inputmode="numeric" id="ledgerDeltaEdit" value="' + entry.delta + '"></label>' : ''),
    (showDate ? '    <label class="ledger-memo-field"><span>날짜</span><input type="date" id="ledgerMemoDate" value="' + defDate + '"></label>' : ''),
    '    <label class="ledger-memo-field"><span>메모</span>',
    '      <input type="text" id="ledgerMemoText" value="' + ledgerEsc(memo) + '" placeholder="예: 월정액 결제"></label>',
    '    <label class="ledger-memo-field"><span>가격 (원)</span>',
    '      <input type="text" inputmode="numeric" id="ledgerMemoPrice" value="' + (price != null ? price : '') + '" placeholder="선택 · 비우면 표시 안 함"></label>',
    '    <div class="ledger-quick-amts">' + quickBtns + '</div>',
    splitHtml,
    '  </div>',
    '  <div class="detail-footer">',
    '    <button class="detail-btn-save" id="ledgerMemoSave">저장</button>',
    '  </div>',
    '</div>'
  ].join('');
  document.body.appendChild(wrap);
  function close() { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); }
  wrap.addEventListener('click', function(ev) { if (ev.target === wrap) close(); });
  wrap.querySelector('[data-act="cancel"]').addEventListener('click', close);
  wrap.querySelectorAll('.ledger-quick-btn').forEach(function(b) {
    b.addEventListener('click', function() { document.getElementById('ledgerMemoPrice').value = this.dataset.amt; });
  });
  if (isAuto) {
    document.getElementById('ledgerSplitPaid').addEventListener('input', function() {
      var v = parseInt(this.value.replace(/[^0-9]/g, ''), 10);
      if (isNaN(v)) v = 0;
      v = Math.max(0, Math.min(delta, v));
      document.getElementById('ledgerSplitFree').textContent = (delta - v);
    });
  }
  document.getElementById('ledgerMemoSave').addEventListener('click', function() {
    var m = document.getElementById('ledgerMemoText').value.trim();
    var praw = document.getElementById('ledgerMemoPrice').value.replace(/[^0-9]/g, '');
    var pv = parseInt(praw, 10);
    var hasPrice = praw !== '' && !isNaN(pv) && pv > 0;
    // 변경량 편집(auto 항목, ± 허용) — 빈값/오류면 기존값 유지
    var newDelta = entry ? entry.delta : 0;
    if (isAutoEdit) {
      var draw = document.getElementById('ledgerDeltaEdit').value.replace(/[^0-9-]/g, '');
      var pd = parseInt(draw, 10);
      if (!isNaN(pd)) newDelta = pd;
    }
    var effDelta = isAutoEdit ? newDelta : delta;   // split 계산 기준(변경량 반영)
    var freeVal = null;
    if (isAuto) {   // 유료/무료 split은 획득(양수)에만
      var praw2 = document.getElementById('ledgerSplitPaid').value.replace(/[^0-9]/g, '');
      var pos = Math.max(0, effDelta);
      var paidCount = (praw2 === '' || isNaN(parseInt(praw2, 10))) ? 0 : Math.max(0, Math.min(pos, parseInt(praw2, 10)));
      freeVal = pos - paidCount;  // 무료분 = 전체 − 유료 입력
    }
    if (isNew && !m && !hasPrice) { close(); return; }
    var a2 = loadLedger(_ledgerGame);
    if (isNew) {
      var dEl = document.getElementById('ledgerMemoDate');
      var ymd = (dEl && dEl.value) ? dEl.value : ledgerYMD(Date.now());
      var ne = { ts: ledgerTsForDate(ymd), type: 'memo', memo: m };
      if (hasPrice) ne.price = pv;
      a2.push(ne);
      _ledgerMonth = ymd.slice(0, 7); _ledgerDay = ymd;   // 새 메모가 보이도록 그 날짜로 이동
    } else {
      for (var j = 0; j < a2.length; j++) {
        if (a2[j].ts === entry.ts) {
          a2[j].memo = m;
          if (hasPrice) a2[j].price = pv; else delete a2[j].price;
          // 변경량 수정 → 차이만큼 (이 항목+이후 같은재화 잔고) 보정 + 현재 보유재화 반영
          if (isAutoEdit && newDelta !== a2[j].delta) {
            var diff = newDelta - a2[j].delta;
            a2[j].delta = newDelta;
            _ledgerApplyDeltaEdit(a2, a2[j], diff);   // 이 항목+이후 잔고 이동 + 현재 보유재화 반영
          }
          // 유료/무료 재조정 (변경량 반영된 effDelta 기준). 소모/0은 split 없음
          if (isAuto && effDelta > 0 && freeVal != null && freeVal !== effDelta) a2[j].freeDelta = freeVal;
          else delete a2[j].freeDelta;
          // 월정액 체크 → 유료분이 있을 때 '월정액 유료'로 표기 (freeDelta가 delta와 같으면=유료0이라 태그 자체가 안 뜸)
          var _msChk = document.getElementById('ledgerMonthlySub');
          if (_msChk && _msChk.checked) a2[j].monthlySub = true; else delete a2[j].monthlySub;
          // 날짜 변경(메모 항목) → 옛 ts 삭제표식 + 새 날짜의 ts로 재배치(다기기 병합서 중복/유실 방지)
          if (showDate) {
            var dEl2 = document.getElementById('ledgerMemoDate');
            var newYmd = (dEl2 && dEl2.value) ? dEl2.value : ledgerYMD(a2[j].ts);
            if (newYmd !== ledgerYMD(a2[j].ts)) {
              var del2 = loadLedgerTombstone(_ledgerGame);
              if (del2.indexOf(a2[j].ts) === -1) { del2.push(a2[j].ts); try { localStorage.setItem('pickup_manager_ledgerdel_' + _ledgerGame, JSON.stringify(del2)); } catch (e) {} }
              a2[j].ts = ledgerTsForDate(newYmd);
              _ledgerMonth = newYmd.slice(0, 7); _ledgerDay = newYmd;   // 옮긴 날짜가 보이도록 이동
            }
          }
          break;
        }
      }
    }
    saveLedger(_ledgerGame, a2);
    close();
    ledgerRerender();
  });
  var _mt = document.getElementById('ledgerMemoText'); if (_mt) _mt.focus();
}

function saveCurrencyItem(gameId, curId, val) {
  try {
    var data = loadCurrencyData(gameId);
    data[curId] = val;
    if (!data._ts) data._ts = {};
    data._ts[curId] = Date.now();   // 필드별 최종수정 시각 — 다기기 병합서 '더 최근에 고친 값'만 남겨 유실 방지
                                    // ponytail: 벽시계 LWW, 기기 간 시계 오차(수초)만큼만 오정렬 가능 — 개인용엔 충분
    localStorage.setItem("pickup_manager_currency_" + gameId, JSON.stringify(data));
  } catch (e) {}
}

// ── 재화 읽기 ── PC의 읽기 프로그램(tools/currency-reader)이 지금 떠 있는 게임 화면에서 재화를 한 번 읽어 오면 손으로 고친 것과 똑같이 남긴다
var READER_URL = 'http://127.0.0.1:38417/';
var READER_WHY = {
  nogame: '켜져 있는 게임이 없습니다. 게임을 켜고 재화가 보이는 화면에서 다시 누르세요.',
  covered: '게임 화면이 가려져 있습니다. 게임 윗줄이 보이게 두고 다시 누르세요.',
  empty: '게임 화면에서 재화를 찾지 못했습니다. 재화가 윗줄에 보이는 화면(뽑기 등)을 띄우고 다시 누르세요.',
  error: '읽는 중에 문제가 생겼습니다. 다시 눌러 보세요.',
  fail: '읽기 프로그램이 켜지지 않았습니다. 처음이라면 tools/currency-reader/install.ps1을 한 번 실행하세요.',
  blocked: '브라우저가 이 사이트의 PC 프로그램 접속을 막고 있습니다. 주소창 왼쪽 아이콘 → 사이트 설정에서 이 기기·로컬 네트워크 접속을 허용하고 새로고침하세요.'
};
var _reader = { busy: false, msg: '' };

function readerShow(busy, text) {
  _reader = { busy: busy, msg: text };
  var btn = document.getElementById('readerBtn');
  if (!btn) return;
  btn.disabled = busy;
  btn.textContent = busy ? '읽는 중…' : '게임 화면에서 재화 읽기';
  document.getElementById('readerMsg').textContent = text;
}

// 접속 실패가 브라우저의 차단 때문인지(true) 프로그램이 안 켜져서인지 구분한다. 크롬 버전에 따라 권한 이름이 다르고, 없는 브라우저도 있다
function readerBlocked() {
  return Promise.all(['loopback-network', 'local-network-access'].map(function(name) {
    return Promise.resolve().then(function() { return navigator.permissions.query({ name: name }); })
      .then(function(p) { return p.state === 'denied'; }, function() { return false; });
  })).then(function(a) { return a.indexOf(true) !== -1; });
}

function readerStart() {
  readerShow(true, '브라우저가 프로그램 열기나 이 기기 접속을 물으면 허용하세요.');
  location.href = 'game-currency:start';   // install.ps1이 등록한 주소
  readerAsk(Date.now() + 20000);
}

function readerAsk(until) {
  setTimeout(function() {
    fetch(READER_URL).then(function(r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function(d) {
      if (d.done) readerApply(d.found, d.why); else readerAsk(until);
    }, function() {
      return readerBlocked().then(function(blocked) {
        if (blocked || Date.now() > until) readerShow(false, READER_WHY[blocked ? 'blocked' : 'fail']);
        else readerAsk(until);
      });
    });
  }, 700);
}

function readerApply(found, why) {
  // 서버 최신본을 받는 중이거나 값을 직접 고치는 중이면 조금 뒤에 — 낡은 보유량과 견주면 변화량이 틀린다
  var el = document.activeElement;
  if (window.syncInFlight || (document.hasFocus() && el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName))) {
    setTimeout(function() { readerApply(found, why); }, 500);
    return;
  }
  var config = getGameConfig(), lines = [];
  Object.keys(found).forEach(function(game) {
    var list = (config[game] && config[game].currencies) || [];
    lines.push((config[game] || CURRENCY_CONFIG[game]).name + ' — ' + Object.keys(found[game]).map(function(icon) {
      // id가 아니라 아이콘 파일로 맞춘다 — 지웠다 다시 추가한 재화는 id가 cur_… 로 바뀌어 있다
      function same(c) { return (c.icon || '').split('/').pop().replace(/\.[^.]+$/, '') === icon; }
      var cur = list.filter(same)[0], n = found[game][icon];
      if (!cur) return CURRENCY_CONFIG[game].currencies.filter(same)[0].name + ' ' + n.toLocaleString() + '(재화 목록에 없어 못 적음)';
      var before = parseInt(loadCurrencyData(game)[cur.id]) || 0;
      if (n !== before) {
        var entry = { ts: Date.now(), type: 'auto', currency: cur.id, delta: n - before, balanceAfter: n, memo: '' };
        applyMonthlyDailyToEntry(game, entry);
        appendLedger(game, entry);
        saveCurrencyItem(game, cur.id, n);
      }
      return cur.name + ' ' + n.toLocaleString();
    }).join(', '));
  });
  readerShow(false, lines.length ? '읽었습니다. ' + lines.join(' / ') : READER_WHY[why || 'empty']);
  if (lines.length) window.onRemoteSync();   // 보이는 탭 다시 그리기
}

function renderCurrencyPage() {
  var page = document.getElementById("currencyPage");
  if (!page) return;

  var config = getGameConfig();
  var gameIds = Object.keys(config);
  if (gameIds.length === 0) {
    page.innerHTML = '<p class="no-data" style="padding:24px;">게임이 없습니다. 게임을 추가하세요.</p>';
    return;
  }

  var activeGame = _currencyTab;
  if (!activeGame || !config[activeGame]) {
    activeGame = (appState.currentGame && config[appState.currentGame]) ? appState.currentGame : gameIds[0];
  }

  if (document.getElementById('tabCurrency').style.display !== 'none') setThemeGame(activeGame);   // 다른 탭에서 게임 관리 창이 다시 그릴 땐 색을 안 바꿈

  var cfg = config[activeGame];
  var saved = loadCurrencyData(activeGame);

  var rowsHtml = cfg.currencies.map(function(cur) {
    var val = saved[cur.id] || 0;
    var pulls = Math.floor(val / cur.rate);
    var iconHtml = cur.icon
      ? '<img class="currency-icon" src="' + escAttr(cur.icon) + '" alt="" onerror="if(this.src.indexOf(\'.webp\')===-1){this.src=this.src.replace(/\\.[^.]+$/,\'.webp\')}else{this.style.display=\'none\';this.nextElementSibling.style.display=\'flex\'}" />'
        + '<div class="currency-icon-fallback" style="display:none">' + escAttr(cur.name.charAt(0)) + '</div>'
      : '<div class="currency-icon-fallback" style="display:flex">' + escAttr(cur.name.charAt(0)) + '</div>';
    var t = cur.type || 'common';
    var typeSelect = '<select class="currency-type-select" data-game="' + activeGame + '" data-id="' + cur.id + '">'
      + '<option value="common"'    + (t === 'common'    ? ' selected' : '') + '>공용</option>'
      + '<option value="character"' + (t === 'character' ? ' selected' : '') + '>캐릭터</option>'
      + '<option value="weapon"'    + (t === 'weapon'    ? ' selected' : '') + '>무기</option>'
      + '</select>';
    var nameHtml = (cur.note ? escAttr(cur.name) + '<span class="currency-note">' + escAttr(cur.note) + '</span>' : escAttr(cur.name)) + typeSelect;
    return [
      '<div class="currency-row" draggable="true" data-id="' + cur.id + '">',
      '  <span class="drag-handle">⠿</span>',
      '  <div class="currency-icon-wrap">' + iconHtml + '</div>',
      '  <div class="currency-name">' + nameHtml + '</div>',
      '  <input class="currency-input" type="text" inputmode="numeric" value="' + val.toLocaleString() + '"',
      '    data-id="' + cur.id + '" data-game="' + activeGame + '" data-rate="' + cur.rate + '" />',
      '  <span class="currency-unit">개</span>',
      '  <span class="currency-equals">= <strong class="currency-pulls" data-id="' + cur.id + '">' + pulls + '</strong>뽑</span>',
      '  <span class="currency-desc">' + escAttr(cur.desc) + '</span>',
      '  <div class="currency-row-actions">',
      '    <button class="currency-row-btn" data-action="edit" title="재화 수정" aria-label="재화 수정" data-game="' + activeGame + '" data-id="' + cur.id + '">✏</button>',
      '    <button class="currency-row-btn" data-action="delete" title="재화 삭제" aria-label="재화 삭제" data-game="' + activeGame + '" data-id="' + cur.id + '">✕</button>',
      '  </div>',
      '</div>'
    ].join('');
  }).join('');

  var totalPulls = cfg.currencies.reduce(function(sum, cur) {
    return sum + Math.floor((saved[cur.id] || 0) / cur.rate);
  }, 0);

  var pity = calcPitySummary(activeGame);

  _plannerCurHalf  = 'first';
  _plannerNextHalf = 'first';
  _plannerCurOpen  = false;
  _plannerNextOpen = false;

  page.innerHTML = [
    '<div class="currency-header">',
    '  <div class="currency-header-top">',
    '    <div class="kpis">',
    '      <div class="kpi kpi--main"><span>지금 보유</span><b><span id="currencyTotalPulls">' + totalPulls + '</span>뽑</b>',
    pity ? '      <small>캐릭터 <b id="pityCharPulls">' + pity.charPulls + '</b> · 무기 <b id="pityWeaponPulls">' + pity.weaponPulls + '</b></small>' : '',
    '      </div>',
    '      <div class="kpi"><span>이번 버전 부족</span><div id="kpiShort"></div></div>',
    '      <div class="kpi"><span>예상 금액</span><div id="kpiCost"></div></div>',
    '      <div class="kpi"><span>월정액</span>' + renderMonthlyPassBadge(activeGame) + '<small id="mpNote">' + monthlyPassState(activeGame).note + '</small></div>',
    '    </div>',
    '    <div class="picks" id="currencyPicks" aria-label="진행 중·예정 픽업">' + renderPicks(activeGame) + '</div>',
    '  </div>',
    '  <details class="pass-details"' + (_passOpen ? ' open' : '') + '><summary>월정액·패스 구성 보기</summary>' + renderPassCards(activeGame) + '</details>',
    '</div>',
    '<div class="currency-content">',
    '  <div class="currency-rows">' + rowsHtml + '</div>',
    '</div>',
    '<div class="currency-add-row">',
    '  <button class="currency-add-btn" data-game="' + activeGame + '">+ 재화 추가</button>',
    '  <button class="ledger-open-btn" data-game="' + activeGame + '">📋 내역</button>',
    /Windows/.test(navigator.userAgent) ? '  <button class="reader-btn" id="readerBtn"></button><span class="reader-msg" id="readerMsg" role="status"></span>' : '',
    '</div>',
    renderPlannerSection(activeGame)
  ].join('');

  page.querySelector('.pass-details').addEventListener('toggle', function() { _passOpen = this.open; });

  var readerBtn = document.getElementById('readerBtn');
  if (readerBtn) { readerBtn.addEventListener('click', readerStart); readerShow(_reader.busy, _reader.msg); }

  // 재화 추가
  page.querySelectorAll('.currency-add-btn').forEach(function(btn) {
    btn.addEventListener('click', function() { openCurrencyConfigModal(this.dataset.game, null); });
  });

  // 거래 내역 → 캘린더 탭의 '재화 기록' 보기로 전환 (이 게임)
  page.querySelectorAll('.ledger-open-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      _currencyTab = this.dataset.game;
      _schedFilter = this.dataset.game;
      _schedView = 'ledger'; try { localStorage.setItem('pm_sched_view', 'ledger'); } catch (e) {}
      var lt = document.querySelector('.nav-tab[data-tab="ledger"]');
      if (lt) lt.click();
    });
  });

  // 재화 행 편집/삭제
  page.querySelectorAll('.currency-row-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var action = this.dataset.action;
      var gid = this.dataset.game;
      var cid = this.dataset.id;
      if (action === 'edit') {
        openCurrencyConfigModal(gid, cid);
      } else if (action === 'delete') {
        if (!confirm('이 재화를 삭제하시겠습니까?')) return;
        deleteCurrency(gid, cid);
        renderCurrencyPage();
      }
    });
  });

  // 재화 용도 변경
  page.querySelectorAll('.currency-type-select').forEach(function(sel) {
    sel.addEventListener('change', function() {
      editCurrencyType(this.dataset.game, this.dataset.id, this.value);
      updatePlannerResult(this.dataset.game, loadPlannerData(this.dataset.game));
    });
  });

  // 입력값 계산 (+ - 수식 지원)
  function parseCurrencyInput(raw) {
    var str = (raw || '').replace(/,/g, '').replace(/\s+/g, '');
    if (!str) return 0;
    // 수식이 포함된 경우
    if (/[+\-]/.test(str.slice(1))) {
      var tokens = str.split(/(?=[+\-])/);
      var result = 0;
      for (var i = 0; i < tokens.length; i++) {
        var n = parseInt(tokens[i]) || 0;
        result += n;
      }
      return Math.max(0, result);
    }
    return Math.max(0, parseInt(str) || 0);
  }

  page.querySelectorAll('.currency-input').forEach(function(input) {
    input.addEventListener('focus', function() {
      this._ledgerBefore = parseCurrencyInput(this.value);   // 편집 전 값(원장 델타용)
      var raw = this.value.replace(/,/g, '');
      this.value = raw || '';
      var el = this;
      requestAnimationFrame(function() {
        el.setSelectionRange(el.value.length, el.value.length);
      });
    });
    input.addEventListener('blur', function() {
      var num = parseCurrencyInput(this.value);
      this.value = num.toLocaleString();
      // 원장 자동 기록: 편집 전후 변동분(±)이 있으면 한 줄 남김
      if (this._ledgerBefore != null && num !== this._ledgerBefore) {
        var entry = {
          ts: newLedgerTs(), type: 'auto', currency: this.dataset.id,
          delta: num - this._ledgerBefore, balanceAfter: num, memo: ''
        };
        // 월정액 지급재화가 오늘 처음 늘어난 거면 증가분 중 일일수량만큼 유료로 표기(총량 불변)
        applyMonthlyDailyToEntry(this.dataset.game, entry);
        appendLedger(this.dataset.game, entry);
        this._ledgerBefore = num;
      }
    });
    input.addEventListener('keydown', function(e) {
      if (e.key === 'Enter') this.blur();
    });
    input.addEventListener('input', function() {
      var gameId = this.dataset.game;
      var curId  = this.dataset.id;
      var rate   = parseInt(this.dataset.rate) || 1;
      var val    = parseCurrencyInput(this.value);
      saveCurrencyItem(gameId, curId, val);
      var pullsEl = page.querySelector('.currency-pulls[data-id="' + curId + '"]');
      if (pullsEl) pullsEl.textContent = Math.floor(val / rate);
      var totalEl = document.getElementById('currencyTotalPulls');
      if (totalEl) {
        var cfg2 = getGameConfig()[gameId];
        if (!cfg2) return;
        var total = cfg2.currencies.reduce(function(sum, cur) {
          var el = page.querySelector('.currency-input[data-id="' + cur.id + '"]');
          var v  = el ? parseCurrencyInput(el.value) : (loadCurrencyData(gameId)[cur.id] || 0);
          return sum + Math.floor(v / cur.rate);
        }, 0);
        totalEl.textContent = total;
      }
      refreshPitySummary(gameId);
      updatePlannerResult(gameId, loadPlannerData(gameId));
    });
  });

  // 패스 카드 수정 버튼
  page.querySelectorAll('.pass-edit-btn').forEach(function(btn) {
    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      openPassEditModal(this.dataset.game, this.dataset.type);
    });
  });

  // 월정액 +30일
  var mpBtn = document.getElementById('mpAddBtn');
  if (mpBtn) {
    mpBtn.addEventListener('click', function() {
      extendMonthlyPass(this.dataset.game);
      refreshMonthlyPassBadge(this.dataset.game);
    });
  }

  // 월정액 ⚙ 설정 버튼
  var mpCfgBtn = document.getElementById('mpCfgBtn');
  if (mpCfgBtn) {
    mpCfgBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      var popup = document.getElementById('mpCfgPopup');
      if (!popup) return;
      if (popup.style.display === 'none') {
        var gid = this.dataset.game;
        var cur = loadMonthlyPassEndDate(gid);
        var inp = document.getElementById('mpCfgDate');
        if (inp) inp.value = cur || '';
        var d = loadMonthlyDaily(gid) || {};
        var cs = document.getElementById('mpCfgCur'); if (cs && d.currency) cs.value = d.currency;
        var as = document.getElementById('mpCfgAmount'); if (as) as.value = d.amount || '';
        popup.style.display = 'flex';
      } else {
        popup.style.display = 'none';
      }
    });
  }
  var mpCfgSave = document.getElementById('mpCfgSave');
  if (mpCfgSave) {
    mpCfgSave.addEventListener('click', function() {
      var gid = (document.getElementById('mpCfgBtn') || {}).dataset && document.getElementById('mpCfgBtn').dataset.game;
      if (!gid) return;
      // 일일 지급 설정(재화·수량) 저장 — 날짜 없이도 저장됨
      var cs = document.getElementById('mpCfgCur'), as = document.getElementById('mpCfgAmount');
      if (cs && as) saveMonthlyDaily(gid, { currency: cs.value, amount: parseInt(as.value) || 0 });
      // 만료일은 입력됐을 때만 저장 + 배지 갱신
      var inp = document.getElementById('mpCfgDate');
      if (inp && inp.value) {
        saveMonthlyPassEndDate(gid, inp.value);
        refreshMonthlyPassBadge(gid);
      }
      document.getElementById('mpCfgPopup').style.display = 'none';
    });
  }
  if (!window._mpCfgCloseBound) {          // 매 렌더마다 document에 리스너가 쌓이던 누수 → 최초 1회만 바인딩(요소는 클릭 시 id로 재조회)
    window._mpCfgCloseBound = true;
    document.addEventListener('click', function mpCfgClose(e) {
      var popup = document.getElementById('mpCfgPopup');
      var btn   = document.getElementById('mpCfgBtn');
      if (popup && btn && !popup.contains(e.target) && !btn.contains(e.target)) {
        popup.style.display = 'none';
      }
    });
  }

  // 드래그 앤 드롭 순서 변경
  var rowsEl = page.querySelector('.currency-rows');
  if (rowsEl) {
    var _dragSrcId = null;
    rowsEl.addEventListener('dragstart', function(e) {
      var row = e.target.closest ? e.target.closest('.currency-row[data-id]') : null;
      if (!row) return;
      _dragSrcId = row.dataset.id;
      e.dataTransfer.effectAllowed = 'move';
      row.classList.add('currency-row--dragging');
    });
    rowsEl.addEventListener('dragend', function() {
      _dragSrcId = null;
      rowsEl.querySelectorAll('.currency-row--dragging, .currency-row--drag-over').forEach(function(el) {
        el.classList.remove('currency-row--dragging', 'currency-row--drag-over');
      });
    });
    rowsEl.addEventListener('dragover', function(e) {
      var row = e.target.closest ? e.target.closest('.currency-row[data-id]') : null;
      if (!row || !_dragSrcId || row.dataset.id === _dragSrcId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      rowsEl.querySelectorAll('.currency-row--drag-over').forEach(function(el) { el.classList.remove('currency-row--drag-over'); });
      row.classList.add('currency-row--drag-over');
    });
    rowsEl.addEventListener('dragleave', function(e) {
      var row = e.target.closest ? e.target.closest('.currency-row[data-id]') : null;
      if (row) row.classList.remove('currency-row--drag-over');
    });
    rowsEl.addEventListener('drop', function(e) {
      var row = e.target.closest ? e.target.closest('.currency-row[data-id]') : null;
      if (!row || !_dragSrcId || row.dataset.id === _dragSrcId) return;
      e.preventDefault();
      reorderCurrencies(activeGame, _dragSrcId, row.dataset.id);
    });
  }

  bindPlannerEvents(activeGame);
  updatePlannerResult(activeGame, loadPlannerData(activeGame));

  // 후반 시작일은 픽업 데이터가 있어야 맞음 → 아직 안 읽었으면 읽은 뒤 픽업 캐릭터와 플래너 카드만 다시 그림
  if (CARD_GRID_CONFIG[activeGame] && !_schedChars[activeGame]) schedEnsureChars([activeGame]).then(function() {
    var sum = document.getElementById('plannerSummary');
    if (!sum || (_currencyTab || appState.currentGame) !== activeGame) return;
    document.getElementById('currencyPicks').innerHTML = renderPicks(activeGame);
    if (sum.contains(document.activeElement)) return;
    sum.innerHTML = renderPlannerSummaryHtml(loadPlannerData(activeGame), activeGame);
  });
}

// ── INTERNAL ──────────────────────────────────────────────────────────────────
// Section 11: Game Config Management

// 사용자가 명시적으로 삭제한 "기본 게임" id 목록 (자동 병합에서 제외해 삭제 의도 존중)
function loadDeletedDefaults() {
  try { var raw = localStorage.getItem('pickup_manager_deleted_defaults'); return raw ? JSON.parse(raw) : []; }
  catch (e) { return []; }
}

function getGameConfig() {
  var stored = null;
  try { var raw = localStorage.getItem('pickup_manager_game_config'); if (raw) stored = JSON.parse(raw); } catch (e) {}
  if (!stored) return JSON.parse(JSON.stringify(CURRENCY_CONFIG));  // 신규 계정: 전체 기본값
  // 저장된 설정에 없는 기본 게임을 복원(병합) — 단, 사용자가 삭제한 기본 게임은 제외.
  var deleted = loadDeletedDefaults();
  Object.keys(CURRENCY_CONFIG).forEach(function(gid) {
    if (!stored[gid] && deleted.indexOf(gid) === -1) stored[gid] = JSON.parse(JSON.stringify(CURRENCY_CONFIG[gid]));
  });
  return stored;
}

function saveGameConfig(config) {
  try {
    localStorage.setItem('pickup_manager_game_config', JSON.stringify(config));
  } catch (e) {}
}

// 게임 목록 순서 재정렬 — 객체 key 삽입 순서가 곧 표시 순서라, 새 순서대로 재구성해 저장한다.
function reorderGames(orderedIds) {
  var config = getGameConfig();
  var next = {};
  for (var i = 0; i < orderedIds.length; i++) {
    if (config[orderedIds[i]]) next[orderedIds[i]] = config[orderedIds[i]];
  }
  // 혹시 누락된 게임이 있으면 뒤에 보존
  Object.keys(config).forEach(function(id) { if (!next[id]) next[id] = config[id]; });
  saveGameConfig(next);
}

function addGame(name, id) {
  var config = getGameConfig();
  if (config[id]) return false;
  // id가 기본 게임이면 기본 통화까지 복원, 아니면 빈 커스텀
  config[id] = CURRENCY_CONFIG[id] ? JSON.parse(JSON.stringify(CURRENCY_CONFIG[id])) : { name: name, isCustom: true, currencies: [] };
  saveGameConfig(config);
  // 삭제 목록에서 제거(다시 추가했으므로)
  var del = loadDeletedDefaults();
  var i = del.indexOf(id);
  if (i !== -1) { del.splice(i, 1); try { localStorage.setItem('pickup_manager_deleted_defaults', JSON.stringify(del)); } catch (e) {} }
  return true;
}

function editGameName(gameId, newName) {
  var config = getGameConfig();
  if (!config[gameId]) return;
  config[gameId].name = newName;
  saveGameConfig(config);
}

function deleteGame(gameId) {
  var config = getGameConfig();
  delete config[gameId];
  saveGameConfig(config);
  // 기본 게임을 삭제하면 자동 병합에서 제외되도록 기록(삭제 의도 존중 — 커스텀 게임은 기록 안 함)
  if (CURRENCY_CONFIG[gameId]) {
    var del = loadDeletedDefaults();
    if (del.indexOf(gameId) === -1) { del.push(gameId); try { localStorage.setItem('pickup_manager_deleted_defaults', JSON.stringify(del)); } catch (e) {} }
  }
  try { localStorage.removeItem('pickup_manager_currency_' + gameId); } catch (e) {}
  if (appState.currentGame === gameId) {
    appState.currentGame = null;
    appState.characters = [];
    renderPlaceholder('게임을 선택해주세요.');
  }
}

function addCurrency(gameId, cur) {
  var config = getGameConfig();
  if (!config[gameId]) return;
  config[gameId].currencies.push(cur);
  saveGameConfig(config);
}

function editCurrency(gameId, curId, updated) {
  var config = getGameConfig();
  if (!config[gameId]) return;
  var currencies = config[gameId].currencies;
  for (var i = 0; i < currencies.length; i++) {
    if (currencies[i].id === curId) {
      Object.assign(currencies[i], updated);
      break;
    }
  }
  saveGameConfig(config);
}

function reorderCurrencies(gameId, fromId, toId) {
  var config = getGameConfig();
  if (!config[gameId]) return;
  var arr = config[gameId].currencies;
  var fromIdx = -1, toIdx = -1;
  for (var i = 0; i < arr.length; i++) {
    if (arr[i].id === fromId) fromIdx = i;
    if (arr[i].id === toId)   toIdx   = i;
  }
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
  arr.splice(toIdx, 0, arr.splice(fromIdx, 1)[0]);
  saveGameConfig(config);
  renderCurrencyPage();
}

function deleteCurrency(gameId, curId) {
  var config = getGameConfig();
  if (!config[gameId]) return;
  config[gameId].currencies = config[gameId].currencies.filter(function(c) { return c.id !== curId; });
  saveGameConfig(config);
  try {
    var data = loadCurrencyData(gameId);
    delete data[curId];
    localStorage.setItem('pickup_manager_currency_' + gameId, JSON.stringify(data));
  } catch (e) {}
}

function hsvToHex(h, s, v) {
  return '#' + [5, 3, 1].map(function(n) {
    var k = (n + h / 60) % 6;
    return ('0' + Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16)).slice(-2);
  }).join('');
}
function hexToHsv(hex) {
  var r = parseInt(hex.substr(1, 2), 16) / 255, g = parseInt(hex.substr(3, 2), 16) / 255, b = parseInt(hex.substr(5, 2), 16) / 255;
  var v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  var h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, v ? d / v : 0, v];
}

// 팔레트 창 — 브라우저 기본 팔레트엔 색 코드 칸을 따로 넣을 수 없어 직접 그림.
// onPick(hex, done): 고르는 동안 done=false, 저장하면 true. 취소하면 화면 색만 저장된 값으로 되돌림
function openColorPicker(parent, title, start, onPick) {
  var hsv = hexToHsv(start), hex = start;
  var pop = document.createElement('div');
  pop.className = 'char-detail-overlay cp-overlay';
  pop.innerHTML = [
    '<div class="char-detail-panel cp" role="dialog" aria-label="' + escAttr(title) + '">',
    '  <div class="detail-header"><div class="detail-header-name">' + escAttr(title) + '</div></div>',
    '  <div class="cp-body">',
    '    <div class="cp-area" tabindex="0" aria-label="채도와 밝기 (방향키로 조절)"><span class="cp-dot"></span></div>',
    '    <input type="range" class="cp-hue" min="0" max="359" aria-label="색상">',
    '    <div class="cp-row"><span class="cp-now"></span><label class="cp-field">HEX<input type="text" class="cp-in cp-hex" maxlength="7" spellcheck="false" autocomplete="off" placeholder="#ff5c39"></label></div>',
    '    <div class="cp-row">' + ['R', 'G', 'B'].map(function(n) { return '<label class="cp-field">' + n + '<input type="text" class="cp-in cp-rgb" inputmode="numeric" maxlength="3" autocomplete="off"></label>'; }).join('') + '</div>',
    '    <div class="cp-row"><button class="detail-btn-cancel">취소</button><button class="detail-btn-save">저장</button></div>',
    '  </div>',
    '</div>'
  ].join('');
  parent.appendChild(pop);
  var q = function(sel) { return pop.querySelector(sel); };
  var area = q('.cp-area'), hue = q('.cp-hue'), code = q('.cp-hex'), rgb = pop.querySelectorAll('.cp-rgb'), saveBtn = q('.detail-btn-save');
  function paint(typing) {   // typing: 지금 쓰고 있는 칸('hex' | 'rgb')은 안 건드림
    area.style.backgroundColor = hsvToHex(hsv[0], 1, 1);
    q('.cp-dot').style.left = hsv[1] * 100 + '%';
    q('.cp-dot').style.top = (1 - hsv[2]) * 100 + '%';
    hue.value = Math.round(hsv[0]);
    q('.cp-now').style.background = hex;
    if (typing !== 'hex') code.value = hex;
    if (typing !== 'rgb') rgb.forEach(function(el, i) { el.value = parseInt(hex.substr(1 + i * 2, 2), 16); });
    pop.querySelectorAll('.cp-in--bad').forEach(function(el) { el.classList.remove('cp-in--bad'); });
    saveBtn.disabled = false;
  }
  function moved() { hex = hsvToHex(hsv[0], hsv[1], hsv[2]); paint(); onPick(hex, false); }
  function clamp(n) { return Math.max(0, Math.min(1, n)); }
  function drag(e) {
    var r = area.getBoundingClientRect();
    hsv[1] = clamp((e.clientX - r.left) / r.width);
    hsv[2] = 1 - clamp((e.clientY - r.top) / r.height);
    moved();
  }
  function close() { pop.remove(); setThemeGame(_themeGame); }
  area.onpointerdown = function(e) { area.setPointerCapture(e.pointerId); area.onpointermove = drag; drag(e); };
  area.onpointerup = area.onpointercancel = function() { area.onpointermove = null; };
  area.onkeydown = function(e) {
    var d = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key];
    if (!d) return;
    e.preventDefault();
    hsv[1] = clamp(hsv[1] + d[0]); hsv[2] = clamp(hsv[2] + d[1]);
    moved();
  };
  hue.oninput = function() { hsv[0] = +hue.value; moved(); };
  function typed(h, which) { hex = h; hsv = hexToHsv(h); paint(which); onPick(hex, false); }
  function bad(el) { el.classList.add('cp-in--bad'); saveBtn.disabled = true; }   // 덜 쓰거나 잘못된 값으로는 저장 못 함
  code.oninput = function() {
    var h = parseHex(code.value);
    if (h) typed(h, 'hex'); else bad(code);
  };
  rgb.forEach(function(el) {
    el.oninput = function() {
      var wrong = Array.prototype.filter.call(rgb, function(x) { return !/^\d{1,3}$/.test(x.value.trim()) || +x.value > 255; });
      if (wrong.length) wrong.forEach(bad);
      else typed('#' + Array.prototype.map.call(rgb, function(x) { return ('0' + (+x.value).toString(16)).slice(-2); }).join(''), 'rgb');
    };
  });
  pop.querySelectorAll('.cp-in').forEach(function(el) {
    el.onkeydown = function(e) { if (e.key === 'Enter' && !saveBtn.disabled) saveBtn.click(); };
  });
  pop.onkeydown = function(e) { if (e.key === 'Escape') close(); };
  // 창 밖을 눌러 닫기 — 팔레트를 끌다가 밖에서 손을 뗀 경우는 닫지 않음
  var downOutside = false;
  pop.onpointerdown = function(e) { downOutside = e.target === pop; };
  pop.onclick = function(e) { if (e.target === pop && downOutside) close(); };
  q('.detail-btn-cancel').onclick = close;
  saveBtn.onclick = function() { onPick(hex, true); close(); };
  paint();
  if (window.matchMedia('(pointer: fine)').matches) { code.focus({ preventScroll: true }); code.select(); }   // 폰은 키보드가 팔레트를 가리지 않게
}

function openGameConfigModal() {
  var modal = document.getElementById('gameConfigModal');

  function buildModal() {
    var config = getGameConfig();
    var builtinIds = Object.keys(CURRENCY_CONFIG);

    var iconBox = function(gid, dim, opacity) {
      var meta = GAME_META[gid] || { iconText: gid.slice(0, 2).toUpperCase(), iconBg: '#1a1a2e', iconColor: 'var(--muted)' };
      var d = dim || 32;
      var op = opacity ? 'opacity:' + opacity + ';' : '';
      return '<span style="width:' + d + 'px;height:' + d + 'px;border-radius:6px;background:' + meta.iconBg + ';color:' + meta.iconColor + ';font-size: var(--fs-2xs);font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;' + op + '">' + meta.iconText + '</span>';
    };

    var colorHtml = function(gid) {   // 색 줄: [색] [그라데이션 색]✕ ↺ — 누르면 팔레트 창(openColorPicker)
      var c = gameColors(gid);
      var pick = function(slot, title) { return '<button class="gcm-color" data-slot="' + slot + '" style="background:' + c[slot] + '" title="' + title + '" aria-label="' + title + ' ' + c[slot] + '"></button>'; };
      return pick(0, '게임 색')
        + (c[1] ? pick(1, '그라데이션 색') + '<button class="detail-btn-cancel gcm-color-single" title="그라데이션 빼기" aria-label="그라데이션 빼기">✕</button>'
                : '<button class="gcm-color-add" data-slot="1">+ 그라데이션</button>')
        + '<button class="detail-btn-cancel gcm-color-reset" title="기본색으로" aria-label="기본색으로">↺</button>';
    };

    var registeredHtml = Object.keys(config).map(function(gid) {
      var game  = config[gid];
      var gacha = getGachaConfig(gid);
      return [
        '<div class="gcm-row">',
        iconBox(gid),
        '  <div class="gcm-row-text">',
        '    <div style="font-size: var(--fs-base);">' + escAttr(game.name) + '</div>',
        '    <div style="font-size: var(--fs-2xs);color:var(--muted);margin-top:2px;">ID: ' + gid + ' &nbsp;·&nbsp; 캐릭터 천장 ' + gacha.charPity + ' / 무기 천장 ' + gacha.weaponPity + '</div>',
        '  </div>',
        '  <button class="detail-btn-cancel gcm-gacha"  data-game="' + gid + '" style="font-size: var(--fs-xs);padding:3px 9px;" title="천장 설정">⚙</button>',
        '  <button class="detail-btn-cancel gcm-rename" data-game="' + gid + '" style="font-size: var(--fs-xs);padding:3px 9px;">이름</button>',
        '  <button class="detail-btn-cancel gcm-remove" data-game="' + gid + '" style="font-size: var(--fs-xs);padding:3px 9px;color:var(--must);border-color:var(--must);">제거</button>',
        '  <div class="gcm-colors" role="group" aria-label="' + escAttr(game.name) + ' 색" data-game="' + gid + '">' + colorHtml(gid) + '</div>',
        '</div>'
      ].join('');
    }).join('') || '<p style="font-size: var(--fs-base);color:var(--muted);padding:8px 0;">등록된 게임이 없습니다.</p>';

    var removedBuiltin = builtinIds.filter(function(gid) { return !config[gid]; });
    var restoreHtml = removedBuiltin.length ? [
      '<div style="padding:12px 0 6px;font-size: var(--fs-xs);color:var(--muted);text-transform:uppercase;letter-spacing:.08em;margin-top:4px;">제거된 기본 게임</div>',
      removedBuiltin.map(function(gid) {
        var name = (CURRENCY_CONFIG[gid] && CURRENCY_CONFIG[gid].name) || gid;
        return [
          '<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);">',
          iconBox(gid, 32, '0.45'),
          '  <span style="flex:1;font-size: var(--fs-base);color:var(--muted);">' + name + '</span>',
          '  <button class="detail-btn-save gcm-restore" data-game="' + gid + '" style="font-size: var(--fs-xs);padding:3px 9px;">복원</button>',
          '</div>'
        ].join('');
      }).join('')
    ].join('') : '';

    modal.innerHTML = [
      '<div class="char-detail-overlay" id="gcmOverlay">',
      '  <div class="char-detail-panel" style="width:480px;">',
      '    <div class="detail-header">',
      '      <div class="detail-header-info"><div class="detail-header-name">게임 관리</div></div>',
      '      <button class="detail-close-btn" id="gcmClose">✕</button>',
      '    </div>',
      '    <div style="padding:0 20px 4px;max-height:65vh;overflow-y:auto;">',
      '      <div style="padding:12px 0 6px;font-size: var(--fs-xs);color:var(--muted);text-transform:uppercase;letter-spacing:.08em;">등록된 게임</div>',
      '      <div>' + registeredHtml + '</div>',
      restoreHtml,
      '      <div style="padding:14px 0 12px;margin-top:6px;border-top:1px solid var(--border);">',
      '        <div style="font-size: var(--fs-xs);color:var(--muted);text-transform:uppercase;letter-spacing:.08em;margin-bottom:10px;">새 게임 추가</div>',
      '        <div style="display:flex;gap:8px;margin-bottom:6px;">',
      '          <input class="edit-input" id="gcmNewName" type="text" placeholder="게임 이름" style="flex:1;" />',
      '        </div>',
      '        <div style="display:flex;gap:8px;align-items:center;">',
      '          <input class="edit-input" id="gcmNewId" type="text" placeholder="게임 ID (영문/숫자/_)  예: nte" style="flex:1;" />',
      '          <button class="detail-btn-save" id="gcmAddNew" style="white-space:nowrap;flex-shrink:0;">추가</button>',
      '        </div>',
      '        <div style="font-size: var(--fs-2xs);color:var(--muted);margin-top:6px;">ID 미입력 시 자동 생성 &nbsp;·&nbsp; 아이콘: assets/icons/{ID}/icon.png</div>',
      '      </div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    var close = function() { modal.style.display = 'none'; };
    document.getElementById('gcmClose').onclick = close;
    document.getElementById('gcmOverlay').onclick = function(e) { if (e.target === this) close(); };

    modal.querySelectorAll('.gcm-colors').forEach(function(box) {
      var gid = box.dataset.game;
      box.onclick = function(e) {
        var btn = e.target.closest('button');
        if (!btn) return;
        var c = gameColors(gid), slot = btn.dataset.slot;
        var apply = function(c0, c1) { saveGameColor(gid, c0, c1); setThemeGame(_themeGame); box.innerHTML = colorHtml(gid); };
        if (slot) openColorPicker(modal, (getGameConfig()[gid] || {}).name + (slot === '1' ? ' 그라데이션 색' : ' 색'), c[slot] || c[0], function(hex, done) {
          c[slot] = hex;
          if (done) apply(c[0], c[1]);
          else if (gid === _themeGame) paintAccent(c[0], c[1]);   // 고르는 동안 미리 보기
        });
        else if (btn.classList.contains('gcm-color-single')) apply(c[0]);
        else apply(null);
      };
    });

    modal.querySelectorAll('.gcm-gacha').forEach(function(btn) {
      btn.onclick = function() {
        openGachaConfigModal(this.dataset.game);
      };
    });

    modal.querySelectorAll('.gcm-rename').forEach(function(btn) {
      btn.onclick = function() {
        var gid = this.dataset.game;
        var cur = getGameConfig()[gid];
        var newName = prompt('새 이름:', cur ? cur.name : '');
        if (!newName || !newName.trim()) return;
        editGameName(gid, newName.trim());
        renderGameSelect();
        renderCurrencyPage();
        buildModal();
      };
    });

    modal.querySelectorAll('.gcm-remove').forEach(function(btn) {
      btn.onclick = function() {
        var gid = this.dataset.game;
        var cfg = getGameConfig();
        if (!confirm((cfg[gid] ? cfg[gid].name : gid) + '을(를) 제거하시겠습니까?')) return;
        deleteGame(gid);
        if (_currencyTab === gid) _currencyTab = null;
        renderGameSelect();
        renderCurrencyPage();
        buildModal();
      };
    });

    modal.querySelectorAll('.gcm-restore').forEach(function(btn) {
      btn.onclick = function() {
        var gid = this.dataset.game;
        var defaultData = CURRENCY_CONFIG[gid];
        if (!defaultData) return;
        var cfg = getGameConfig();
        cfg[gid] = JSON.parse(JSON.stringify(defaultData));
        saveGameConfig(cfg);
        renderGameSelect();
        renderCurrencyPage();
        buildModal();
      };
    });

    document.getElementById('gcmAddNew').onclick = function() {
      var name = document.getElementById('gcmNewName').value.trim();
      if (!name) { alert('게임 이름을 입력하세요.'); return; }
      var rawId = document.getElementById('gcmNewId').value.trim();
      var id = rawId ? rawId.replace(/[^a-z0-9_]/gi, '').toLowerCase() : 'custom_' + Date.now();
      if (!id) { alert('유효한 게임 ID를 입력하세요 (영문/숫자/언더스코어).'); return; }
      var cfg = getGameConfig();
      if (cfg[id]) { alert('이미 사용 중인 ID입니다: ' + id); return; }
      addGame(name, id);
      renderGameSelect();
      renderCurrencyPage();
      buildModal();
    };
  }

  modal.style.display = 'block';
  buildModal();
}

function openCurrencyConfigModal(gameId, curId) {
  var isEdit = !!curId;
  var config = getGameConfig();
  var game = config[gameId];
  if (!game) return;
  var cur = null;
  if (isEdit) {
    for (var i = 0; i < game.currencies.length; i++) {
      if (game.currencies[i].id === curId) { cur = game.currencies[i]; break; }
    }
  }
  var iconFile = '';
  if (cur && cur.icon) {
    var _parts = cur.icon.split('/');
    iconFile = _parts[_parts.length - 1].replace(/\.[^.]+$/, '');
  }
  var modal = document.getElementById('currencyConfigModal');

  modal.innerHTML = [
    '<div class="char-detail-overlay" id="ccOverlay">',
    '  <div class="char-detail-panel" style="width:420px;">',
    '    <div class="detail-header">',
    '      <div class="detail-header-info">',
    '        <div class="detail-header-name">' + (isEdit ? '재화 편집' : '재화 추가') + '</div>',
    '      </div>',
    '      <button class="detail-close-btn" id="ccCloseBtn">✕</button>',
    '    </div>',
    '    <div class="detail-body" style="gap:12px;">',
    '      <div class="edit-row">',
    '        <label class="edit-label">재화 이름</label>',
    '        <input class="edit-input" id="ccName" type="text" placeholder="재화 이름" value="' + (cur ? escAttr(cur.name) : '') + '" />',
    '      </div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">아이콘 파일명</label>',
    '        <input class="edit-input" id="ccIconName" type="text" placeholder="예: polychrome  또는  icon.webp" value="' + escAttr(iconFile) + '" />',
    '      </div>',
    '      <div style="font-size: var(--fs-2xs);color:var(--muted);padding:0 0 2px 0;">→ assets/icons/' + gameId + '/{파일명}  &nbsp;(.png / .webp 모두 지원, 확장자 미입력 시 .png)</div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">환산 비율</label>',
    '        <input class="edit-input" id="ccRate" type="number" min="1" step="1" placeholder="예: 160" value="' + (cur ? cur.rate : '') + '" style="max-width:90px;" />',
    '        <span style="font-size: var(--fs-base);color:var(--muted);">개 = 1뽑</span>',
    '      </div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">메모 (선택)</label>',
    '        <input class="edit-input" id="ccNote" type="text" placeholder="예: *상점 교환 기준" value="' + (cur && cur.note ? escAttr(cur.note) : '') + '" />',
    '      </div>',
    '    </div>',
    '    <div class="detail-footer">',
    (isEdit ? '<button class="detail-btn-cancel" id="ccDeleteBtn" style="margin-right:auto;color:var(--must);border-color:var(--must);">삭제</button>' : ''),
    '      <button class="detail-btn-cancel" id="ccCancelBtn">취소</button>',
    '      <button class="detail-btn-save" id="ccSaveBtn">' + (isEdit ? '저장' : '추가') + '</button>',
    '    </div>',
    '  </div>',
    '</div>'
  ].join('');
  modal.style.display = 'block';

  var close = function() { modal.style.display = 'none'; };
  document.getElementById('ccCloseBtn').onclick = close;
  document.getElementById('ccCancelBtn').onclick = close;
  document.getElementById('ccOverlay').onclick = function(e) { if (e.target === this) close(); };

  if (isEdit) {
    document.getElementById('ccDeleteBtn').onclick = function() {
      if (!confirm('이 재화를 삭제하시겠습니까?')) return;
      deleteCurrency(gameId, curId);
      close();
      renderCurrencyPage();
    };
  }

  document.getElementById('ccSaveBtn').onclick = function() {
    var name = document.getElementById('ccName').value.trim();
    var rate = parseInt(document.getElementById('ccRate').value) || 1;
    var note = document.getElementById('ccNote').value.trim() || null;
    if (!name) { alert('재화 이름을 입력하세요.'); return; }
    var rawIcon = document.getElementById('ccIconName').value.trim().replace(/[^a-z0-9_\-\.]/gi, '').toLowerCase();
    var icon = rawIcon
      ? 'assets/icons/' + gameId + '/' + (rawIcon.indexOf('.') !== -1 ? rawIcon : rawIcon + '.png')
      : (cur ? cur.icon || '' : '');
    var desc = rate === 1 ? '1개 = 1뽑' : rate + '개 = 1뽑';
    if (isEdit) {
      editCurrency(gameId, curId, { name: name, icon: icon, rate: rate, desc: desc, note: note });
    } else {
      var newId = 'cur_' + Date.now();
      addCurrency(gameId, { id: newId, name: name, icon: icon, rate: rate, desc: desc, note: note });
    }
    close();
    renderCurrencyPage();
  };
}

function openGachaConfigModal(gameId) {
  var gacha    = getGachaConfig(gameId);
  var config   = getGameConfig();
  var gameName = config[gameId] ? config[gameId].name : gameId;
  var modal    = document.getElementById('currencyConfigModal');

  modal.innerHTML = [
    '<div class="char-detail-overlay" id="gcaOverlay">',
    '  <div class="char-detail-panel" style="width:340px;">',
    '    <div class="detail-header">',
    '      <div class="detail-header-info"><div class="detail-header-name">' + escAttr(gameName) + ' · 천장 설정</div></div>',
    '      <button class="detail-close-btn" id="gcaClose">✕</button>',
    '    </div>',
    '    <div class="detail-body" style="gap:12px;">',
    '      <div style="font-size: var(--fs-2xs);color:var(--muted);text-transform:uppercase;letter-spacing:.06em;margin-bottom:2px;">천장</div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">캐릭터 천장</label>',
    '        <input class="edit-input" id="gcaCharPity" type="number" min="1" step="1" value="' + gacha.charPity + '" style="max-width:80px;" />',
    '        <span style="font-size: var(--fs-base);color:var(--muted);">뽑</span>',
    '      </div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">무기 천장</label>',
    '        <input class="edit-input" id="gcaWeaponPity" type="number" min="1" step="1" value="' + gacha.weaponPity + '" style="max-width:80px;" />',
    '        <span style="font-size: var(--fs-base);color:var(--muted);">뽑</span>',
    '      </div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">1뽑 재화 비용</label>',
    '        <input class="edit-input" id="gcaPullCost" type="number" min="1" step="1" value="' + gacha.pullCost + '" style="max-width:80px;" />',
    '        <span style="font-size: var(--fs-base);color:var(--muted);">개</span>',
    '      </div>',
    '      <div style="font-size: var(--fs-2xs);color:var(--muted);text-transform:uppercase;letter-spacing:.06em;margin-top:8px;margin-bottom:2px;">과금 계산</div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">1트럭 가격</label>',
    '        <input class="edit-input" id="gcaPkgPrice" type="number" min="0" step="1000" value="' + (gacha.packagePrice || '') + '" placeholder="예: 119000" style="max-width:110px;" />',
    '        <span style="font-size: var(--fs-base);color:var(--muted);">원</span>',
    '      </div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">1트럭 뽑기</label>',
    '        <input class="edit-input" id="gcaPkgPulls" type="number" min="1" step="1" value="' + (gacha.packagePulls || '') + '" placeholder="예: 50" style="max-width:110px;" />',
    '        <span style="font-size: var(--fs-base);color:var(--muted);">회</span>',
    '      </div>',
    '      <div style="font-size: var(--fs-2xs);color:var(--muted);text-transform:uppercase;letter-spacing:.06em;margin-top:8px;margin-bottom:2px;">수급 재화</div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">버전별 배포 재화</label>',
    '        <input class="edit-input" id="gcaSupply" type="number" min="0" step="1" value="' + (gacha.supplyPulls || '') + '" placeholder="예: 95" style="max-width:110px;" />',
    '        <span style="font-size: var(--fs-base);color:var(--muted);">뽑</span>',
    '      </div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">월정액 (버전당)</label>',
    '        <input class="edit-input" id="gcaMonthly" type="number" min="0" step="1" value="' + (gacha.monthlyPulls || '') + '" placeholder="예: 24" style="max-width:110px;" />',
    '        <span style="font-size: var(--fs-base);color:var(--muted);">뽑</span>',
    '      </div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">패스 (버전당)</label>',
    '        <input class="edit-input" id="gcaPass" type="number" min="0" step="1" value="' + (gacha.passPulls || '') + '" placeholder="예: 9" style="max-width:110px;" />',
    '        <span style="font-size: var(--fs-base);color:var(--muted);">뽑 (목표 달성 수급 토글에만 표시)</span>',
    '      </div>',
    '    </div>',
    '    <div class="detail-footer">',
    '      <button class="detail-btn-cancel" id="gcaCancelBtn">취소</button>',
    '      <button class="detail-btn-save" id="gcaSaveBtn">저장</button>',
    '    </div>',
    '  </div>',
    '</div>'
  ].join('');
  modal.style.display = 'block';

  var close = function() { modal.style.display = 'none'; };
  document.getElementById('gcaClose').onclick = close;
  document.getElementById('gcaCancelBtn').onclick = close;
  document.getElementById('gcaOverlay').onclick = function(e) { if (e.target === this) close(); };

  document.getElementById('gcaSaveBtn').onclick = function() {
    var charPity     = Math.max(1, parseInt(document.getElementById('gcaCharPity').value)   || 90);
    var weaponPity   = Math.max(1, parseInt(document.getElementById('gcaWeaponPity').value) || 80);
    var pullCost     = Math.max(1, parseInt(document.getElementById('gcaPullCost').value)   || 160);
    var packagePrice = Math.max(0, parseInt(document.getElementById('gcaPkgPrice').value)   || 0);
    var packagePulls = Math.max(0, parseInt(document.getElementById('gcaPkgPulls').value)   || 0);
    var supplyPulls  = Math.max(0, parseInt(document.getElementById('gcaSupply').value)     || 0);
    var monthlyPulls = Math.max(0, parseInt(document.getElementById('gcaMonthly').value)    || 0);
    var passPulls    = Math.max(0, parseInt(document.getElementById('gcaPass').value)       || 0);
    saveGachaConfig(gameId, charPity, weaponPity, pullCost, packagePrice, packagePulls, supplyPulls, monthlyPulls, passPulls);
    close();
    renderCurrencyPage();
  };
}

function openPlannerConfigModal(gameId) {
  var pd    = loadPlannerData(gameId);
  var modal = document.getElementById('currencyConfigModal');

  var startDate = pd.startDate || '';
  var endDate   = pd.endDate   || '';
  // 다음 버전 시작일 = 현재 버전 종료일(같은 날)
  var nextStart = endDate || '';

  function calcHints(sVal, eVal) {
    var autoEndHint  = (sVal && !eVal) ? '자동 종료일: ' + plannerAutoEndDate(sVal) : '';
    var nextStartHint = eVal ? '다음 버전 시작일: ' + eVal : '';
    return { autoEndHint: autoEndHint, nextStartHint: nextStartHint };
  }

  var initialHints = calcHints(startDate, endDate);

  modal.innerHTML = [
    '<div class="char-detail-overlay" id="pcfOverlay">',
    '  <div class="char-detail-panel" style="width:360px;">',
    '    <div class="detail-header">',
    '      <div class="detail-header-info"><div class="detail-header-name">버전 정보 설정</div></div>',
    '      <button class="detail-close-btn" id="pcfClose">✕</button>',
    '    </div>',
    '    <div class="detail-body" style="gap:12px;">',
    '      <div class="edit-row">',
    '        <label class="edit-label">현재 버전</label>',
    '        <input class="edit-input" id="pcfVersion" type="text" placeholder="예: 3.0" value="' + escAttr(pd.version || '') + '" style="max-width:100px;" />',
    '      </div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">시작일</label>',
    '        <input class="edit-input" id="pcfStartDate" type="date" value="' + escAttr(startDate) + '" />',
    '      </div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">종료일</label>',
    '        <input class="edit-input" id="pcfEndDate" type="date" value="' + escAttr(endDate) + '" />',
    '      </div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">전반 기간(일)</label>',
    '        <input class="edit-input" id="pcfFirstHalf" type="number" min="1" step="1" value="' + (parseInt(pd.firstHalfDays) || 21) + '" style="max-width:100px;" />',
    '      </div>',
    '      <p id="pcfHalfHint"    style="font-size: var(--fs-xs);color:var(--muted);margin:0;">후반 = 버전 종료일까지 나머지 (기본 전반 21일 = 3주)</p>',
    '      <p id="pcfAutoHint"    style="font-size: var(--fs-xs);color:var(--muted);margin:0;">' + initialHints.autoEndHint + '</p>',
    '      <p id="pcfNextHint"    style="font-size: var(--fs-xs);color:var(--accent);margin:0;">' + initialHints.nextStartHint + '</p>',
    '      <div style="border-top:1px solid var(--border);margin-top:4px;padding-top:10px;font-size: var(--fs-xs);color:var(--muted);">다음 버전 (시작일 = 현재 버전 종료일)</div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">다음 버전</label>',
    '        <input class="edit-input" id="pcfNextVersion" type="text" placeholder="예: 3.8" value="' + escAttr(pd.nextVersion || plannerNextVersion(pd.version) || '') + '" style="max-width:100px;" />',
    '      </div>',
    '      <div class="edit-row">',
    '        <label class="edit-label">다음 종료일</label>',
    '        <input class="edit-input" id="pcfNextEndDate" type="date" value="' + escAttr(pd.nextEndDate || '') + '" />',
    '      </div>',
    '      <p style="font-size: var(--fs-xs);color:var(--muted);margin:0;">비우면 다음 버전 시작일 + 42일(6주)</p>',
    '    </div>',
    '    <div class="detail-footer">',
    '      <button class="detail-btn-cancel" id="pcfCancelBtn">취소</button>',
    '      <button class="detail-btn-save" id="pcfSaveBtn">저장</button>',
    '    </div>',
    '  </div>',
    '</div>'
  ].join('');
  modal.style.display = 'block';

  var close = function() { modal.style.display = 'none'; };
  document.getElementById('pcfClose').onclick = close;
  document.getElementById('pcfCancelBtn').onclick = close;
  document.getElementById('pcfOverlay').onclick = function(e) { if (e.target === this) close(); };

  function refreshHints() {
    var s = document.getElementById('pcfStartDate').value;
    var e = document.getElementById('pcfEndDate').value;
    var h = calcHints(s, e);
    document.getElementById('pcfAutoHint').textContent  = h.autoEndHint;
    document.getElementById('pcfNextHint').textContent  = h.nextStartHint;
  }
  document.getElementById('pcfStartDate').addEventListener('input', refreshHints);
  document.getElementById('pcfEndDate').addEventListener('input', refreshHints);

  document.getElementById('pcfSaveBtn').onclick = function() {
    var version  = document.getElementById('pcfVersion').value.trim();
    var sDate    = document.getElementById('pcfStartDate').value;
    var eDate    = document.getElementById('pcfEndDate').value;
    if (!eDate && sDate) eDate = plannerAutoEndDate(sDate);
    // 시작일이 비어 있으면 이전 버전 종료일(같은 날)로 보정
    if (!sDate && eDate && pd.endDate) sDate = pd.endDate;
    // 버전/기간은 공유 설정(어드민만) — Supabase에 저장돼 전 유저에 반영. 목표는 개인 유지.
    var nVer = document.getElementById('pcfNextVersion').value.trim();
    var nEnd = document.getElementById('pcfNextEndDate').value;
    if (nEnd && eDate && nEnd <= eDate) { alert('다음 버전 종료일은 현재 버전 종료일(' + eDate + ')보다 뒤여야 합니다.'); return; }
    if (window.saveSharedPlanner) {
      window.saveSharedPlanner(gameId, version, sDate, eDate);
      // 다음 버전은 '<게임>:next' 행 — 시작일은 규칙대로 현재 종료일
      if (nVer) window.saveSharedPlanner(gameId + ':next', nVer, eDate, nEnd);
    }
    // 전반 기간은 개인 플래너 blob에 저장(pickup_manager_ 접두사라 계정 동기화). 기본 21일.
    var fhd = parseInt(document.getElementById('pcfFirstHalf').value) || 21;
    if (fhd < 1) fhd = 21;
    var pdNow = loadPlannerData(gameId);
    pdNow.firstHalfDays = fhd;
    savePlannerData(gameId, pdNow);
    close();
    renderCurrencyPage();
  };
}

function escAttr(s) {
  return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── INTERNAL ──────────────────────────────────────────────────────────────────
// Section 8: Init

function init() {
  loadConfig()
    .then(function(config) {
      appState.config = config;
      renderGameSelect();
      renderPlaceholder("게임을 선택해주세요.");

      // 상단 메뉴(⋯): 바깥을 누르거나 항목을 고르면 닫힘
      var topMenu = document.getElementById('topMenu');
      document.addEventListener('click', function(e) {
        if (topMenu.open && (!topMenu.contains(e.target) || e.target.closest('.sidebar-footer-btn'))) topMenu.open = false;
      });

      document.getElementById("addGameBtn").addEventListener("click", function() { openGameConfigModal(null); });

      var gameListEl = document.getElementById("gameList");
      gameListEl.addEventListener("click", function(e) {
        if (_gameDragging) return;
        var card = e.target.closest(".game-card");
        if (!card) return;
        var gameId = card.dataset.game;
        document.querySelectorAll(".game-card").forEach(function(c) { c.classList.remove("active"); });
        card.classList.add("active");

        var activeNavTab = document.querySelector(".nav-tab.active");
        var currentTab = activeNavTab ? activeNavTab.dataset.tab : "analysis";

        if (currentTab === "currency") {
          _currencyTab = gameId;
          appState.currentGame = gameId;  // 다른 탭과 게임 동기화(탭 전환 시 옛 게임으로 덮이는 것 방지)
          renderCurrencyPage();
        } else if (currentTab === "ledger") {
          // 캘린더: 게임 줄 = 게임 필터 (선택된 게임을 다시 누르면 전체)
          _schedFilter = (_schedFilter === gameId) ? 'all' : gameId;
          _currencyTab = gameId;
          appState.currentGame = gameId;
          schedSyncGameBar();
          renderCalendarTab();
        } else {
          onGameChange(gameId);
        }
      });

      // 게임 목록 드래그앤드롭 순서 변경 (가로 게임 줄 — 중점 기준 왼쪽/오른쪽 삽입). PC=마우스 드래그, 폰=길게 눌러 잡고 끌기(아래 touch)
      var gameDragSrc = null;
      function gameMoveNear(src, card, clientX) {
        var rect = card.getBoundingClientRect();
        gameListEl.insertBefore(src, clientX > rect.left + rect.width / 2 ? card.nextSibling : card);
      }
      function gameSaveOrder() {
        reorderGames(Array.prototype.slice.call(gameListEl.querySelectorAll(".game-card")).map(function(c) { return c.dataset.game; }));
        renderGameSelect();
      }
      gameListEl.addEventListener("dragstart", function(e) {
        var card = e.target.closest(".game-card");
        if (!card) return;
        gameDragSrc = card;
        _gameDragging = true;
        e.dataTransfer.effectAllowed = "move";
        setTimeout(function() { card.classList.add("game-dragging"); }, 0);
      });
      gameListEl.addEventListener("dragover", function(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (!gameDragSrc) return;
        var card = e.target.closest(".game-card");
        if (!card || card === gameDragSrc) return;
        gameMoveNear(gameDragSrc, card, e.clientX);
      });
      gameListEl.addEventListener("drop", function(e) {
        e.preventDefault();
        if (!gameDragSrc) return;
        gameDragSrc.classList.remove("game-dragging");
        gameDragSrc = null;
        setTimeout(function() { _gameDragging = false; }, 0);
        gameSaveOrder();
      });
      gameListEl.addEventListener("dragend", function() {
        if (gameDragSrc) gameDragSrc.classList.remove("game-dragging");
        gameDragSrc = null;
        setTimeout(function() { _gameDragging = false; }, 0);
      });

      // 폰(터치): 브라우저 기본 드래그가 터치에선 안 됨 → 0.35초 길게 눌러 잡은 뒤 끌기. 잡기 전에 움직이면 기존처럼 가로 스크롤
      var touchSrc = null, touchTimer = null, touchX0 = 0, touchY0 = 0;
      function gameTouchReset() {
        clearTimeout(touchTimer); touchTimer = null;
        if (touchSrc) touchSrc.classList.remove("game-dragging");
        touchSrc = null;
        setTimeout(function() { _gameDragging = false; }, 400);   // 손 뗀 뒤 따라오는 click이 게임 전환으로 처리되지 않게
      }
      gameListEl.addEventListener("touchstart", function(e) {
        var card = e.target.closest(".game-card");
        if (!card || e.touches.length > 1) return;
        touchX0 = e.touches[0].clientX; touchY0 = e.touches[0].clientY;
        clearTimeout(touchTimer);
        touchTimer = setTimeout(function() {
          touchSrc = card; _gameDragging = true;
          card.classList.add("game-dragging");
          if (navigator.vibrate) navigator.vibrate(15);
        }, 350);
      }, { passive: true });
      gameListEl.addEventListener("touchmove", function(e) {
        var t = e.touches[0];
        if (!touchSrc) {
          if (touchTimer && (Math.abs(t.clientX - touchX0) > 8 || Math.abs(t.clientY - touchY0) > 8)) { clearTimeout(touchTimer); touchTimer = null; }
          return;
        }
        e.preventDefault();   // 잡은 뒤엔 스크롤 대신 이동
        var el = document.elementFromPoint(t.clientX, t.clientY);
        var card = el && el.closest(".game-card");
        if (card && card !== touchSrc && card.parentNode === gameListEl) gameMoveNear(touchSrc, card, t.clientX);
      }, { passive: false });
      gameListEl.addEventListener("touchend", function() { if (touchSrc) gameSaveOrder(); gameTouchReset(); });
      gameListEl.addEventListener("touchcancel", gameTouchReset);
      gameListEl.addEventListener("contextmenu", function(e) { if (touchTimer || touchSrc) e.preventDefault(); });   // 길게 누르기 메뉴(이미지 저장 등) 막기

      document.querySelector(".sidebar-nav").addEventListener("click", function(e) {
        var btn = e.target.closest(".nav-tab");
        if (!btn) return;
        var tab = btn.dataset.tab;
        document.querySelectorAll(".nav-tab").forEach(function(b) { b.classList.remove("active"); });
        btn.classList.add("active");
        document.getElementById("tabAnalysis").style.display  = tab === "analysis"  ? "" : "none";
        document.getElementById("tabCurrency").style.display  = tab === "currency"  ? "" : "none";
        document.getElementById("tabLedger").style.display    = tab === "ledger"    ? "" : "none";
        renderSidebarSpend();

        if (tab === "currency") {
          // 가챠 분석에서 보고 있던 게임을 재화 탭에도 반영
          if (appState.currentGame) _currencyTab = appState.currentGame;
          document.querySelectorAll(".game-card").forEach(function(c) { c.classList.toggle("active", c.dataset.game === _currencyTab); });
          renderCurrencyPage();
        } else if (tab === "ledger") {
          if (appState.currentGame) _currencyTab = appState.currentGame;
          _ledgerMonth = null; _ledgerDay = null;   // 캘린더 열 때마다 오늘이 속한 달로
          _schedMonth = null; _schedSel = null; _schedOpenWeeks = null;
          schedSyncGameBar();
          renderCalendarTab();
        } else if (tab === "analysis") {
          // 재화 탭에서 보고 있던 게임을 가챠 분석에도 반영
          var syncGame = _currencyTab || appState.currentGame;
          if (syncGame) {
            document.querySelectorAll(".game-card").forEach(function(c) {
              c.classList.toggle("active", c.dataset.game === syncGame);
            });
            onGameChange(syncGame);
          }
        }
      });

      renderSidebarSpend();
      return syncRosterFromFile().then(function() {
        // 브라우저 진입 시 게임 목록 최상단 게임을 기본 선택(보유 캐릭터 탭)
        var firstCard = document.querySelector("#gameList .game-card");
        if (firstCard) {
          document.querySelectorAll(".game-card").forEach(function(c) { c.classList.remove("active"); });
          firstCard.classList.add("active");
          onGameChange(firstCard.dataset.game);
        }
        var cur = document.querySelector('.nav-tab[data-tab="currency"]');   // 첫 화면 = 보유 재화
        if (cur) cur.click();
      });
    })
    .catch(function() {
      renderError("설정 파일을 불러오지 못했습니다. 페이지를 새로고침해주세요.");
    });
}

// ── Monte Carlo Simulation ─────────────────────────────────────────────────────

function _hashStr(s) {
  var h = 5381;
  for (var i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
  return h;
}

function _makePRNG(seed) {
  var s = seed >>> 0;
  return function() {
    s += 0x6D2B79F5;
    var t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function runMonteCarlo(params, charRule, weaponRule, N, rng) {
  if (!N) N = 100000;
  if (!rng) rng = Math.random.bind(Math);
  var totalCharGoal   = params.totalCharGoal   || 0;
  var totalWeaponGoal = params.totalWeaponGoal || 0;
  if (totalCharGoal === 0 && totalWeaponGoal === 0) return null;

  var success = 0, charSuccess = 0, weaponSuccess = 0;

  for (var i = 0; i < N; i++) {
    var commonRemain    = params.commonPulls     || 0;
    var charPool        = params.charOnlyPulls   || 0;
    var weaponPool      = params.weaponOnlyPulls || 0;

    // ── 캐릭터 배너
    var charAchieved   = 0;
    var charPity       = params.curCharPity       || 0;
    var charGuaranteed = params.curCharGuaranteed || false;

    if (totalCharGoal > 0 && charRule) {
      while (charAchieved < totalCharGoal) {
        if      (charPool    > 0) charPool--;
        else if (commonRemain > 0) commonRemain--;
        else break;

        charPity++;
        var rate = charRule.baseRate;
        if (charPity >= charRule.softPityStart) {
          rate = charRule.baseRate +
                 (charPity - charRule.softPityStart + 1) * charRule.softPityIncreasePerPull;
        }
        if (charPity >= charRule.hardPity) rate = 1.0;
        rate = Math.min(rate, 1.0);

        if (rng() < rate) {
          charPity = 0;
          var isFeatured = charGuaranteed || (rng() < charRule.featuredRate);
          if (charRule.guaranteeAfterLose) charGuaranteed = !isFeatured;
          if (isFeatured) charAchieved++;
        }
      }
    }

    // ── 무기 배너 (캐릭터 배너 이후 남은 공용 사용)
    var weaponAchieved   = 0;
    var weaponPity       = params.curWeaponPity       || 0;
    var weaponGuaranteed = params.curWeaponGuaranteed || false;
    var weaponCommon     = weaponPool + commonRemain;

    if (totalWeaponGoal > 0 && weaponRule) {
      while (weaponAchieved < totalWeaponGoal) {
        if (weaponCommon > 0) weaponCommon--;
        else break;

        weaponPity++;
        var wRate = weaponRule.baseRate;
        if (weaponPity >= weaponRule.softPityStart) {
          wRate = weaponRule.baseRate +
                  (weaponPity - weaponRule.softPityStart + 1) * weaponRule.softPityIncreasePerPull;
        }
        if (weaponPity >= weaponRule.hardPity) wRate = 1.0;
        wRate = Math.min(wRate, 1.0);

        if (rng() < wRate) {
          weaponPity = 0;
          var wFeatured = weaponGuaranteed || (rng() < weaponRule.featuredRate);
          if (weaponRule.guaranteeAfterLose) weaponGuaranteed = !wFeatured;
          if (wFeatured) weaponAchieved++;
        }
      }
    }

    var charOk   = charAchieved   >= totalCharGoal;
    var weaponOk = weaponAchieved >= totalWeaponGoal;
    if (charOk)   charSuccess++;
    if (weaponOk) weaponSuccess++;
    if (charOk && weaponOk) success++;
  }

  return {
    rate:    success / N, success: success, total: N,
    charRate:   totalCharGoal   > 0 ? charSuccess   / N : null,
    weaponRate: totalWeaponGoal > 0 ? weaponSuccess / N : null
  };
}

// ── Planner ↔ Monte Carlo bridge ──────────────────────────────────────────────

var _gachaRulesCache = {};
var _simCache = {}; // key: "gameId|charGoal|weaponGoal|common|charOnly|weaponOnly"

function getGachaRulesCached(gameId) {
  if (!_gachaRulesCache[gameId]) {
    _gachaRulesCache[gameId] = loadGachaRules(gameId).then(function(rules) {
      if (!rules) delete _gachaRulesCache[gameId]; // 실패 시 캐시하지 않음 — 다음 호출에서 재시도
      return rules;
    });
  }
  return _gachaRulesCache[gameId];
}

function computePlannerSim(phases, rules, gameId) {
  if (!rules) { console.error('[planner] 가챠 룰 로드 실패 — 달성 확률을 계산할 수 없습니다.'); return null; }
  if (rules.status !== 'filled') { console.warn('[planner] 가챠 룰 미완성(status=' + rules.status + ') — 달성 확률 계산을 건너뜁니다.'); return null; }
  if (!phases.hasAnyGoal) return null;

  var cacheKey = [
    gameId || '',
    phases.totalCharGoalCount   || 0,
    phases.totalWeaponGoalCount || 0,
    phases.commonPulls          || 0,
    phases.characterOnlyPulls   || 0,
    phases.weaponOnlyPulls      || 0
  ].join('|');
  if (_simCache[cacheKey]) return _simCache[cacheKey];

  var params = {
    commonPulls:         phases.commonPulls,
    charOnlyPulls:        phases.characterOnlyPulls,
    weaponOnlyPulls:      phases.weaponOnlyPulls,
    totalCharGoal:        phases.totalCharGoalCount   || 0,
    totalWeaponGoal:      phases.totalWeaponGoalCount || 0,
    curCharPity:          0,
    curWeaponPity:        0,
    curCharGuaranteed:    false,
    curWeaponGuaranteed:  false
  };
  var result = runMonteCarlo(params, rules.character || null, rules.weapon || null, 20000, _makePRNG(_hashStr(cacheKey)));
  if (result) _simCache[cacheKey] = result;
  return result;
}

function testMonteCarlo() {
  var charRule = {
    baseRate: 0.006, softPityStart: 74, softPityIncreasePerPull: 0.06,
    hardPity: 90, featuredRate: 0.5, guaranteeAfterLose: true
  };
  var weaponRule = {
    baseRate: 0.01, softPityStart: 65, softPityIncreasePerPull: 0.06,
    hardPity: 80, featuredRate: 0.75, guaranteeAfterLose: true
  };
  var base = { curCharPity: 0, curWeaponPity: 0, curCharGuaranteed: false, curWeaponGuaranteed: false };

  // TEST1: 캐릭터1목표, 공용180뽑 — 최악 90×2=180뽑이므로 이론상 100%
  var r1 = runMonteCarlo(
    Object.assign({}, base, { commonPulls: 180, charOnlyPulls: 0, weaponOnlyPulls: 0,
      totalCharGoal: 1, totalWeaponGoal: 0 }),
    charRule, null, 50000);
  console.log('[MC TEST1] 캐릭터1 공용180뽑 →', (r1.rate * 100).toFixed(1) + '% (기대: 100%)');

  // TEST2: 캐릭터1목표, 90뽑+확정 — 최악 1회 천장 이내 확정픽업, 100%
  var r2 = runMonteCarlo(
    Object.assign({}, base, { commonPulls: 90, charOnlyPulls: 0, weaponOnlyPulls: 0,
      totalCharGoal: 1, totalWeaponGoal: 0, curCharGuaranteed: true }),
    charRule, null, 50000);
  console.log('[MC TEST2] 캐릭터1 90뽑 확정 →', (r2.rate * 100).toFixed(1) + '% (기대: 100%)');

  // TEST3: 캐릭터2목표, 90뽑만 — 최악 360뽑 필요, 90뽑은 극히 부족
  var r3 = runMonteCarlo(
    Object.assign({}, base, { commonPulls: 90, charOnlyPulls: 0, weaponOnlyPulls: 0,
      totalCharGoal: 2, totalWeaponGoal: 0 }),
    charRule, null, 50000);
  console.log('[MC TEST3] 캐릭터2 90뽑만 →', (r3.rate * 100).toFixed(1) + '% (기대: 매우 낮음)');

  // TEST4: 캐릭터1+무기1, 공용270뽑 — 최악 340뽑(캐릭180+무기160), 확정 아님
  var r4 = runMonteCarlo(
    Object.assign({}, base, { commonPulls: 270, charOnlyPulls: 0, weaponOnlyPulls: 0,
      totalCharGoal: 1, totalWeaponGoal: 1 }),
    charRule, weaponRule, 50000);
  console.log('[MC TEST4] 캐릭터1+무기1 공용270뽑 →', (r4.rate * 100).toFixed(1) + '% (최악 340뽑, 비확정)');
}

window.appInit = init; // 로그인 성공 후 auth.js가 호출 (미로그인 시 앱 미초기화)
document.addEventListener("DOMContentLoaded", function() {
  testPlannerCalcInvariant(); testMonteCarlo();
});
