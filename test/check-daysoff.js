// 학사일정 반영 점검: 공휴일(12/25, 1/1)·겨울방학(1/9~2/28)·12/31 4교시 부담임 창체·5~7교시 문화예술체험·1/8 졸업식·종업식
// 그 칸은 수업 없음으로 보이고 교체 후보·대강 대상에서 빠지는지.  실행: node test/check-daysoff.js   (playwright 필요)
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
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00+09:00'));
  await page.route('**/*', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : r.abort());
  await page.goto('http://fake.test/'); await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    localStorage.clear(); localStorage.setItem('tt_reset_2sem_20260818', '1'); effClearCache();
    const T = Object.keys(TIMETABLE), out = { bad: {} }, bad = (n, v) => (out.bad[n] = out.bad[n] || []).push(v);
    const same = (a, b) => (a || {}).subject === (b || {}).subject && (a || {}).class === (b || {}).class;
    for (const t of T) {
      const w1 = effSchedule(t, '2026-12-21'), w2 = effSchedule(t, '2026-12-28'), w3 = effSchedule(t, '2027-01-04'), w4 = effSchedule(t, '2027-01-11'), w5 = effSchedule(t, '2027-02-26'), w6 = effSchedule(t, '2027-03-02');
      for (const d of DAYS) for (let p = 1; p <= 7; p++) {
        const k = d + p, b = TIMETABLE[t][k] || null, in_ = p <= DP[d], off = (s, lab) => in_ ? (s && s.subject === lab && !s.class) : !s;
        // 12/21 주: 금(12/25)만 휴일
        if (d === '금') { if (!off(w1[k], '휴일')) bad('12/25', t + k); } else if (!same(w1[k], b)) bad('12/21주 평일', t + k);
        // 12/28 주: 목 4교시는 부담임(목7 CA 교사)만 그 학급 창체·나머지 교사는 빈 칸, 목 5~7 창체(수업 없음), 금(1/1) 휴일, 나머지는 그대로
        if (d === '금') { if (!off(w2[k], '휴일')) bad('1/1', t + k); }
        else if (d === '목' && p >= 5) { if (!off(w2[k], '창체')) bad('12/31 5~7', t + k); }
        else if (d === '목' && p === 4) { const ca = TIMETABLE[t]['목7']; if (ca ? !(w2[k] && w2[k].subject === '창체' && w2[k].class === ca.class) : !!w2[k]) bad('12/31 4교시 부담임 창체', t + k); }
        else if (d === '화' && (p === 1 || p === 7)) {}   // 12/29 1교시 ↔ 7교시 맞바꿈은 check-swap17.js 가 본다
        else if (!same(w2[k], b)) bad('12/28주 평일', t + k);
        // 1/4 주: 금(1/8)은 1·2학년 1교시만 수업
        if (d === '금') {
          if (p === 1) { const keep = b && '12'.includes(String(b.class || '')[0]); if (keep ? !same(w3[k], b) : !!w3[k]) bad('1/8 1교시', t + k); }
          else if (!off(w3[k], p <= 3 ? '종업' : '귀가')) bad('1/8 2~5', t + k);
        } else if (!same(w3[k], b)) bad('1/4주 평일', t + k);
        // 방학: 1/11 주, 2/22 주 전부
        if (!off(w4[k], '방학')) bad('1/11주 방학', t + k);
        if (!off(w5[k], '방학')) bad('2/22주 방학', t + k);
        // 3월 첫 주는 방학 아님
        if (!same(w6[k], b)) bad('3월', t + k);
      }
    }
    out.sat = dateOverride('2027-01-09');   // 토요일은 교시가 없어 그대로
    // 교체 후보: 신지은 1/7(목) 5교시를 여러 주로 찾아 봄
    const cand = (iso, key, week) => { effClearCache(); S.records = []; S.wantTeachers = []; setRound(1); setSwapWeek(0);
      document.getElementById('teacherSel').value = '신지은'; onTeacher('신지은');
      document.getElementById('dateInput').value = iso; onDate(); clickSlot(key); if (week) setSwapWeek(week);
      return { keyA: S.keyA, keys: S.swaps.flatMap(g => g.slots.map(s => s.key)) }; };
    const c0 = cand('2027-01-07', '목5', 0), c1 = cand('2027-01-07', '목5', -1), c2 = cand('2027-01-07', '목5', 1);
    out.sameWeek = c0.keys.length; out.fri18 = c0.keys.filter(k => k[0] === '금' && k !== '금1');
    out.prevWeek = c1.keys.length; out.prevBad = c1.keys.filter(k => k[0] === '금' || (k[0] === '목' && +k[1] >= 4));
    out.vac = c2.keys;
    // 결강 쪽: 휴일·방학 날짜의 칸을 골라도 후보가 없음
    out.pickOff = cand('2027-01-01', '금2', 0).keys.length; out.pickVac = cand('2027-01-14', '목5', 0).keys.length;
    // 수동(강제) 교체로도 못 고름: 교체 교사 표에서 누를 수 있는 칸에 수업 없는 칸이 없음
    cand('2027-01-07', '목5', -1); const tB = Object.keys(TIMETABLE).find(t => t !== '신지은' && TIMETABLE[t]['금2']);
    out.manual = [...sameClassKeys(tB)].filter(k => k[0] === '금' || (k[0] === '목' && +k[1] >= 4)); out.manualSome = sameClassKeys(tB).size;
    // 그래도 만들어진 기록은 추가·저장 단계에서 막힘 (엑셀 등 다른 길로 들어온 경우 대비)
    const msgs = []; const al = window.alert; window.alert = m => msgs.push(m);
    const rec = (id, dA, kA, dB, kB) => mkRec({ id, date: swFormatISODateLabel(dA), dateISO_sw: dA, tA: '신지은', kA, pA: kA.slice(-1) + '교시', sA: '음악', cA: '1전3', dateB: swFormatISODateLabel(dB), dateBISO: dB, tB, kB, pB: kB.slice(-1) + '교시', sB: '수학', cB: '1전3' });
    S.records = [rec(1, '2027-01-07', '목5', '2027-01-01', '금2'), rec(2, '2027-01-07', '목5', '2026-12-31', '목6'), rec(3, '2027-01-07', '목5', '2027-01-08', '금3'), rec(4, '2027-01-14', '목5', '2027-01-07', '목2')];
    out.locks = S.records.map(recClubLock);
    out.okRec = [recClubLock(rec(5, '2027-01-07', '목5', '2026-12-31', '목3')), recClubLock(rec(6, '2027-01-07', '목5', '2027-01-08', '금1')), recClubLock(rec(7, '2026-11-12', '목5', '2026-11-13', '금2'))];
    saveSelToSwHist(); out.saved = swHistLoad().length; out.msg = msgs[0] || ''; window.alert = al; S.records = [];
    // 12/31 4교시: 학급 주간표에 부담임 이름으로 창체, 부담임 창체라 담임 HR 과 짝 교체 대상
    const c4 = cwClassWeek('1전2', '2026-12-28')['목4'] || {}; out.ca4 = [c4.subject, c4.teacher, isHRCAKey('목4', effectiveSlot('김진영', '목4', '2026-12-31'))];
    // 3학년 학급 주간표 1/8 1교시 = 졸업식, 1학년은 수업
    const c3 = cwClassWeek('3전1', '2027-01-04'), c1w = cwClassWeek('1전2', '2027-01-04');
    out.grad = (c3['금1'] || {}).subject; out.g1 = (c1w['금1'] || {}).subject; out.g1p2 = (c1w['금2'] || {}).subject;
    // 대강 탭: 휴일 칸은 대강 대상이 아님 (고정 활동)
    out.dgFixed = !!(effSchedule('신지은', '2027-01-01')['금1'] || {}).fixed;
    return out;
  });
  ok('시간표: 공휴일·12/31·1/8·방학만 바뀌고 나머지는 그대로', Object.keys(r.bad).length === 0, Object.fromEntries(Object.entries(r.bad).map(([k, v]) => [k, v.slice(0, 5)])));
  ok('토요일은 그대로', r.sat === null, r.sat);
  ok('같은 주 후보는 있고, 1/8(금) 2~5교시는 후보에 없음', r.sameWeek > 0 && r.fri18.length === 0, [r.sameWeek, r.fri18]);
  ok('이전 주 후보는 있고, 1/1(금)·12/31 4~7교시는 후보에 없음', r.prevWeek > 0 && r.prevBad.length === 0, [r.prevWeek, r.prevBad]);
  ok('방학 주(1/11~)는 후보 없음', r.vac.length === 0, r.vac);
  ok('휴일·방학 날짜를 결강 칸으로 골라도 후보 없음', r.pickOff === 0 && r.pickVac === 0, [r.pickOff, r.pickVac]);
  ok('수동(강제) 교체로도 수업 없는 칸은 못 고름', r.manual.length === 0 && r.manualSome > 0, [r.manual, r.manualSome]);
  ok('수업 없는 칸이 들어간 기록은 잠김', JSON.stringify(r.locks) === JSON.stringify(['1/1(금) 2교시 휴일', '12/31(목) 6교시 창체', '1/8(금) 3교시 종업', '1/14(목) 5교시 방학']), r.locks);
  ok('12/31 3교시·1/8 1교시·평소 날짜 기록은 잠기지 않음', r.okRec.every(x => x === ''), r.okRec);
  ok('잠긴 기록은 저장되지 않고 안내가 뜸', r.saved === 0 && /저장할 수 없습니다/.test(r.msg), [r.saved, r.msg.slice(0, 60)]);
  ok('12/31 4교시: 1전2 학급표에 창체·부담임 김진영, HR↔CA 짝 교체 대상', JSON.stringify(r.ca4) === JSON.stringify(['창체', '김진영', true]), r.ca4);
  ok('학급 주간표: 3전1 1/8 1교시 졸업, 1전2 1교시 수업·2교시 종업', r.grad === '졸업' && r.g1 && r.g1 !== '졸업' && r.g1p2 === '종업', [r.grad, r.g1, r.g1p2]);
  ok('휴일 칸은 고정 활동(대강 대상 아님)', r.dgFixed, r.dgFixed);
  await page.screenshot({ path: process.env.SHOT || '/dev/null' }).catch(() => {});
  await browser.close();
  console.log(fail ? `\n❌ ${fail}건 실패` : '\n✅ 모두 통과');
  process.exit(fail ? 1 : 0);
})();
