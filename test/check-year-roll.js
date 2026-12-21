// 교체 날짜 연도 점검: 달력에서 고른 날짜가 그대로 기록되는지, 해가 바뀌는 때(12월에 잡는 1월 교체, 1월에 잡는 12월 교체)에도 맞는지
// 실행: node test/check-year-roll.js   (playwright 필요, 가짜 서버라 인터넷·클라우드 불필요)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
let fail = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? '✅' : '❌'} ${name}`, ok ? '' : `기대 ${JSON.stringify(want)} / 실제 ${JSON.stringify(got)}`); if (!ok) fail++; };
// 예전 판이 2026-12-21 에 저장한 모양: 1월 날짜에 올해(2026) 연도가 붙어 있음
const OLD = [
  { id: 1, savedAt: 1000, date: '1/7(목)', dateISO_sw: '2026-01-07', tA: '신지은', kA: '목1', pA: '1교시', sA: '음악', cA: '1전2', dateB: '1/8(금)', dateBISO: '2026-01-08', tB: '이용직', kB: '금1', pB: '1교시', sB: '수학', cB: '1전2' },
  { id: 2, savedAt: 2000, date: '1/7(목)', dateISO_sw: '2026-01-07', tA: '신지은', kA: '목2', pA: '2교시', sA: '음악', cA: '1전2', dateB: '12/31(목)', dateBISO: '2026-12-31', tB: '박용훈', kB: '목3', pB: '3교시', sB: 'AI', cB: '1전2' },
  { id: 3, savedAt: 3000, date: '11/12(목)', dateISO_sw: '2026-11-12', tA: '이선영', kA: '목7', pA: '7교시', sA: 'CA', cA: '2신3', dateB: '11/17(화)', dateBISO: '2026-11-17', tB: '이희섭', kB: '화7', pB: '7교시', sB: 'HR', cB: '2신3' },
];

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  const open = async (now, before) => {   // now 를 '오늘'로 삼아 앱을 엶. before = 앱이 뜨기 전에 넣어 둘 저장 기록
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    page.on('pageerror', e => { console.log('❌ 페이지 오류', e.message); fail++; });
    await page.clock.setFixedTime(new Date(now));
    await page.route('**/*', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : r.abort());
    await page.addInitScript(sw => { localStorage.setItem('tt_reset_2sem_20260818', '1');
      if (sw && !localStorage.getItem('timetable_swap_history_v1')) localStorage.setItem('timetable_swap_history_v1', JSON.stringify(sw)); }, before || null);
    await page.goto('http://fake.test/'); await page.waitForTimeout(500);
    return page;
  };
  const parse = (page, labels) => page.evaluate(ls => ls.map(swParseISO), labels);

  // ① 12월에 보는 날짜
  let page = await open('2026-12-21T10:00:00+09:00', OLD);
  eq('12월: 1월 날짜는 다음 해', await parse(page, ['1/7(목)', '1/8(금)', '1/7']), ['2027-01-07', '2027-01-08', '2027-01-07']);
  eq('12월: 올해 날짜는 그대로', await parse(page, ['12/31(목)', '11/12(목)', '9/1']), ['2026-12-31', '2026-11-12', '2026-09-01']);
  // ② 예전 판이 잘못 저장한 기록은 앱을 열 때 고쳐짐 (맞는 기록은 손대지 않음)
  const healed = await page.evaluate(() => swHistLoad().map(r => [r.id, r.dateISO_sw, r.dateBISO, r.savedAt]));
  eq('잘못 저장된 기록 바로잡기', healed, [[1, '2027-01-07', '2027-01-08', 1001], [2, '2027-01-07', '2026-12-31', 2001], [3, '2026-11-12', '2026-11-17', 3000]]);
  // ③ 저장 탭 1/4~1/8 주에 두 건이 나옴 (사용자가 본 화면)
  const rows = async () => page.evaluate(() => document.querySelectorAll('.sw2-chk').length);
  await page.evaluate(() => { document.querySelectorAll('.tab-pane').forEach(p => p.classList.toggle('active', p.id === 'tab-swaphist')); swUnit.sw2 = 'week'; swDayShow('sw2', '2027-01-07'); });
  eq('저장 탭 주(1/4~1/8) 조회', [await page.evaluate(() => document.getElementById('sw2From').value + '~' + document.getElementById('sw2To').value), await rows()], ['2027-01-04~2027-01-08', 2]);
  // ④ 새로 추가해 저장하는 교체도 다음 해 1월로 저장됨
  await page.evaluate(() => swHistAdd([mkRec({ id: 9, date: '1/6(수)', tA: '황주미', kA: '수2', pA: '2교시', sA: '중어', cA: '1신3', dateB: '1/7(목)', tB: '신지은', kB: '목6', pB: '6교시', sB: '음악', cB: '1신3' })]));
  eq('새 교체 저장 날짜', await page.evaluate(() => { const r = swHistLoad().find(r => r.id === 9); return [r.dateISO_sw, r.dateBISO]; }), ['2027-01-06', '2027-01-07']);
  await page.evaluate(() => renderSw2Left());
  eq('저장 뒤 같은 주에 3건', await rows(), 3);
  // ⑤ 월 선택 '1월' = 다음 해 1월, '12월' = 올해 12월
  await page.evaluate(() => sw2SetMonth(1));
  eq('월 선택 1월', [await page.evaluate(() => document.getElementById('sw2From').value), await rows()], ['2027-01-01', 3]);
  await page.evaluate(() => sw2SetMonth(12));
  eq('월 선택 12월', [await page.evaluate(() => document.getElementById('sw2From').value), await rows()], ['2026-12-01', 1]);
  // ⑥ 결강일자 정렬: 11월 → 1월 (해가 걸쳐도 날짜 순)
  await page.evaluate(() => { sw2ClearFilter(); sw2SortState.key = 'dateA'; sw2SortState.dir = 'asc'; });
  eq('결강일자 오름차순', await page.evaluate(() => applySw2Sort(swHistLoad()).map(r => r.date)), ['11/12(목)', '1/6(수)', '1/7(목)', '1/7(목)']);
  await page.close();

  // ⑦ 1월에 보는 날짜: 12월은 지난해, 1월은 올해. 이미 맞게 고쳐진 기록은 다시 건드리지 않음
  page = await open('2027-01-05T10:00:00+09:00', [{ ...OLD[0], dateISO_sw: '2027-01-07', dateBISO: '2027-01-08' }]);
  eq('1월: 12월 날짜는 지난해', await parse(page, ['12/29(화)', '12/31(목)', '1/7(목)', '3/2(화)']), ['2026-12-29', '2026-12-31', '2027-01-07', '2027-03-02']);
  eq('맞는 기록은 그대로', await page.evaluate(() => swHistLoad().map(r => [r.dateISO_sw, r.dateBISO, r.savedAt])), [['2027-01-07', '2027-01-08', 1000]]);
  await page.close();

  // ⑧ 교체 탐색 화면에서 추가한 교체는 달력(결강 일자·교체 일자)에서 고른 날짜를 그대로 씀 — 글자에서 연도를 짐작하지 않음
  page = await open('2026-12-21T10:00:00+09:00');
  const add = (teacher, iso, key, week) => page.evaluate(([teacher, iso, key, week]) => {
    effClearCache(); S.records = []; S.wantTeachers = []; setRound(1); setSwapWeek(0);
    document.getElementById('teacherSel').value = teacher; onTeacher(teacher);
    document.getElementById('dateInput').value = iso; onDate(); clickSlot(key);
    setSwapWeek(week);
    const g = S.swaps[0]; if (!g) return { none: true };
    selectSwap(g.teacher);
    const td = [...document.querySelectorAll('#ttB1 td[onclick]')].find(e => e.getAttribute('onclick').includes(`'${S.selKey}'`)); td && td.click();
    addRecord();
    const r = S.records[0]; if (!r) return { none: true };
    const lab = i => { const d = new Date(i + 'T00:00:00'); return `${d.getMonth() + 1}/${d.getDate()}(${'일월화수목금토'[d.getDay()]})`; };
    saveSelToSwHist(); const h = swHistLoad().find(x => x.id === r.id);
    return { a: r.dateISO_sw, b: r.dateBISO, wkB: twISO(_mondayOfISO(r.dateBISO)), labels: r.date === lab(r.dateISO_sw) && r.dateB === lab(r.dateBISO),
      inA: document.getElementById('dateInput').value, saved: h && [h.dateISO_sw, h.dateBISO] };
  }, [teacher, iso, key, week]);
  let r = await add('신지은', '2027-01-07', '목1', 0);
  eq('달력 1/7(목) 그대로 · 같은 주 교체', [r.a, r.inA, r.wkB, r.labels, r.saved], ['2027-01-07', '2027-01-07', '2027-01-04', true, [r.a, r.b]]);
  await page.clock.setFixedTime(new Date('2026-12-21T10:01:00+09:00'));   // 기록 id(만든 시각)가 겹치지 않게 시계를 넘김
  r = await add('신지은', '2027-01-07', '목2', -1);
  eq('교체 일자를 이전 주로: 2026년 12월 마지막 주', [r.a, r.wkB, r.labels, r.saved], ['2027-01-07', '2026-12-28', true, [r.a, r.b]]);
  await page.clock.setFixedTime(new Date('2026-12-21T10:02:00+09:00'));
  r = await add('박선아', '2028-03-10', '금5', 1);   // 짐작으로는 맞힐 수 없는 먼 날짜도 달력 값 그대로
  eq('먼 해(2028-03-10)도 달력 그대로', [r.a, r.wkB, r.labels, r.saved], ['2028-03-10', '2028-03-13', true, [r.a, r.b]]);
  await page.close();

  await browser.close();
  console.log(fail ? `\n❌ 실패 ${fail}건` : '\n✅ 모두 통과');
  process.exit(fail ? 1 : 0);
})();
