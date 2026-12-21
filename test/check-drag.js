// 창 옮기기: 교사·학급 주간표 창과 안내 창을 제목 줄로 끌어 옮길 수 있고, 제목 줄이 화면 밖으로 나가지 않으며, 닫기 단추는 그대로 눌리는지 점검
// 실행: node test/check-drag.js   (playwright 필요, 가짜 서버라 인터넷·클라우드 불필요)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
let fail = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? '✅' : '❌'} ${name}`, ok ? '' : `기대 ${JSON.stringify(want)} / 실제 ${JSON.stringify(got)}`); if (!ok) fail++; };
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', e => { console.log('❌ 페이지 오류', e.message); fail++; });
  await page.route('**/*', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : r.abort());
  await page.goto('http://fake.test/'); await page.waitForTimeout(500);
  await page.evaluate(() => { localStorage.setItem('tt_reset_2sem_20260818', '1'); gateHide(); });
  const rect = sel => page.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width) }; }, sel);
  // 제목 줄의 (왼쪽에서 dx0, 위에서 12px) 지점을 잡아 (dx, dy)만큼 끈다
  const drag = async (box, dx, dy) => { const r = await rect(box); await page.mouse.move(r.x + 150, r.y + 12); await page.mouse.down(); await page.mouse.move(r.x + 150 + dx / 2, r.y + 12 + dy / 2); await page.mouse.move(r.x + 150 + dx, r.y + 12 + dy); await page.mouse.up(); };

  for (const [name, open, id, close] of [['교사 주간표', 'openTeacherWeek', 'teacherWeekModal', 'closeTeacherWeek'], ['학급 주간표', 'openClassWeek', 'classWeekModal', 'closeClassWeek']]) {
    const box = `#${id} > div`;
    await page.evaluate(f => window[f](), open);
    const a = await rect(box);
    await drag(box, 180, 60);
    let b = await rect(box);
    eq(`${name}: 끈 만큼 옮겨짐`, [b.x - a.x, b.y - a.y], [180, 60]);
    await drag(box, -100, -30);
    b = await rect(box);
    eq(`${name}: 이어서 다시 끌기`, [b.x - a.x, b.y - a.y], [80, 30]);
    // 화면 밖으로 멀리 끌어도 제목 줄은 화면 안, 좌우는 120px 남음
    await drag(box, 0, -2000); b = await rect(box);
    eq(`${name}: 위로는 화면 끝까지만`, b.y, 0);
    await drag(box, 3000, 3000); b = await rect(box);
    eq(`${name}: 오른쪽·아래 끝`, [b.x, b.y], [1400 - 120, 900 - 40]);
    await page.mouse.move(b.x + 60, b.y + 12); await page.mouse.down(); await page.mouse.move(-3000, 300, { steps: 3 }); await page.mouse.up(); b = await rect(box);
    eq(`${name}: 왼쪽 끝(120px 남음)`, b.x + b.w, 120);
    // 닫았다 열어도 옮긴 자리 그대로, 닫기 단추는 끌기에 막히지 않음
    await drag(box, 700, -500);
    const moved = await rect(box);
    await page.click(`${box} > div:first-child button[title="닫기"]`);
    eq(`${name}: 닫기 단추로 닫힘`, await page.evaluate(id => document.getElementById(id).style.display, id), 'none');
    await page.evaluate(f => window[f](), open);
    eq(`${name}: 다시 열어도 옮긴 자리`, await rect(box), moved);
    await page.evaluate(f => window[f](), close);
  }

  // 안내 창(syncPopup)도 같은 방식으로 옮겨짐
  await page.evaluate(() => syncPopup({ title: '점검', html: '내용' }));
  const s0 = await rect('#syncPopup > div');
  await drag('#syncPopup > div', 120, -40);
  const s1 = await rect('#syncPopup > div');
  eq('안내 창: 끈 만큼 옮겨짐', [s1.x - s0.x, s1.y - s0.y], [120, -40]);
  await page.click('#syncPopup button');
  eq('안내 창: 확인 단추로 닫힘', await page.evaluate(() => !document.getElementById('syncPopup')), true);
  await browser.close();
  console.log(fail ? `\n❌ 실패 ${fail}건` : '\n✅ 모두 통과'); process.exit(fail ? 1 : 0);
})();
