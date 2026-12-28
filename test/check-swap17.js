// 1교시 ↔ 7교시 맞바꿈(12/29 화: 7교시 담임 창체 → 1교시, 1교시 수업 → 7교시) 점검: 교사·학급 시간표가 함께 바뀌고 2~6교시·다른 날·다른 주는 그대로인지
// 실행: node test/check-swap17.js   (playwright 필요, 가짜 서버라 인터넷·클라우드 불필요)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
let fail = 0;
const ok = (name, cond, info) => { console.log(`${cond ? '✅' : '❌'} ${name}`, cond ? '' : JSON.stringify(info)); if (!cond) fail++; };
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', e => { console.log('❌ 페이지 오류', e.message); fail++; });
  await page.route('**/*', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : r.abort());
  await page.goto('http://fake.test/'); await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    localStorage.clear(); localStorage.setItem('tt_reset_2sem_20260818', '1'); effClearCache();
    const same = (a, b) => (a || {}).subject === (b || {}).subject && (a || {}).class === (b || {}).class;
    const out = { bad1: [], bad7: [], badMid: [], badOtherDay: [], badPrevWeek: [], badCw: [], n7: 0, nHR: 0 };
    for (const t of Object.keys(TIMETABLE)) {
      const a = effSchedule(t, '2026-12-29'), b = effSchedule(t, '2026-12-22'), T = TIMETABLE[t];
      const hr = T['화7'] && T['화7'].subject === 'HR' ? T['화7'] : null;
      // 1교시: 담임(화7 HR)만 그 학급 창체, 나머지 교사는 빈 칸
      if (hr) out.nHR++;
      if (hr ? !(a['화1'] && a['화1'].subject === '창체' && a['화1'].class === hr.class) : !!a['화1']) out.bad1.push(t);
      if (T['화1']) out.n7++;
      if (!same(a['화7'], T['화1'])) out.bad7.push(t);                                   // 7교시 = 원래 1교시 수업
      for (let p = 2; p <= 6; p++) if (!same(a['화' + p], T['화' + p])) out.badMid.push(t + '화' + p);   // 2~6교시는 그대로
      for (const d of ['월', '수']) for (let p = 1; p <= 7; p++) if (!same(a[d + p], T[d + p])) out.badOtherDay.push(t + d + p);
      for (let p = 1; p <= 7; p++) if (!same(b['화' + p], T['화' + p])) out.badPrevWeek.push(t + '화' + p);   // 전 주(12/22)는 그대로
    }
    // 학급 주간표: 전 주 화요일 1교시 과목·교사가 이번 주 7교시에, 1교시는 창체(담임)
    const classes = [...new Set(Object.values(TIMETABLE).flatMap(sc => Object.values(sc).map(s => s.class)))].filter(c => /^\d[전신]\d$/.test(c));
    out.nCls = classes.length;
    for (const c of classes) {
      const now = cwClassWeek(c, '2026-12-28'), prev = cwClassWeek(c, '2026-11-30');   // 12/1 주: 예외·시험 없는 기준 주(그 주 교체 기록은 localStorage 를 비워 없음)
      const x7 = now['화7'] || {}, y1 = prev['화1'] || {}, x1 = now['화1'] || {}, y7 = prev['화7'] || {};
      if (x7.subject !== y1.subject || x7.teacher !== y1.teacher) out.badCw.push(c + '화7');
      if (x1.subject !== '창체' || x1.teacher !== y7.teacher) out.badCw.push(c + '화1');
      for (let p = 2; p <= 6; p++) { const x = now['화' + p] || {}, y = prev['화' + p] || {}; if (x.subject !== y.subject || x.teacher !== y.teacher) out.badCw.push(c + '화' + p); }
    }
    out.hrca = isHRCAKey('화1', effectiveSlot('장승하', '화1', '2026-12-29'));   // 옮겨진 담임 창체도 부담임과 짝 교체 대상
    out.head = dayHeadHTML('화', '2026-12-29'); out.headPrev = dayHeadHTML('화', '2026-12-22');
    out.noteDay = mTT('t', '', { iso: '2026-12-29', kind: 'cls' }); out.noteWeek = mTT('t', '', { mon: '2026-12-28', kind: 'cls', who: '1전1' });
    out.noteOther = mTT('t', '', { iso: '2026-12-30', kind: 'cls' }) + mTT('t', '', { mon: '2026-12-21', kind: 'cls', who: '1전1' });
    // 데스크톱 학급 시간표(buildClassTT)는 계산 경로가 달라 따로 확인: 화요일 열의 과목을 화면 그대로 읽음
    const tue = (iso, c) => { document.getElementById('dateInput').value = iso; const t = document.createElement('template'); t.innerHTML = buildClassTT(c, null, {});
      return [...t.content.querySelectorAll('tr')].map(tr => [...tr.querySelectorAll('td.tc')]).filter(c => c.length === 5).map(c => (c[1].querySelector('.cs') || {}).textContent || ''); };
    out.tt = tue('2026-12-29', '2전1'); out.ttPrev = tue('2026-12-01', '2전1');
    return out;
  });
  ok(`12/29 1교시: 담임 ${r.nHR}명만 창체, 나머지 빈 칸`, r.nHR === 18 && r.bad1.length === 0, r.bad1);
  ok(`12/29 7교시 = 원래 1교시 수업 (${r.n7}칸)`, r.n7 === 18 && r.bad7.length === 0, r.bad7);
  ok('12/29 2~6교시: 그대로', r.badMid.length === 0, r.badMid);
  ok('12/28 주 월·수요일: 그대로', r.badOtherDay.length === 0, r.badOtherDay);
  ok('12/22(전 주 화요일): 영향 없음', r.badPrevWeek.length === 0, r.badPrevWeek);
  ok(`학급 주간표 ${r.nCls}개 반: 1교시 창체(담임), 7교시 = 원래 1교시, 2~6교시 그대로`, r.nCls === 18 && r.badCw.length === 0, r.badCw);
  ok('옮겨진 담임 창체도 HR↔CA 짝 교체 대상', r.hrca === true, r.hrca);
  ok("머리글: 12/29는 '교시 이동', 전 주는 꼬리표 없음", r.head.includes('교시 이동') && r.headPrev === '화', [r.head, r.headPrev]);
  ok('시간표 탭 안내 줄: 12/29 일별·그 주 주별에만', r.noteDay.includes('12/29 교시 이동') && r.noteWeek.includes('12/29 교시 이동') && !r.noteOther.includes('12/29'), [r.noteDay.slice(0, 200), r.noteOther.slice(0, 200)]);
  ok('데스크톱 학급 시간표 2전1: 1교시 창체, 7교시 = 평소 1교시, 2~6교시 그대로', r.tt.length === 7 && r.tt[0] === '창체' && r.tt[6] === r.ttPrev[0] && r.tt.slice(1, 6).join('|') === r.ttPrev.slice(1, 6).join('|'), [r.tt, r.ttPrev]);
  await browser.close();
  console.log(fail ? `\n❌ ${fail}건 실패` : '\n✅ 모두 통과');
  process.exit(fail ? 1 : 0);
})();
