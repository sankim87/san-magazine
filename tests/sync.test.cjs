// node --test tests/sync.test.cjs · Drive/시트/네트워크 없이 실제 syncMagazines를 실행합니다.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(require.resolve('../apps-script/sync.gs'), 'utf8');
const goodFile = '003_2026-12-12_사고실험.html';

function fixture({ names = [goodFile], tree = [], status = 404, index = '', truncated = false } = {}) {
  const writes = [];
  const ctx = vm.createContext({
    DriveApp: { getFolderById: () => ({}) },
    Logger: { log() {} },
    Utilities: {
      formatDate: () => '2026-12-12',
      newBlob: (text) => ({ getBytes: () => Buffer.from(text), getDataAsString: () => text }),
      base64Encode: (bytes) => Buffer.from(bytes).toString('base64')
    }
  });
  vm.runInContext(source, ctx);
  ctx.getGithubToken_ = () => 'test';
  ctx.listHtmlFiles_ = () => names.map((name) => ({
    getName: () => name,
    getId: () => name,
    getLastUpdated: () => new Date('2026-12-12T01:00:00Z'),
    getSize: () => 50,
    getBlob: () => ctx.Utilities.newBlob('<h1>사고실험</h1>')
  }));
  ctx.readSheetMetadata_ = () => ({ byNumber: {}, byFilename: {} });
  ctx.githubRequest_ = (method, path, token, body) => {
    if (method === 'PUT') {
      writes.push({ path, text: Buffer.from(body.content, 'base64').toString() });
      return { status: 201, text: '{}' };
    }
    if (path.includes('/git/trees/')) {
      return { status: 200, text: JSON.stringify({
        tree: tree.map((path) => ({ type: 'blob', path, sha: 'sample' })), truncated
      }) };
    }
    return { status, text: index };
  };
  return { writes, run: (force = false) => ctx.syncMagazines(force) };
}

test('호수가 겹치면 앞선 정상 파일까지 포함해 업로드 전에 중단한다', () => {
  const f = fixture({ names: [goodFile, '004_2026-12-12_A.html', '4_2026-12-13_B.html'] });
  assert.throws(() => f.run(true), /호수 중복 \(004\)/);
  assert.deepEqual(f.writes, []);
});

test('인덱스가 확인되지 않으면 기존 내용을 덮어쓰지 않는다', () => {
  for (const opts of [
    { status: 503 }, { status: 404 }, { status: 200, index: 'bad' },
    { status: 200, index: '{}' }, { status: 200, index: '{"issues":[null]}' },
    { status: 200, index: '{"issues":[{"id":"003"},{"id":"003"}]}' },
    { status: 200, index: '{"issues":[{"id":"003","fields":1}]}' },
    { status: 200, index: '{"issues":[]}', truncated: true }
  ]) {
    const f = fixture({ tree: ['data/issues.json'], ...opts });
    assert.throws(() => f.run());
    assert.deepEqual(f.writes, []);
  }
});

test('첫 발행은 본문과 인덱스를 만들고 변경 없는 두 번째 동기화는 건너뛴다', () => {
  const first = fixture();
  first.run();
  assert.equal(first.writes.length, 2);
  assert.match(first.writes[0].path, /issues\/003\.html$/);
  assert.match(first.writes[1].path, /data\/issues\.json$/);
  const index = first.writes[1].text;
  assert.equal(JSON.parse(index).issues[0].title, '사고실험');
  const next = fixture({ tree: ['data/issues.json', 'issues/003.html'], status: 200, index });
  next.run();
  assert.deepEqual(next.writes, []);
});
