// 게임 버전 일정 — 자동 갱신 작업(tools/version-sync)이 공식 발표를 2곳 이상 교차확인해서 고친다. 확정 안 된 값은 넣지 않는다.
// 앱(loadPlannerData)은 관리자 입력(Supabase shared_planner)과 이 값 중 시작일이 늦은(최신) 쪽을 쓴다. 같은 날이면 관리자 값 우선.
//   version/startDate: 현재 버전 · endDate: 현재 버전 종료일 = 다음 버전 시작일 (미발표면 "")
//   next: 다음 버전 이름·종료일 (endDate가 있을 때만 쓰임, 미발표면 null) · checked: 마지막 확인일
window.VERSION_SCHEDULE = {
  "zzz":          { "version": "3.4", "startDate": "2026-12-02", "endDate": "2027-01-13", "next": { "version": "3.5", "endDate": "" }, "checked": "2026-12-11" },
  "wuwa":         { "version": "3.8", "startDate": "2026-11-12", "endDate": "2026-12-22", "next": { "version": "4.0", "endDate": "" }, "checked": "2026-12-06" },
  "endfield":     { "version": "1.7", "startDate": "2026-11-25", "endDate": "2027-01-07", "next": { "version": "2.0", "endDate": "" }, "checked": "2026-12-11" },
  "nte":          { "version": "1.5", "startDate": "2026-11-11", "endDate": "2026-12-23", "next": { "version": "1.6", "endDate": "2027-02-03" }, "checked": "2026-12-21" },
  "silverpalace": { "version": "1.0", "startDate": "2026-12-14", "endDate": "",           "next": null,                                "checked": "2026-12-11" }
};
