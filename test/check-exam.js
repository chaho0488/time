// 2학기 2차 정기시험(12/14~12/17) 반영 점검 — '2026학년도 2학기 2차 정기시험 시간표' 기준
//  · 1교시: 전 학년 조례(수업 없음)   · 시험 교시(월 2~3, 화~목 2~4): 1·2학년 칸은 시험/자습, 3학년은 정상수업
//  · 오후(월 4~6, 화·수 5~7): 1·2학년 수업 없음, 3학년은 평소대로   · 목 5~7(12/17): 1·2학년도 정상수업   · 시험·자습·조례 칸은 교체·대강 불가
// 실행: node test/check-exam.js   (playwright 필요, 가짜 서버라 인터넷·클라우드 불필요)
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
    // 시험 시간표를 그대로 옮긴 기대값: 요일 → 교시 → [1학년, 2학년]
    const EXP = { 월: { 2: ['시험', '시험'], 3: ['시험', '시험'] },
                  화: { 2: ['자습', '시험'], 3: ['시험', '시험'], 4: ['시험', '시험'] },
                  수: { 2: ['시험', '자습'], 3: ['시험', '시험'], 4: ['시험', '시험'] },
                  목: { 2: ['시험', '자습'], 3: ['시험', '시험'], 4: ['자습', '시험'] } };
    const out = { bad: {}, n: {} }, bad = (n, v) => (out.bad[n] = out.bad[n] || []).push(v), cnt = n => out.n[n] = (out.n[n] || 0) + 1;
    const same = (a, b) => (a || {}).subject === (b || {}).subject && (a || {}).class === (b || {}).class;
    for (const t of Object.keys(TIMETABLE)) {
      const w = effSchedule(t, '2026-12-14'), prev = effSchedule(t, '2026-12-07'), next = effSchedule(t, '2026-12-21');
      for (const d of DAYS) for (let p = 1; p <= DP[d]; p++) {
        const k = d + p, b = TIMETABLE[t][k] || null, s = w[k] || null, g = b ? String(b.class || '')[0] : '';
        if (!same(prev[k], b)) bad('전 주(12/7)', t + k);
        if (d !== '금' && !same(next[k], b)) bad('다음 주(12/21) 월~목', t + k);
        if (d === '금') { if (!same(s, b)) bad('12/18(금)', t + k); continue; }
        if (p === 1) { if (!(s && s.subject === '조례' && !s.class && s.fixed)) bad('1교시 조례', t + k); cnt('조례'); continue; }
        const e = EXP[d][p];
        if (g === '1' || g === '2') {
          if (e) { const lab = e[+g - 1]; if (!(s && s.subject === lab && s.class === b.class && s.fixed)) bad('시험 칸', t + k + ':' + JSON.stringify(s)); cnt(lab); }
          else if (d === '목') { if (!same(s, b) || s.fixed) bad('목 오후 정상수업', t + k); cnt('목 오후 수업'); }
          else { if (s) bad('1·2학년 오후', t + k); cnt('오후 없음'); }
        } else { if (!same(s, b)) bad('3학년·빈 칸은 그대로', t + k); if (g === '3') cnt('3학년 수업'); }
      }
    }
    // 학급 주간표
    const cw = (c, k) => (cwClassWeek(c, '2026-12-14')[k] || {}).subject || '';
    out.cw1 = ['월1', '월2', '월4', '화2', '화3', '화5', '목4', '금1', '목5'].map(k => cw('1전1', k));
    out.cw2 = ['화2', '수2', '목2', '목4'].map(k => cw('2신1', k));
    out.cw3 = ['월1', '화2', '화5'].map(k => cw('3전1', k));
    // 교체: 시험·자습 칸은 결강 칸으로 골라도 후보가 없고, 다른 주에서 찾아도 시험 주 월~목은 후보에 안 나옴
    const cand = (t, iso, key, week) => { effClearCache(); S.records = []; S.wantTeachers = []; setRound(1); setSwapWeek(0);
      document.getElementById('teacherSel').value = t; onTeacher(t);
      document.getElementById('dateInput').value = iso; onDate(); clickSlot(key); if (week) setSwapWeek(week);
      return S.swaps.flatMap(g => g.slots.map(s => s.key)); };
    const who = (key, g) => Object.keys(TIMETABLE).find(t => TIMETABLE[t][key] && String(TIMETABLE[t][key].class)[0] === g && !BLK.has(TIMETABLE[t][key].subject.trim()));
    const tExam = who('화3', '1'), tSelf = who('화2', '1');
    const k3 = ['화2', '화3', '화4', '수2', '수3', '수4', '목2', '목3', '목4', '월2', '월3'].find(k => who(k, '3')), t3 = who(k3, '3'), d3 = dateISOForWeekday('2026-12-14', k3[0]);   // 시험 교시에 3학년 일반 수업이 있는 교사
    out.who = [tExam, tSelf, t3, k3];
    out.pickExam = cand(tExam, '2026-12-15', '화3', 0).length; out.pickSelf = cand(tSelf, '2026-12-15', '화2', 0).length;
    out.pickPrevWeek = cand(tExam, '2026-12-08', '화3', 0).length;                        // 평소 주에는 후보가 있음(비교용)
    out.fromPrevWeek = cand(tExam, '2026-12-08', '화3', 1).filter(k => k[0] !== '금');   // 시험 주로 옮겨 찾으면 월~목은 없음
    out.g3 = cand(t3, d3, k3, 0); out.g3p1 = out.g3.filter(k => k[0] !== '금' && k.endsWith('1'));   // 3학년 수업은 교체 가능, 1교시(조례)로는 못 옮김
    S.records = [];
    // 대강: 시험·자습·조례 칸은 고정 활동이라 대강 대상이 아님
    out.dgFixed = [effSchedule(tExam, '2026-12-14')['화3'], effSchedule(tSelf, '2026-12-14')['화2'], effSchedule(t3, '2026-12-14')[k3[0] + '1']].map(s => !!(s && s.fixed));
    out.g3fixed = !!effSchedule(t3, '2026-12-14')[k3].fixed;
    out.note = dateOverride('2026-12-15').note;
    return out;
  });
  ok('교사 시간표: 1교시 조례 · 1·2학년 시험/자습 · 오후 없음 · 3학년 그대로 · 금요일·앞뒤 주 그대로', Object.keys(r.bad).length === 0, Object.fromEntries(Object.entries(r.bad).map(([k, v]) => [k, v.slice(0, 6)])));
  ok('점검한 칸 수(조례·시험·자습·오후 없음·3학년 수업 모두 있음)', ['조례', '시험', '자습', '오후 없음', '목 오후 수업', '3학년 수업'].every(k => r.n[k] > 0), r.n);
  console.log('   칸 수:', JSON.stringify(r.n));
  ok('학급 주간표 1전1: 월1 조례·월2 시험·월4 귀가·화2 자습·화3 시험·화5 귀가·목4 자습·금1 수업·목5 수업', JSON.stringify(r.cw1.slice(0, 7)) === JSON.stringify(['조례', '시험', '귀가', '자습', '시험', '귀가', '자습']) && r.cw1.slice(7).every(x => x && !['조례', '시험', '자습', '귀가'].includes(x)), r.cw1);
  ok('학급 주간표 2신1: 화2 시험·수2 자습·목2 자습·목4 시험', JSON.stringify(r.cw2) === JSON.stringify(['시험', '자습', '자습', '시험']), r.cw2);
  ok('학급 주간표 3전1: 월1 조례, 화2·화5 는 평소 수업', r.cw3[0] === '조례' && r.cw3.slice(1).every(x => x && !['조례', '시험', '자습', '귀가'].includes(x)), r.cw3);
  ok('교체: 시험 칸·자습 칸은 후보 없음(평소 주에는 있음)', r.pickExam === 0 && r.pickSelf === 0 && r.pickPrevWeek > 0, [r.who, r.pickExam, r.pickSelf, r.pickPrevWeek]);
  ok('교체: 다른 주에서 시험 주로 찾으면 월~목은 후보에 없음', r.fromPrevWeek.length === 0, r.fromPrevWeek);
  ok('교체: 3학년 수업은 후보가 있고 1교시(조례)는 후보에 없음', r.g3.length > 0 && r.g3p1.length === 0, [r.g3, r.g3p1]);
  ok('대강: 시험·자습·조례 칸은 대상 아님, 3학년 수업은 대상', r.dgFixed.every(Boolean) && !r.g3fixed, [r.dgFixed, r.g3fixed]);
  ok('안내 줄', /정기시험/.test(r.note || '') && /3학년 정상수업/.test(r.note), r.note);
  await browser.close();
  console.log(fail ? `\n❌ ${fail}건 실패` : '\n✅ 모두 통과');
  process.exit(fail ? 1 : 0);
})();
