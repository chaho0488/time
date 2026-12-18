// 결강 주와 교체 주가 다를 때 교체 교사 표 점검
// 실행: node test/check-week-swap.js   (playwright 필요, 인터넷·클라우드 불필요)
// 박선아 12/18(금) 5교시 결강, 교체 일자 '다음 주' → 위쪽 교체 교사 표는 교체 주(12/21~)에서 고르고 고른 칸이 빨간색,
// 아래쪽 교체 교사 '교체 후' 표는 결강 주(12/14~)로 결강 교시에 들어오는 수업이 초록색
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
let fail = 0;
const ok = (name, cond, detail) => { console.log(`${cond ? '✅' : '❌'} ${name}`, cond ? '' : (detail || '')); if (!cond) fail++; };

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', e => { console.log('❌ 페이지 오류', e.message); fail++; });
  page.on('dialog', d => d.accept());
  await page.route('**/*', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : r.abort());
  await page.goto('http://fake.test/'); await page.waitForTimeout(500);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('tt_reset_2sem_20260818', '1'); });
  await page.goto('http://fake.test/'); await page.waitForTimeout(800);

  const r = await page.evaluate(() => {
    effClearCache(); S.records = []; S.wantTeachers = []; setRound(1);
    document.getElementById('teacherSel').value = '박선아'; onTeacher('박선아');
    document.getElementById('dateInput').value = '2026-12-18'; onDate(); clickSlot('금5');
    setSwapWeek(1);
    const heads = sel => [...document.querySelectorAll(sel + ' thead .dd')].map(e => e.textContent);
    const g = S.swaps.find(x => x.teacher === '박세은') || S.swaps[0];
    if (!g) return { none: true };
    selectSwap(g.teacher);
    const t = g.teacher, k = S.selKey;
    const td = [...document.querySelectorAll('#ttB1 td[onclick]')].find(e => e.getAttribute('onclick').includes(`'${k}'`));
    td && td.click();
    const cell = (sel, key) => { const d = DAYS.indexOf(key.slice(0, -1)), p = +key.slice(-1);
      return document.querySelectorAll(sel + ' tbody tr:not(.sep-row)')[p - 1]?.children[d + 1]; };
    const topSel = cell('#ttB1', k), botIn = cell('#afterB', '금5'), botOut = cell('#afterB', k), aIn = cell('#afterA', k), aTopOut = cell('#ttA', '금5');
    return {
      t, k, clicked: !!td,
      ttA: heads('#ttA'), ttB1: heads('#ttB1'), afterA: heads('#afterA'), afterB: heads('#afterB'),
      afterBName: document.getElementById('nmAfterB').textContent,
      topSelRed: topSel?.className.includes('diff-out'),
      aTopOutRed: aTopOut?.className.includes('diff-out'),
      botIn: botIn?.className.includes('diff-in') ? botIn.textContent.trim().replace(/\s+/g, ' ') : null,
      botOutRed: k !== '금5' && botOut?.className.includes('diff-out'),
      aIn: aIn?.className.includes('diff-in') ? aIn.textContent.trim().replace(/\s+/g, ' ') : null,
      afterBClickable: document.querySelectorAll('#afterB td[onclick]').length,
    };
  });
  console.log(JSON.stringify(r));
  ok('교체 후보가 있음', !r.none && r.clicked, JSON.stringify(r));
  ok('위 결강 교사 표는 결강 주(12/14~)', r.ttA?.[0] === '12/14', JSON.stringify(r.ttA));
  ok('위 교체 교사 표는 교체 주(12/21~)', r.ttB1?.[0] === '12/21', JSON.stringify(r.ttB1));
  ok('위 교체 교사 표에서 고른 칸이 빨간색(빠지는 수업)', r.topSelRed, '');
  ok('위 결강 교사 표 결강 칸도 빨간색', r.aTopOutRed, '');
  ok('아래 결강 교사 교체 후 표는 교체 주, 고른 교시에 결강 수업이 초록', r.afterA?.[0] === '12/21' && !!r.aIn, JSON.stringify([r.afterA, r.aIn]));
  ok('아래 교체 교사 교체 후 표는 결강 주(12/14~)', r.afterB?.[0] === '12/14' && /12\/18 주/.test(r.afterBName), JSON.stringify([r.afterB, r.afterBName]));
  ok('아래 교체 교사 표 결강 교시(금5)에 들어오는 수업이 초록', !!r.botIn, '');
  ok('아래 교체 교사 표(결강 주)에는 교체 주에서 빠지는 칸을 표시하지 않음', !r.botOutRed, '');
  ok('아래 교체 교사 표는 누르는 칸 없음(고르기는 위 표에서)', r.afterBClickable === 0, String(r.afterBClickable));

  // 같은 주로 돌리면 예전과 같이 한 주에 모두 표시
  const s = await page.evaluate(() => {
    setSwapWeek(0);
    const heads = sel => [...document.querySelectorAll(sel + ' thead .dd')].map(e => e.textContent);
    return { ttB1: heads('#ttB1'), afterB: heads('#afterB') };
  });
  ok('같은 주: 위·아래 교체 교사 표 모두 12/14 주', s.ttB1[0] === '12/14' && (s.afterB[0] || '12/14') === '12/14', JSON.stringify(s));

  await browser.close();
  console.log(fail ? `\n❌ ${fail}개 실패` : '\n✅ 모두 통과');
  process.exit(fail ? 1 : 0);
})();
