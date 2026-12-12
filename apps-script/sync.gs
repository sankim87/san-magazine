/**
 * 상식 비틀기 매거진 - Google Drive → GitHub Pages 자동 동기화 스크립트
 *
 * [최초 설정 방법]
 * 1. https://script.google.com 에서 새 프로젝트를 만들고 이 파일 전체를 붙여넣으세요.
 * 2. 왼쪽 톱니바퀴(프로젝트 설정) → '스크립트 속성' → '스크립트 속성 추가'
 *    - 속성: GITHUB_TOKEN
 *    - 값: GitHub Fine-grained Personal Access Token (san-magazine 저장소 Contents Read/Write 권한)
 * 3. 상단 함수 선택에서 `testConnection` 을 선택하고 '실행'하여 권한 승인 및 연결을 확인하세요.
 * 4. `syncMagazines` 를 1회 실행하면 기존 호수(001~004 등)가 즉시 업로드됩니다.
 * 5. `setupDailyTriggers` 를 1회 실행하면 매일 오전 8시 15분 / 9시에 자동 동기화됩니다.
 */

const CONFIG = {
  DRIVE_FOLDER_ID: '1x8il-7Oa7FhvolhtdtsR1M1ALAa0AKFW',
  GITHUB_OWNER: 'sankim87',
  GITHUB_REPO: 'san-magazine',
  GITHUB_BRANCH: 'main',
  ISSUES_DIR: 'issues',
  COVERS_DIR: 'issues/covers',
  INDEX_PATH: 'data/issues.json',
  SHEET_TAB_NAME: '매거진 아카이브 DB',
  MAGAZINE_TITLE: '상식 비틀기',
  TIMEZONE: 'Asia/Seoul'
};

/**
 * 연결 테스트: 토큰, 드라이브 폴더, 아카이브 DB 시트, GitHub 저장소 접근을 점검합니다.
 */
function testConnection() {
  const token = getGithubToken_();
  const folder = DriveApp.getFolderById(CONFIG.DRIVE_FOLDER_ID);
  const htmlFiles = listHtmlFiles_(folder);
  const sheetMeta = readSheetMetadata_(folder);
  const repoInfo = githubRequest_('GET', `/repos/${CONFIG.GITHUB_OWNER}/${CONFIG.GITHUB_REPO}`, token, null, true);

  if (repoInfo.status !== 200) {
    throw new Error(`GitHub 저장소 접근 실패 (HTTP ${repoInfo.status}): ${repoInfo.text}`);
  }

  const repoJson = JSON.parse(repoInfo.text);
  Logger.log('=== 상식 비틀기 매거진 연결 점검 결과 ===');
  Logger.log(`1. Drive 폴더명: ${folder.getName()}`);
  Logger.log(`2. 발견된 HTML 매거진 파일 수: ${htmlFiles.length}개`);
  Logger.log(`3. 시트 DB 연동 행 수: ${sheetMeta.rowCount}행 (시트명: ${sheetMeta.sheetTitle || '없음'})`);
  Logger.log(`4. GitHub 저장소: ${repoJson.full_name} (기본 브랜치: ${repoJson.default_branch})`);
  Logger.log('모든 연결이 정상입니다. 이제 syncMagazines 를 실행하세요!');
}

/**
 * 전체 호수를 강제로 다시 동기화합니다 (CSS/메타데이터 구조 변경 시 사용).
 */
function forceResyncAll() {
  return syncMagazines(true);
}

/**
 * Google Drive 폴더의 HTML 파일과 시트 DB를 읽어 GitHub 저장소에 증분 동기화합니다.
 * @param {boolean=} forceAll true면 기존 파일도 모두 다시 업로드하고 인덱스를 재생성합니다.
 */
function syncMagazines(forceAll) {
  const isForce = forceAll === true;
  const token = getGithubToken_();
  const folder = DriveApp.getFolderById(CONFIG.DRIVE_FOLDER_ID);
  const htmlFiles = listHtmlFiles_(folder);

  if (htmlFiles.length === 0) {
    Logger.log('드라이브 폴더에 동기화할 HTML 파일이 없습니다.');
    return;
  }

  // 1_... 과 001_...은 같은 경로를 사용하므로 첫 업로드 전에 전체를 검증한다.
  const seen = new Map();
  const candidates = htmlFiles.map((file) => {
    const filename = file.getName();
    const modified = file.getLastUpdated();
    const parsedName = parseFilename_(filename, modified);
    const id = parsedName.id;
    if (!id) throw new Error(`호수를 확인해 주세요: ${filename}`);
    if (seen.has(id)) {
      throw new Error(`호수 중복 (${id}): ${seen.get(id)} / ${filename}`);
    }
    seen.set(id, filename);
    return { file, filename, modified, parsedName };
  });

  const treeMap = getRepoTreeMap_(token);
  const existingIndex = fetchExistingIndex_(token, treeMap[CONFIG.INDEX_PATH]);
  const existingById = Object.create(null);
  if (existingIndex && Array.isArray(existingIndex.issues)) {
    existingIndex.issues.forEach((item) => {
      if (item && item.id) existingById[item.id] = item;
    });
  }

  const sheetMeta = readSheetMetadata_(folder);
  const nextIssues = [];
  let uploadedCount = 0;

  // 발행 순서와 무관하게 파일명 오름차순으로 안정적으로 순회
  candidates.sort((a, b) => a.filename.localeCompare(b.filename, 'ko'));

  candidates.forEach(({ file, filename, modified, parsedName }) => {
    const driveFileId = file.getId();
    const driveModifiedTime = modified.toISOString();
    const fileSize = file.getSize();
    const id = parsedName.id;
    const repoPath = `${CONFIG.ISSUES_DIR}/${id}.html`;
    const prevRecord = existingById[id];
    const existingSha = treeMap[repoPath] || null;

    const needsUpload =
      isForce ||
      !existingSha ||
      !prevRecord ||
      prevRecord.driveFileId !== driveFileId ||
      prevRecord.driveModifiedTime !== driveModifiedTime;

    const needsMetaBackfill =
      !prevRecord ||
      prevRecord.pullQuote === undefined ||
      !Array.isArray(prevRecord.sections);

    const needsCoverCheck =
      isForce ||
      needsUpload ||
      !prevRecord ||
      prevRecord.cover === undefined ||
      (prevRecord.cover && !treeMap[prevRecord.cover]);

    let htmlMeta = null;
    let coverPath = prevRecord && prevRecord.cover ? prevRecord.cover : null;

    if (needsUpload || needsMetaBackfill || needsCoverCheck) {
      const blob = file.getBlob();
      const bytes = blob.getBytes();
      const htmlText = blob.getDataAsString('UTF-8');
      htmlMeta = extractHtmlMetadata_(htmlText, filename);

      if (needsUpload) {
        const base64Content = Utilities.base64Encode(bytes);
        const commitMsg = existingSha
          ? `chore: update issue ${id} (${filename})`
          : `feat: publish issue ${id} (${filename})`;

        putGithubFileBase64_(token, repoPath, base64Content, commitMsg, existingSha);
        uploadedCount += 1;
        Logger.log(`업로드 완료: ${repoPath} (${filename})`);
      }

      const coverData = extractCoverImage_(htmlText);
      if (coverData) {
        coverPath = `${CONFIG.COVERS_DIR}/${id}.${coverData.ext}`;
        const existingCoverSha = treeMap[coverPath] || null;
        if (isForce || needsUpload || !existingCoverSha) {
          putGithubFileBase64_(
            token,
            coverPath,
            coverData.base64,
            `feat: upload cover art for issue ${id}`,
            existingCoverSha
          );
          uploadedCount += 1;
          Logger.log(`커버 이미지 업로드 완료: ${coverPath}`);
        }
      } else {
        coverPath = null;
      }
    } else {
      htmlMeta = {
        title: prevRecord.title,
        shortTitle: prevRecord.shortTitle,
        deck: prevRecord.deck,
        pullQuote: prevRecord.pullQuote || '',
        sections: prevRecord.sections || [],
        conventionalWisdom: prevRecord.conventionalWisdom,
        twistIdea: prevRecord.twistIdea,
        readingMinutes: prevRecord.readingMinutes,
        palette: prevRecord.palette
      };
    }

    const dbRow =
      sheetMeta.byNumber[parsedName.number] ||
      sheetMeta.byFilename[filename] ||
      null;

    const fieldRaw = dbRow ? dbRow.fieldRaw : '';
    const fields = splitFields_(fieldRaw);

    const record = {
      id: id,
      number: parsedName.number,
      date: (dbRow && dbRow.date) || parsedName.date,
      filename: filename,
      path: repoPath,
      cover: coverPath,
      driveFileId: driveFileId,
      driveModifiedTime: driveModifiedTime,
      sizeBytes: fileSize,
      title: htmlMeta.title || (dbRow && dbRow.twistIdea) || parsedName.shortTitle,
      shortTitle: parsedName.shortTitle || htmlMeta.shortTitle,
      deck: htmlMeta.deck || '',
      pullQuote: htmlMeta.pullQuote || '',
      sections: htmlMeta.sections || [],
      fieldRaw: fieldRaw,
      fields: fields,
      conventionalWisdom: (dbRow && dbRow.conventionalWisdom) || htmlMeta.conventionalWisdom || '',
      twistIdea: (dbRow && dbRow.twistIdea) || htmlMeta.twistIdea || htmlMeta.deck || '',
      freshPoint: (dbRow && dbRow.freshPoint) || '',
      sources: (dbRow && dbRow.sources) || '',
      differentiation: (dbRow && dbRow.differentiation) || '',
      readingMinutes: htmlMeta.readingMinutes || 4,
      palette: htmlMeta.palette || defaultPalette_()
    };

    nextIssues.push(record);
  });

  // 최신 발행일·최신 호수가 맨 앞에 오도록 내림차순 정렬
  nextIssues.sort((a, b) => {
    const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
    if (dateCmp !== 0) return dateCmp;
    return Number(b.number || 0) - Number(a.number || 0);
  });

  const prevSerialized = JSON.stringify(existingIndex ? existingIndex.issues || [] : []);
  const nextSerialized = JSON.stringify(nextIssues);
  const indexSha = treeMap[CONFIG.INDEX_PATH] || null;

  if (isForce || uploadedCount > 0 || !indexSha || prevSerialized !== nextSerialized) {
    const payload = {
      magazineTitle: CONFIG.MAGAZINE_TITLE,
      updatedAt: Utilities.formatDate(new Date(), CONFIG.TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX"),
      issues: nextIssues
    };
    const jsonText = JSON.stringify(payload, null, 2) + '\n';
    const jsonBase64 = Utilities.base64Encode(
      Utilities.newBlob(jsonText, 'application/json', 'issues.json').getBytes()
    );
    putGithubFileBase64_(
      token,
      CONFIG.INDEX_PATH,
      jsonBase64,
      `chore: sync magazine index (${nextIssues.length} issues)`,
      indexSha
    );
    Logger.log(`인덱스 갱신 완료: 총 ${nextIssues.length}호 (신규/수정 업로드 ${uploadedCount}건)`);
  } else {
    Logger.log('변경된 매거진 파일이 없어 커밋을 건너뛰었습니다.');
  }
}

/**
 * 매일 오전 8시 15분(주 실행) 및 오전 9시(예비 확인)에 자동 동기화 트리거를 등록합니다.
 */
function setupDailyTriggers() {
  removeDailyTriggers();

  ScriptApp.newTrigger('syncMagazines')
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .nearMinute(15)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  ScriptApp.newTrigger('syncMagazines')
    .timeBased()
    .everyDays(1)
    .atHour(9)
    .nearMinute(0)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  Logger.log('일일 자동 동기화 트리거(08:15, 09:00 KST)가 등록되었습니다.');
}

/**
 * 등록된 syncMagazines 트리거를 모두 제거합니다.
 */
function removeDailyTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  let removed = 0;
  triggers.forEach((trigger) => {
    if (trigger.getHandlerFunction() === 'syncMagazines') {
      ScriptApp.deleteTrigger(trigger);
      removed += 1;
    }
  });
  Logger.log(`기존 트리거 ${removed}개를 정리했습니다.`);
}

/* ==========================================================================
   내부 헬퍼 함수
   ========================================================================== */

function getGithubToken_() {
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token || !token.trim()) {
    throw new Error(
      '스크립트 속성에 GITHUB_TOKEN이 설정되지 않았습니다. ' +
      '[프로젝트 설정 → 스크립트 속성]에서 GITHUB_TOKEN을 추가해 주세요.'
    );
  }
  return token.trim();
}

function listHtmlFiles_(folder) {
  const results = [];
  const files = folder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    if (f.isTrashed()) continue;
    const name = f.getName();
    const mime = f.getMimeType();
    if (/\.html?$/i.test(name) || mime === 'text/html') {
      results.push(f);
    }
  }
  return results;
}

function parseFilename_(filename, fallbackDate) {
  const m = String(filename || '').match(/^(\d+)_(\d{4}-\d{2}-\d{2})_(.+?)(?:-매거진)?\.html?$/i);
  if (m) {
    const num = m[1].padStart(3, '0');
    return {
      id: num,
      number: num,
      date: m[2],
      shortTitle: m[3].replace(/-/g, ' ').trim()
    };
  }

  const numPrefix = String(filename || '').match(/^(\d+)[_-]?/);
  const fallbackId = numPrefix
    ? numPrefix[1].padStart(3, '0')
    : String(filename || 'issue')
        .replace(/\.html?$/i, '')
        .replace(/[^a-zA-Z0-9가-힣_-]+/g, '-');

  return {
    id: fallbackId,
    number: numPrefix ? numPrefix[1].padStart(3, '0') : fallbackId,
    date: Utilities.formatDate(fallbackDate || new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd'),
    shortTitle: String(filename || '').replace(/\.html?$/i, '').replace(/[-_]+/g, ' ').trim()
  };
}

function readSheetMetadata_(folder) {
  const result = {
    sheetTitle: null,
    rowCount: 0,
    byNumber: {},
    byFilename: {}
  };

  let targetSpreadsheetFile = null;
  const files = folder.getFilesByType(MimeType.GOOGLE_SHEETS);
  while (files.hasNext()) {
    const f = files.next();
    if (f.isTrashed()) continue;
    if (!targetSpreadsheetFile || /매거진|DB/i.test(f.getName())) {
      targetSpreadsheetFile = f;
      if (/매거진.*DB|DB/i.test(f.getName())) break;
    }
  }

  if (!targetSpreadsheetFile) return result;

  const ss = SpreadsheetApp.openById(targetSpreadsheetFile.getId());
  const sheet = ss.getSheetByName(CONFIG.SHEET_TAB_NAME) || ss.getSheets()[0];
  if (!sheet) return result;

  result.sheetTitle = `${targetSpreadsheetFile.getName()} / ${sheet.getName()}`;
  const values = sheet.getDataRange().getDisplayValues();
  if (!values || values.length < 2) return result;

  const headers = values[0].map((h) => String(h || '').trim());
  const colIdx = {
    number: findHeaderIndex_(headers, ['호수', '호']),
    date: findHeaderIndex_(headers, ['발행일', '날짜']),
    field: findHeaderIndex_(headers, ['분야', '카테고리']),
    wisdom: findHeaderIndex_(headers, ['기존 상식', '기존상식']),
    twist: findHeaderIndex_(headers, ['비틀기 아이디어', '비틀기']),
    fresh: findHeaderIndex_(headers, ['신선함 포인트', '신선함']),
    sources: findHeaderIndex_(headers, ['선행 사례 및 출처', '출처']),
    diff: findHeaderIndex_(headers, ['차별성']),
    link: findHeaderIndex_(headers, ['매거진 링크', '링크', '파일명'])
  };

  for (let r = 1; r < values.length; r += 1) {
    const row = values[r];
    const rawNum = colIdx.number >= 0 ? String(row[colIdx.number] || '').trim() : '';
    const rawLink = colIdx.link >= 0 ? String(row[colIdx.link] || '').trim() : '';
    if (!rawNum && !rawLink) continue;

    const normalizedNum = rawNum ? rawNum.replace(/[^0-9]/g, '').padStart(3, '0') : '';
    const entry = {
      number: normalizedNum,
      date: colIdx.date >= 0 ? normalizeDateStr_(row[colIdx.date]) : '',
      fieldRaw: colIdx.field >= 0 ? String(row[colIdx.field] || '').trim() : '',
      conventionalWisdom: colIdx.wisdom >= 0 ? String(row[colIdx.wisdom] || '').trim() : '',
      twistIdea: colIdx.twist >= 0 ? String(row[colIdx.twist] || '').trim() : '',
      freshPoint: colIdx.fresh >= 0 ? String(row[colIdx.fresh] || '').trim() : '',
      sources: colIdx.sources >= 0 ? String(row[colIdx.sources] || '').trim() : '',
      differentiation: colIdx.diff >= 0 ? String(row[colIdx.diff] || '').trim() : '',
      filename: rawLink
    };

    result.rowCount += 1;
    if (normalizedNum) result.byNumber[normalizedNum] = entry;
    if (rawLink) result.byFilename[rawLink] = entry;
  }

  return result;
}

function findHeaderIndex_(headers, candidates) {
  for (let i = 0; i < candidates.length; i += 1) {
    const target = candidates[i];
    const exact = headers.indexOf(target);
    if (exact >= 0) return exact;
  }
  for (let i = 0; i < headers.length; i += 1) {
    const h = headers[i];
    for (let j = 0; j < candidates.length; j += 1) {
      if (h.indexOf(candidates[j]) !== -1) return i;
    }
  }
  return -1;
}

function normalizeDateStr_(val) {
  const s = String(val || '').trim();
  const m = s.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (!m) return s;
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

function splitFields_(fieldRaw) {
  if (!fieldRaw) return [];
  return String(fieldRaw)
    .split(/[·,/|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function extractHtmlMetadata_(htmlText, filename) {
  // 수 MB짜리 Base64 이미지 데이터를 먼저 제거해 정규식 파싱 속도를 보장합니다.
  const lightweight = String(htmlText || '').replace(/data:image\/[^"')\s>]+/gi, '');

  const styleMatch = lightweight.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
  const styleText = styleMatch ? styleMatch[1] : '';

  const palette = {
    paper: extractCssVar_(styleText, '--paper') || '#F5F3EE',
    ink: extractCssVar_(styleText, '--ink') || '#18181B',
    ink2: extractCssVar_(styleText, '--ink2') || '#4A4A52',
    mute: extractCssVar_(styleText, '--mute') || '#71717A',
    accent: extractCssVar_(styleText, '--accent') || '#3730A3',
    accent2: extractCssVar_(styleText, '--accent-2') || '#E11D48',
    bandBg: extractCssVar_(styleText, '--band-bg') || '#1B1A1F',
    bandInk: extractCssVar_(styleText, '--band-ink') || '#F4F4F5'
  };

  const h1Match = lightweight.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const titleMatch = lightweight.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const deckMatch = lightweight.match(/<p[^>]*class=["'][^"']*\bdeck\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);
  const pullQuoteMatch = lightweight.match(/<blockquote[^>]*class=["'][^"']*\bpull-quote\b[^"']*["'][^>]*>([\s\S]*?)<\/blockquote>/i);
  const oldColMatch = lightweight.match(/class=["'][^"']*\bcontrast-col\b[^"']*\bold\b[^"']*["'][^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);
  const newColMatch = lightweight.match(/class=["'][^"']*\bcontrast-col\b[^"']*\bnew\b[^"']*["'][^>]*>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i);

  const sections = [];
  const h2Regex = /<h2[^>]*>([\s\S]*?)<\/h2>/gi;
  let h2Match;
  while ((h2Match = h2Regex.exec(lightweight)) !== null && sections.length < 4) {
    const headingText = stripTags_(h2Match[1]);
    if (headingText && !/^(참고\s*출처|출처|sources?)$/i.test(headingText)) {
      sections.push(headingText);
    }
  }

  const rawTitle = stripTags_(h1Match ? h1Match[1] : (titleMatch ? titleMatch[1] : ''));
  const parsedName = parseFilename_(filename, new Date());

  // 본문 가독 시간 추산 (style, script, svg 제외 후 분당 약 500자 기준)
  const bodyOnly = lightweight
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
  const plainBody = stripTags_(bodyOnly);
  const readingMinutes = Math.max(2, Math.round(plainBody.length / 500));

  return {
    title: rawTitle || parsedName.shortTitle,
    shortTitle: parsedName.shortTitle,
    deck: stripTags_(deckMatch ? deckMatch[1] : ''),
    pullQuote: stripTags_(pullQuoteMatch ? pullQuoteMatch[1] : ''),
    sections: sections,
    conventionalWisdom: stripTags_(oldColMatch ? oldColMatch[1] : ''),
    twistIdea: stripTags_(newColMatch ? newColMatch[1] : ''),
    readingMinutes: readingMinutes,
    palette: palette
  };
}

/**
 * 대용량 HTML 문자열에서 정규식 역추적 없이 indexOf로 hero-figure의 대표 이미지를 추출합니다.
 */
function extractCoverImage_(htmlText) {
  if (!htmlText) return null;
  let startIdx = htmlText.indexOf('hero-figure');
  if (startIdx < 0) startIdx = 0;

  let dataIdx = htmlText.indexOf('data:image/', startIdx);
  if (dataIdx < 0 && startIdx > 0) {
    dataIdx = htmlText.indexOf('data:image/');
  }
  if (dataIdx < 0) return null;

  const base64Marker = ';base64,';
  const markerIdx = htmlText.indexOf(base64Marker, dataIdx);
  if (markerIdx < 0 || markerIdx - dataIdx > 60) return null;

  const mimeSub = htmlText.slice(dataIdx + 'data:image/'.length, markerIdx).toLowerCase();
  let ext = null;
  if (mimeSub === 'jpeg' || mimeSub === 'jpg') ext = 'jpg';
  else if (mimeSub === 'png') ext = 'png';
  else if (mimeSub === 'webp') ext = 'webp';
  else return null;

  const payloadStart = markerIdx + base64Marker.length;
  const quoteDouble = htmlText.indexOf('"', payloadStart);
  const quoteSingle = htmlText.indexOf("'", payloadStart);
  let payloadEnd = -1;
  if (quoteDouble >= 0 && quoteSingle >= 0) {
    payloadEnd = Math.min(quoteDouble, quoteSingle);
  } else {
    payloadEnd = Math.max(quoteDouble, quoteSingle);
  }
  if (payloadEnd < 0 || payloadEnd <= payloadStart) return null;

  const base64Clean = htmlText.slice(payloadStart, payloadEnd).replace(/\s+/g, '');
  if (!base64Clean || base64Clean.length < 100) return null;

  return { ext: ext, base64: base64Clean };
}

function extractCssVar_(cssText, varName) {
  if (!cssText) return '';
  const escaped = varName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`${escaped}\\s*:\\s*([^;}\\n]+)`, 'i');
  const m = cssText.match(re);
  return m ? m[1].trim() : '';
}

function stripTags_(htmlSnippet) {
  return decodeEntities_(String(htmlSnippet || '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function decodeEntities_(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)));
}

function defaultPalette_() {
  return {
    paper: '#F5F3EE',
    ink: '#18181B',
    ink2: '#4A4A52',
    mute: '#71717A',
    accent: '#3730A3',
    accent2: '#E11D48',
    bandBg: '#1B1A1F',
    bandInk: '#F4F4F5'
  };
}

function getRepoTreeMap_(token) {
  const path = `/repos/${CONFIG.GITHUB_OWNER}/${CONFIG.GITHUB_REPO}/git/trees/${encodeURIComponent(CONFIG.GITHUB_BRANCH)}?recursive=1`;
  const res = githubRequest_('GET', path, token, null, true);
  const map = {};

  if (res.status === 404 || res.status === 409) {
    return map;
  }
  if (res.status !== 200) {
    throw new Error(`GitHub 트리 조회 실패 (HTTP ${res.status}): ${res.text}`);
  }

  const data = JSON.parse(res.text);
  if (data.truncated || !Array.isArray(data.tree)) {
    throw new Error('GitHub 저장소의 전체 파일 목록을 확인할 수 없습니다.');
  }
  data.tree.forEach((item) => {
    if (item.type === 'blob' && item.path && item.sha) {
      map[item.path] = item.sha;
    }
  });
  return map;
}

function fetchExistingIndex_(token, indexSha) {
  const path = `/repos/${CONFIG.GITHUB_OWNER}/${CONFIG.GITHUB_REPO}/contents/${CONFIG.INDEX_PATH}?ref=${encodeURIComponent(CONFIG.GITHUB_BRANCH)}`;
  const res = githubRequest_('GET', path, token, null, true, {
    Accept: 'application/vnd.github.raw+json'
  });

  // 첫 발행과 일시적인 읽기 실패를 구분해 부분 업로드를 방지한다.
  if (res.status === 404 && !indexSha) return null;
  if (res.status !== 200 || !indexSha) {
    throw new Error(`기존 인덱스와 저장소 목록을 확인해 주세요 (HTTP ${res.status}).`);
  }
  const data = JSON.parse(res.text);
  if (!data || !Array.isArray(data.issues)) {
    throw new Error('기존 인덱스의 issues 목록을 확인해 주세요.');
  }
  const ids = new Set();
  data.issues.forEach((item) => {
    if (!item || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id) ||
        (item.fields != null && !Array.isArray(item.fields))) {
      throw new Error('기존 인덱스의 호수와 분야 정보를 확인해 주세요.');
    }
    ids.add(item.id);
  });
  return data;
}

function putGithubFileBase64_(token, repoPath, base64Content, commitMessage, existingSha) {
  const encodedPath = repoPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const path = `/repos/${CONFIG.GITHUB_OWNER}/${CONFIG.GITHUB_REPO}/contents/${encodedPath}`;

  const body = {
    message: commitMessage,
    content: base64Content,
    branch: CONFIG.GITHUB_BRANCH
  };
  if (existingSha) {
    body.sha = existingSha;
  }

  const res = githubRequest_('PUT', path, token, body, false);
  if (res.status !== 200 && res.status !== 201) {
    throw new Error(`GitHub 파일 업로드 실패 [${repoPath}] (HTTP ${res.status}): ${res.text}`);
  }
  return JSON.parse(res.text);
}

function githubRequest_(method, apiPath, token, bodyObj, allowNotFound, extraHeaders) {
  const url = `https://api.github.com${apiPath}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };

  if (extraHeaders) {
    Object.keys(extraHeaders).forEach((k) => {
      headers[k] = extraHeaders[k];
    });
  }

  const options = {
    method: method,
    headers: headers,
    muteHttpExceptions: true
  };

  if (bodyObj !== null && bodyObj !== undefined) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(bodyObj);
  }

  const response = UrlFetchApp.fetch(url, options);
  const status = response.getResponseCode();
  const text = response.getContentText('UTF-8');

  if (!allowNotFound && status >= 400) {
    throw new Error(`GitHub API 오류 (${method} ${apiPath} -> HTTP ${status}): ${text}`);
  }

  return { status: status, text: text };
}
