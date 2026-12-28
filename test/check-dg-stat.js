// 대강 통계 제외 규칙 점검: 창체 대강은 교시와 상관없이 통계에서 빠지고, 교시를 옮긴 날 화·목 7교시로 들어온 일반 수업은 통계에 들어가는지
// 실행: node test/check-dg-stat.js [앱 기록.json]   (playwright 필요. 앱 기록 파일을 주면 옛 규칙과 달라지는 기록을 모두 보여 줌)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const DATA = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : null;
let fail = 0;
const ok = (name, cond, info) => { console.log(`${cond ? '✅' : '❌'} ${name}`, cond ? '' : JSON.stringify(info)); if (!cond) fail++; };
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', e => { console.log('❌ 페이지 오류', e.message); fail++; });
  await page.route('**/*', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : r.abort());
  await page.goto('http://fake.test/'); await page.waitForTimeout(500);
  const r = await page.evaluate(dg => {
    const rec = (date, dateISO, kA, sA) => ({ date, dateISO, kA, pA: kA.slice(-1) + '교시', sA, tA: '가', tSub: '나' });
    const x = (...a) => dgIsStatExcluded(rec(...a));
    const out = {
      hr: x('12/1(화)', '2026-12-01', '화7', 'HR'), ca: x('12/3(목)', '2026-12-03', '목7', 'CA'), club: x('8/27(목)', '2026-08-27', '목7', '또래'),
      moved1229: x('12/29(화)', '2026-12-29', '화1', '창체'), in1229: x('12/29(화)', '2026-12-29', '화7', '음악'),
      moved1231: x('12/31(목)', '2026-12-31', '목4', '창체'),
      moved1126: x('11/26(목)', '2026-11-26', '목1', '창체'), in1126: x('11/26(목)', '2026-11-26', '목7', '수학'),
      fest: x('9/23(수)', '2026-09-23', '수5', '창체'), normal: x('12/7(월)', '2026-12-07', '월3', '수학'), tue6: x('12/1(화)', '2026-12-01', '화6', '수학'),
      noKey: dgIsStatExcluded({ date: '12/1(화)', pA: '7교시', sA: '', tSub: '나' }), noKeyWed: dgIsStatExcluded({ date: '12/2(수)', pA: '7교시', sA: '', tSub: '나' }),
      empty: dgIsStatExcluded(null),
    };
    // 실제 앱 기록: 옛 규칙(화·목 7교시만 제외)과 결과가 달라지는 기록
    const oldRule = r => { const k = r.kA || ''; if (k === '화7' || k === '목7') return true; const d = (r.date || '').match(/\((.)\)/)?.[1] || ''; return String(r.pA || '').replace('교시', '') === '7' && (d === '화' || d === '목'); };
    if (dg) { out.total = dg.length; out.excluded = dg.filter(dgIsStatExcluded).length; out.oldExcluded = dg.filter(oldRule).length;
      out.diff = dg.filter(r => oldRule(r) !== dgIsStatExcluded(r)).map(r => `${r.date} ${r.pA} ${r.cA} ${r.sA} ${r.tA}→${r.tSub} : ${dgIsStatExcluded(r) ? '이제 제외' : '이제 포함'}`); }
    return out;
  }, DATA && DATA.dgHist);
  ok('평소 화7 HR·목7 CA·목7 동아리(과목이 동아리 이름) 대강: 제외', r.hr && r.ca && r.club, r);
  ok('12/29 1교시로 옮긴 담임 창체: 제외 / 7교시로 온 일반 수업: 포함', r.moved1229 === true && r.in1229 === false, r);
  ok('12/31 4교시 부담임 창체: 제외', r.moved1231 === true, r);
  ok('11/26 1교시로 옮긴 부담임 창체: 제외 / 7교시로 밀린 일반 수업: 포함', r.moved1126 === true && r.in1126 === false, r);
  ok('9/23(수) 5교시 창체: 제외', r.fest === true, r);
  ok('일반 수업(월3, 화6): 포함', r.normal === false && r.tue6 === false, r);
  ok('교시 키가 없는 옛 기록: 화 7교시는 제외, 수 7교시는 포함', r.noKey === true && r.noKeyWed === false, r);
  ok('빈 기록은 오류 없이 포함 쪽', r.empty === false, r);
  if (DATA) { console.log(`\n앱 기록 ${r.total}건: 통계 제외 ${r.oldExcluded}건 → ${r.excluded}건`); (r.diff.length ? r.diff : ['(달라지는 기록 없음)']).forEach(l => console.log('  ', l)); }
  await browser.close();
  console.log(fail ? `\n❌ ${fail}건 실패` : '\n✅ 모두 통과');
  process.exit(fail ? 1 : 0);
})();
