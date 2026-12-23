// 받은변경(드라이브 '받은변경' 폴더의 변경 파일)으로 지운 기록이 엑셀에 남은 행 때문에 되살아나지 않는지 점검
// 실행: node test/check-inbox.js   (playwright 필요, 인터넷·클라우드 불필요)
// 가짜 폴더에 변경 파일을 두고 fsApplyInbox 를 돌린 뒤, 같은 행이 남아 있는 엑셀을 읽혀 본다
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
  await page.route('**/*', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : r.abort());
  await page.goto('http://fake.test/'); await page.waitForTimeout(500);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('tt_reset_2sem_20260818', '1'); });
  await page.goto('http://fake.test/'); await page.waitForTimeout(800);
  const r = await page.evaluate(async () => {
    const sw = (id, dA, kA, tA, sA, c, dB, kB, tB, sB) => ({ id, date: swFormatISODateLabel(dA), dateISO_sw: dA, tA, kA, pA: kA.slice(1) + '교시', sA, cA: c, rA: '',
      tB, kB, pB: kB.slice(1) + '교시', dateB: swFormatISODateLabel(dB), dateBISO: dB, sB, cB: c, rB: '', conf: '✅ 없음', savedAt: id });
    const keep = sw(1, '2026-11-12', '목7', '이선영', 'CA', '2신3', '2026-11-17', '화7', '이희섭', 'HR');
    const gone = sw(2, '2026-11-18', '수5', '박세은', '국B', '1신3', '2026-11-16', '월3', '성준혁', '과학');
    const dgRec = { id: 3, date: '11/25(수)', tA: '정재정', kA: '수6', pA: '6교시', sA: '자동', cA: '1전2', tSub: '김유진', subjectSub: '자동', dateISO: '2026-11-25', savedAt: 3 };
    dgSaveHistory([dgRec]); swHistSave([keep, gone, dgToSwHistRecord(dgRec)]);
    localStorage.removeItem(FS_TOMB_KEY);   // 위 준비 과정의 삭제 표시는 지움
    // 가짜 '받은변경' 폴더: 삭제 파일(v1), v2 파일(예전 앱이 이미 '반영함'으로 표시해 둔 상태), 엉뚱한 파일
    const files = {
      'a_삭제.json': { version: 1, ops: [{ op: 'sw_del', id: 2 }, { op: 'dg_del', id: 3 }] },
      'b_삭제.v2.json': { version: 2, ops: [], ops2: [{ op: 'sw_del', id: 1 }] },
      'c_빈.json': { note: 'ops 없음' },
    };
    fsAppliedSave(['b_삭제.v2.json']);
    const fh = n => ({ kind: 'file', getFile: async () => ({ text: async () => JSON.stringify(files[n]) }) });
    const inbox = { entries: async function* () { for (const n of Object.keys(files)) yield [n, fh(n)]; }, getFileHandle: async n => fh(n) };
    FS.connected = true; FS.fileHandle = null; FS.dirHandle = { getDirectoryHandle: async () => inbox };
    await fsApplyInbox();
    const left = { sw: swHistLoad().map(x => x.id), dg: dgLoadHistory().map(x => x.id) };
    const keys = fsTombLoad().keys.map(x => x.k).sort();
    // 엑셀에는 지운 행이 그대로 남아 있음 → 다시 가져오면 안 됨
    const rows = { '11월': [
      { B: '1전2', C: '2026-11-25', D: '수', E: '6', F: '자동', G: '정재정', H: '→', I: '김유진',
        L: '1신3', M: '2026-11-18', N: '수', O: '5', P: '국B', Q: '박세은', R: '↔', S: '2026-11-16', T: '월', U: '3', V: '과학', W: '성준혁' },
      { L: '2신3', M: '2026-11-12', N: '목', O: '7', P: 'CA', Q: '이선영', R: '↔', S: '2026-11-17', T: '화', U: '7', V: 'HR', W: '이희섭' },
    ] };
    const res = xlProcessRows(rows);
    return { left, keys, added: res.added, skipped: res.skipped.length, after: { sw: swHistLoad().length, dg: dgLoadHistory().length }, applied: fsAppliedLoad().sort() };
  });
  ok('변경 파일의 교체·대강 삭제가 반영됨', r.left.sw.length === 0 && r.left.dg.length === 0, JSON.stringify(r.left));
  ok('지운 기록의 엑셀 키가 지운 기록 표시에 올라감', JSON.stringify(r.keys) === JSON.stringify(['D|2026-11-25|6|정재정', 'S|2026-11-12|7|2신3', 'S|2026-11-18|5|1신3']), JSON.stringify(r.keys));
  ok('엑셀에 남은 행을 읽어도 되살아나지 않음', r.added.length === 0 && r.skipped === 3 && r.after.sw === 0 && r.after.dg === 0, JSON.stringify(r));
  ok('v2 파일은 예전 앱의 반영 표시가 있어도 반영하고 따로 표시함', r.applied.includes('b_삭제.v2.json#v2') && r.applied.includes('a_삭제.json') && r.applied.includes('c_빈.json'), JSON.stringify(r.applied));
  await browser.close();
  console.log(fail ? `\n❌ ${fail}건 실패` : '\n✅ 모두 통과'); process.exit(fail ? 1 : 0);
})();
