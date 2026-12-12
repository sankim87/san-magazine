(() => {
  'use strict';

  const STORAGE_KEY = 'san_mag_prefs_v1';
  const FONT_STEPS = [0.85, 0.92, 1, 1.08, 1.16, 1.25];
  const VALID_WIDTHS = ['compact', 'standard', 'wide'];
  const VALID_VIEWS = ['magazine', 'index'];

  const DEFAULT_PREFS = {
    fontScaleDesktop: 1,
    fontScaleMobile: 1,
    pcWidth: 'standard',
    enhanced: true,
    portalTheme: 'light',
    archiveView: 'magazine',
    readIds: [],
    bookmarkIds: []
  };

  const state = {
    issues: [],
    indexStatus: 'loading',
    updatedAt: null,
    overrideCss: '',
    prefs: loadPrefs(),
    filterStatus: 'all',
    filterCategory: 'all',
    searchQuery: '',
    searchOpen: false,
    currentIssueId: null,
    frameCleanup: null,
    deferredInstallPrompt: null,
    toastTimer: null
  };

  const dom = {
    portalView: document.getElementById('portalView'),
    readerView: document.getElementById('readerView'),
    todayDateText: document.getElementById('todayDateText'),
    volIssueText: document.getElementById('volIssueText'),
    mobileVolBadge: document.getElementById('mobileVolBadge'),
    installAppBtn: document.getElementById('installAppBtn'),
    mobileInstallAppBtn: document.getElementById('mobileInstallAppBtn'),
    searchToggleBtn: document.getElementById('searchToggleBtn'),
    mobileSearchToggleBtn: document.getElementById('mobileSearchToggleBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeToggleLabel: document.getElementById('themeToggleLabel'),
    mobileThemeToggleBtn: document.getElementById('mobileThemeToggleBtn'),
    mobileThemeIcon: document.getElementById('mobileThemeIcon'),
    installModal: document.getElementById('installModal'),
    installBackdrop: document.getElementById('installBackdrop'),
    closeInstallModalBtn: document.getElementById('closeInstallModalBtn'),
    confirmInstallModalBtn: document.getElementById('confirmInstallModalBtn'),
    installGuideBody: document.getElementById('installGuideBody'),
    copySiteUrlBtn: document.getElementById('copySiteUrlBtn'),
    searchDrawer: document.getElementById('searchDrawer'),
    searchInput: document.getElementById('searchInput'),
    searchCountMeta: document.getElementById('searchCountMeta'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    closeSearchBtn: document.getElementById('closeSearchBtn'),
    statusTabs: Array.from(document.querySelectorAll('.dept-tab')),
    categoryChips: document.getElementById('categoryChips'),
    heroSection: document.getElementById('heroSection'),
    quoteBand: document.getElementById('quoteBand'),
    archiveSection: document.getElementById('archiveSection'),
    archiveKicker: document.getElementById('archiveKicker'),
    archiveHeading: document.getElementById('archiveHeading'),
    archiveCount: document.getElementById('archiveCount'),
    viewBtns: Array.from(document.querySelectorAll('.view-btn')),
    archiveGrid: document.getElementById('archiveGrid'),
    noResultsState: document.getElementById('noResultsState'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    emptyState: document.getElementById('emptyState'),
    indexState: document.getElementById('indexState'),
    indexMessage: document.getElementById('indexMessage'),
    indexHint: document.getElementById('indexHint'),
    retryIndexBtn: document.getElementById('retryIndexBtn'),
    colophonIssueCount: document.getElementById('colophonIssueCount'),
    colophonUpdated: document.getElementById('colophonUpdated'),
    colophonLatestBtn: document.getElementById('colophonLatestBtn'),
    readProgress: document.getElementById('readProgress'),
    backToPortalBtn: document.getElementById('backToPortalBtn'),
    issueSelect: document.getElementById('issueSelect'),
    fontDownBtn: document.getElementById('fontDownBtn'),
    fontResetBtn: document.getElementById('fontResetBtn'),
    fontUpBtn: document.getElementById('fontUpBtn'),
    widthBtns: Array.from(document.querySelectorAll('.width-btn')),
    originalToggleBtn: document.getElementById('originalToggleBtn'),
    readerBookmarkBtn: document.getElementById('readerBookmarkBtn'),
    shareIssueBtn: document.getElementById('shareIssueBtn'),
    mobileReaderMenuBtn: document.getElementById('mobileReaderMenuBtn'),
    mobileReaderBookmarkBtn: document.getElementById('mobileReaderBookmarkBtn'),
    mobileReaderSheet: document.getElementById('mobileReaderSheet'),
    mobileFontDownBtn: document.getElementById('mobileFontDownBtn'),
    mobileFontResetBtn: document.getElementById('mobileFontResetBtn'),
    mobileFontUpBtn: document.getElementById('mobileFontUpBtn'),
    mobileEnhancedModeBtn: document.getElementById('mobileEnhancedModeBtn'),
    mobileOriginalModeBtn: document.getElementById('mobileOriginalModeBtn'),
    mobileShareBtn: document.getElementById('mobileShareBtn'),
    readerStage: document.getElementById('readerStage'),
    readerLoading: document.getElementById('readerLoading'),
    readerError: document.getElementById('readerError'),
    readerErrorDetail: document.getElementById('readerErrorDetail'),
    errorBackBtn: document.getElementById('errorBackBtn'),
    issueFrame: document.getElementById('issueFrame'),
    prevIssueBtn: document.getElementById('prevIssueBtn'),
    prevIssueTitle: document.getElementById('prevIssueTitle'),
    footerPortalBtn: document.getElementById('footerPortalBtn'),
    nextIssueBtn: document.getElementById('nextIssueBtn'),
    nextIssueTitle: document.getElementById('nextIssueTitle'),
    toast: document.getElementById('toast')
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const parsed = JSON.parse(raw);
      const legacyScale = FONT_STEPS.includes(parsed.fontScale) ? parsed.fontScale : 1;
      return {
        fontScaleDesktop: FONT_STEPS.includes(parsed.fontScaleDesktop) ? parsed.fontScaleDesktop : legacyScale,
        fontScaleMobile: FONT_STEPS.includes(parsed.fontScaleMobile) ? parsed.fontScaleMobile : legacyScale,
        pcWidth: VALID_WIDTHS.includes(parsed.pcWidth) ? parsed.pcWidth : 'standard',
        enhanced: typeof parsed.enhanced === 'boolean' ? parsed.enhanced : true,
        portalTheme: parsed.portalTheme === 'dark' ? 'dark' : 'light',
        archiveView: VALID_VIEWS.includes(parsed.archiveView) ? parsed.archiveView : 'magazine',
        readIds: Array.isArray(parsed.readIds) ? parsed.readIds : [],
        bookmarkIds: Array.isArray(parsed.bookmarkIds) ? parsed.bookmarkIds : []
      };
    } catch (_err) {
      return { ...DEFAULT_PREFS };
    }
  }

  function isMobileViewport() {
    return Boolean(window.matchMedia && window.matchMedia('(max-width: 767px)').matches);
  }

  function getActiveFontScale() {
    return isMobileViewport() ? state.prefs.fontScaleMobile : state.prefs.fontScaleDesktop;
  }

  function setActiveFontScale(val) {
    if (isMobileViewport()) {
      state.prefs.fontScaleMobile = val;
    } else {
      state.prefs.fontScaleDesktop = val;
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.prefs));
    } catch (_err) {
      // Ignore storage quota / private mode failures
    }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function preventKoreanOrphan(text) {
    const str = String(text == null ? '' : text);
    if (!str) return '';
    const m = str.match(/^([\s\S]*\S)[ \t]+(\S+)\s*$/);
    if (!m) return str;
    const before = m[1];
    const lastWord = m[2];
    if (/https?:\/\/|www\./i.test(lastWord)) return str;
    const prevMatch = before.match(/(\S+)$/);
    const prevWord = prevMatch ? prevMatch[1] : '';
    if (lastWord.length <= 8 && prevWord.length <= 10) {
      return `${before}\u00A0${lastWord}`;
    }
    return str;
  }

  function applyOrphanGuardToDocument(doc) {
    if (!doc || !doc.documentElement || doc.documentElement.dataset.sanOrphanGuarded === '1') {
      return;
    }
    doc.documentElement.dataset.sanOrphanGuarded = '1';

    const targets = doc.querySelectorAll('h1, h2, h3, p, blockquote, figcaption');
    for (const el of targets) {
      if (el.closest('.sources-list')) continue;
      const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
      let lastTextNode = null;
      let node;
      while ((node = walker.nextNode())) {
        if (!node.nodeValue || !node.nodeValue.trim()) continue;
        const parentTag = node.parentElement && node.parentElement.tagName;
        if (parentTag === 'SCRIPT' || parentTag === 'STYLE' || parentTag === 'CODE') continue;
        if (parentTag === 'A' && /https?:\/\/|www\./i.test(node.nodeValue)) continue;
        lastTextNode = node;
      }
      if (lastTextNode) {
        lastTextNode.nodeValue = preventKoreanOrphan(lastTextNode.nodeValue);
      }
    }
  }

  function sanitizeCssColor(value, fallback) {
    const str = String(value || '').trim();
    if (/^(#[0-9a-fA-F]{3,8}|rgb\([0-9.,\s%]+\)|rgba\([0-9.,\s%]+\)|hsl\([0-9.,\s%]+\)|hsla\([0-9.,\s%]+\))$/.test(str)) {
      return str;
    }
    return fallback;
  }

  function formatKoreanToday() {
    try {
      return new Intl.DateTimeFormat('ko-KR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        weekday: 'short'
      }).format(new Date());
    } catch (_err) {
      const d = new Date();
      return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
    }
  }

  function showToast(message) {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      dom.toast.hidden = true;
    }, 2200);
  }

  function applyPortalTheme() {
    const isDark = state.prefs.portalTheme === 'dark';
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    if (dom.themeToggleLabel) {
      dom.themeToggleLabel.textContent = isDark ? '주간 판' : '야간 판';
    }
    if (dom.mobileThemeIcon) {
      dom.mobileThemeIcon.textContent = isDark ? '☀' : '◐';
    }
  }

  function isBookmarked(id) {
    return state.prefs.bookmarkIds.includes(id);
  }

  function isRead(id) {
    return state.prefs.readIds.includes(id);
  }

  function toggleBookmark(id) {
    const idx = state.prefs.bookmarkIds.indexOf(id);
    let saved = false;
    if (idx === -1) {
      state.prefs.bookmarkIds.push(id);
      saved = true;
    } else {
      state.prefs.bookmarkIds.splice(idx, 1);
      saved = false;
    }
    savePrefs();
    updateReaderControls();
    renderPortal();
    showToast(saved ? '북마크에 저장했습니다.' : '북마크를 해제했습니다.');
  }

  function markAsRead(id) {
    if (!id || state.prefs.readIds.includes(id)) return;
    state.prefs.readIds.push(id);
    savePrefs();
  }

  function getRouteIssueId() {
    const params = new URLSearchParams(window.location.search);
    const queryIssue = params.get('issue');
    if (queryIssue) return queryIssue.trim();
    const hashMatch = window.location.hash.match(/^#issue\/(.+)$/);
    if (hashMatch) return decodeURIComponent(hashMatch[1]).trim();
    return null;
  }

  function navigateToPortal(replace) {
    const url = new URL(window.location.href);
    url.searchParams.delete('issue');
    url.hash = '';
    if (replace) {
      history.replaceState({ view: 'portal' }, '', url.toString());
    } else {
      history.pushState({ view: 'portal' }, '', url.toString());
    }
    showPortalView();
  }

  function navigateToIssue(id, replace) {
    const url = new URL(window.location.href);
    url.searchParams.set('issue', id);
    url.hash = '';
    if (replace) {
      history.replaceState({ view: 'reader', issueId: id }, '', url.toString());
    } else {
      history.pushState({ view: 'reader', issueId: id }, '', url.toString());
    }
    openIssue(id);
  }

  function cleanupFrameObservers() {
    if (typeof state.frameCleanup === 'function') {
      state.frameCleanup();
      state.frameCleanup = null;
    }
  }

  function showPortalView() {
    cleanupFrameObservers();
    state.currentIssueId = null;
    dom.readerView.hidden = true;
    dom.portalView.hidden = false;
    dom.issueFrame.removeAttribute('src');
    document.title = '상식 비틀기 매거진';
    renderPortal();
    window.scrollTo(0, 0);
  }

  function extractCategories() {
    const counts = new Map();
    for (const issue of state.issues) {
      const fields = Array.isArray(issue.fields) ? issue.fields : [];
      for (const f of fields) {
        const label = String(f || '').trim();
        if (!label) continue;
        counts.set(label, (counts.get(label) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
      .map(([name, count]) => ({ name, count }));
  }

  function getFilteredIssues() {
    const q = state.searchQuery.trim().toLowerCase();
    return state.issues.filter((issue) => {
      if (state.filterStatus === 'unread' && isRead(issue.id)) return false;
      if (state.filterStatus === 'bookmarked' && !isBookmarked(issue.id)) return false;
      if (state.filterCategory !== 'all') {
        const fields = Array.isArray(issue.fields) ? issue.fields : [];
        if (!fields.includes(state.filterCategory)) return false;
      }
      if (q) {
        const haystack = [
          issue.number,
          issue.date,
          issue.title,
          issue.shortTitle,
          issue.deck,
          issue.pullQuote,
          issue.fieldRaw,
          issue.conventionalWisdom,
          issue.twistIdea,
          issue.freshPoint
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }

  function renderCategoryChips() {
    const categories = extractCategories();
    if (!categories.length) {
      dom.categoryChips.innerHTML = '';
      return;
    }
    const buttons = [
      `<button type="button" class="dept-chip${state.filterCategory === 'all' ? ' is-active' : ''}" data-category="all">모든 분야</button>`
    ];
    for (const cat of categories) {
      const active = state.filterCategory === cat.name ? ' is-active' : '';
      buttons.push(
        `<button type="button" class="dept-chip${active}" data-category="${escapeHtml(cat.name)}">${escapeHtml(cat.name)} (${cat.count})</button>`
      );
    }
    dom.categoryChips.innerHTML = buttons.join('');
  }

  function buildTypoPosterHtml(issue) {
    const p = issue.palette || {};
    const bandBg = sanitizeCssColor(p.bandBg, '#1B1A26');
    const bandInk = sanitizeCssColor(p.bandInk, '#F4F3F8');
    const accent = sanitizeCssColor(p.accent2 || p.accent, '#E11D48');
    const numDisplay = String(issue.number || issue.id || '01').padStart(2, '0');
    const shortLabel = issue.shortTitle || issue.title || '상식 비틀기';

    return `
      <div class="typo-poster" style="--poster-bg:${bandBg}; --poster-ink:${bandInk}; --poster-accent:${accent};">
        <div class="typo-poster-top">
          <span>ISSUE ${escapeHtml(issue.number || issue.id)}</span>
          <span>${escapeHtml(issue.date || '')}</span>
        </div>
        <div class="typo-poster-num">${escapeHtml(numDisplay)}</div>
        <h3 class="typo-poster-title">${escapeHtml(shortLabel)}</h3>
      </div>
    `;
  }

  function renderCoverMediaHtml(issue, loadingMode) {
    const coverPath = issue.cover ? './' + String(issue.cover).replace(/^\.?\//, '') : '';
    if (!coverPath) {
      return buildTypoPosterHtml(issue);
    }
    const altText = escapeHtml(issue.shortTitle || issue.title || '매거진 커버 일러스트');
    return `<img class="cover-img js-cover-img" src="${escapeHtml(coverPath)}" alt="${altText}" loading="${loadingMode}" data-issue-id="${escapeHtml(issue.id)}">`;
  }

  function renderHero(latestIssue) {
    const p = latestIssue.palette || {};
    const paper = sanitizeCssColor(p.paper, '#F2F1F6');
    const accent = sanitizeCssColor(p.accent, '#3730A3');
    const bandBg = sanitizeCssColor(p.bandBg, '#1B1A26');

    const saved = isBookmarked(latestIssue.id);
    const read = isRead(latestIssue.id);
    const fieldLabel = latestIssue.fieldRaw || (latestIssue.fields || []).join(' · ');
    const wisdom = latestIssue.conventionalWisdom || '';
    const twist = latestIssue.twistIdea || latestIssue.deck || '';

    dom.heroSection.innerHTML = `
      <article class="cover-spread" style="--issue-paper:${paper}; --issue-accent:${accent}; --issue-band-bg:${bandBg};">
        <div class="cover-plate-wrap">
          <div class="cover-mat" data-open-id="${escapeHtml(latestIssue.id)}">
            <div class="cover-media-frame">
              ${renderCoverMediaHtml(latestIssue, 'eager')}
            </div>
          </div>
          <div class="cover-caption-row">
            <span class="mono-meta">COVER PLATE · ISSUE NO. ${escapeHtml(latestIssue.number || latestIssue.id)}</span>
            <span class="mono-meta">${escapeHtml(latestIssue.date || '')}</span>
          </div>
        </div>

        <div class="cover-lead">
          <div class="cover-kicker-row">
            <span class="cover-badge">COVER STORY</span>
            ${fieldLabel ? `<span class="cover-field">${escapeHtml(fieldLabel)}</span>` : ''}
            ${read ? '<span class="mono-meta">· 완독</span>' : ''}
          </div>

          <h2 class="cover-headline" data-open-id="${escapeHtml(latestIssue.id)}">${escapeHtml(preventKoreanOrphan(latestIssue.title || latestIssue.shortTitle))}</h2>
          ${latestIssue.deck ? `<p class="cover-deck">${escapeHtml(preventKoreanOrphan(latestIssue.deck))}</p>` : ''}

          ${(wisdom || twist) ? `
            <div class="editorial-contrast">
              ${wisdom ? `
                <div class="contrast-entry">
                  <span class="contrast-tag">CONVENTIONAL · 기존 상식</span>
                  <p>${escapeHtml(preventKoreanOrphan(wisdom))}</p>
                </div>
              ` : ''}
              ${twist ? `
                <div class="contrast-entry is-twist">
                  <span class="contrast-tag">TWIST · 상식 비틀기</span>
                  <p>${escapeHtml(preventKoreanOrphan(twist))}</p>
                </div>
              ` : ''}
            </div>
          ` : ''}

          <div class="cover-actions-row">
            <div class="cover-meta-line">
              <span class="mono-meta">NO. ${escapeHtml(latestIssue.number || latestIssue.id)}</span>
              <span class="meta-dot" aria-hidden="true">·</span>
              <span class="mono-meta">약 ${Number(latestIssue.readingMinutes) || 4}분 읽기</span>
            </div>

            <div class="cover-cta-group">
              <button type="button" class="editorial-ghost-btn${saved ? ' is-saved' : ''}" data-bookmark-id="${escapeHtml(latestIssue.id)}">
                <span>${saved ? '★ 저장됨' : '☆ 저장'}</span>
              </button>
              <button type="button" class="editorial-cta-btn" data-open-id="${escapeHtml(latestIssue.id)}">
                <span>기사 전문 읽기</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function renderQuoteBand(latestIssue) {
    const quote = latestIssue.pullQuote || latestIssue.freshPoint || latestIssue.twistIdea || '';
    if (!quote) {
      dom.quoteBand.hidden = true;
      dom.quoteBand.innerHTML = '';
      return;
    }

    const p = latestIssue.palette || {};
    const bandBg = sanitizeCssColor(p.bandBg, '#1B1A26');
    const bandInk = sanitizeCssColor(p.bandInk, '#F4F3F8');
    const bandAccent = sanitizeCssColor(p.accent2 || p.accent, '#E11D48');
    const refTitle = latestIssue.shortTitle || latestIssue.title || '';

    dom.quoteBand.style.setProperty('--band-bg', bandBg);
    dom.quoteBand.style.setProperty('--band-ink', bandInk);
    dom.quoteBand.style.setProperty('--band-accent', bandAccent);

    dom.quoteBand.innerHTML = `
      <div class="quote-band-inner">
        <span class="quote-mark" aria-hidden="true">“</span>
        <blockquote class="quote-text">${escapeHtml(preventKoreanOrphan(quote))}</blockquote>
        <div class="quote-attribution">— NO. ${escapeHtml(latestIssue.number || latestIssue.id)} 「${escapeHtml(refTitle)}」 중에서</div>
        <button type="button" class="quote-link-btn" data-open-id="${escapeHtml(latestIssue.id)}">이 호수 펼치기 →</button>
      </div>
    `;
    dom.quoteBand.hidden = false;
  }

  function renderMagazineEntry(issue) {
    const p = issue.palette || {};
    const paper = sanitizeCssColor(p.paper, '#EFECE4');
    const accent = sanitizeCssColor(p.accent, '#3730A3');
    const bandBg = sanitizeCssColor(p.bandBg, '#1B1A26');
    const saved = isBookmarked(issue.id);
    const read = isRead(issue.id);
    const fieldLabel = issue.fieldRaw || (issue.fields || []).join(' · ');
    const summary = issue.deck || issue.twistIdea || issue.freshPoint || '';

    return `
      <article class="mag-entry" style="--entry-paper:${paper}; --entry-accent:${accent}; --issue-band-bg:${bandBg};">
        <div class="mag-entry-plate" data-open-id="${escapeHtml(issue.id)}">
          ${renderCoverMediaHtml(issue, 'lazy').replace('class="cover-img js-cover-img"', 'class="mag-entry-img js-cover-img"')}
        </div>

        <div class="mag-entry-meta">
          <span class="mag-entry-folio"><strong>NO. ${escapeHtml(issue.number || issue.id)}</strong> · ${escapeHtml(issue.date || '')}</span>
          ${read ? '<span class="read-status-dot">● 완독</span>' : ''}
        </div>

        ${fieldLabel ? `<div class="mag-entry-field">${escapeHtml(fieldLabel)}</div>` : ''}

        <h3 class="mag-entry-title" data-open-id="${escapeHtml(issue.id)}">${escapeHtml(preventKoreanOrphan(issue.title || issue.shortTitle))}</h3>
        ${summary ? `<p class="mag-entry-deck">${escapeHtml(preventKoreanOrphan(summary))}</p>` : ''}

        <div class="mag-entry-foot">
          <div class="entry-foot-left">
            <span class="mono-meta">약 ${Number(issue.readingMinutes) || 4}분</span>
          </div>
          <button type="button" class="bookmark-inline-btn${saved ? ' is-saved' : ''}" data-bookmark-id="${escapeHtml(issue.id)}" aria-label="북마크 토글" title="북마크">
            ${saved ? '★' : '☆'}
          </button>
        </div>
      </article>
    `;
  }

  function renderIndexRow(issue) {
    const p = issue.palette || {};
    const accent = sanitizeCssColor(p.accent, '#3730A3');
    const saved = isBookmarked(issue.id);
    const read = isRead(issue.id);
    const fieldLabel = issue.fieldRaw || (issue.fields || []).join(' · ');
    const subLine = issue.twistIdea || issue.deck || '';

    return `
      <article class="index-row" style="--entry-accent:${accent};">
        <span class="index-no">NO. ${escapeHtml(issue.number || issue.id)}</span>
        <span class="index-date">${escapeHtml(issue.date || '')}</span>
        <div class="index-main" data-open-id="${escapeHtml(issue.id)}">
          <h3 class="index-title">${escapeHtml(preventKoreanOrphan(issue.title || issue.shortTitle))}${read ? ' <span class="read-status-dot">· 완독</span>' : ''}</h3>
          ${subLine ? `<p class="index-sub">${escapeHtml(preventKoreanOrphan(subLine))}</p>` : ''}
        </div>
        <span class="index-field">${escapeHtml(fieldLabel)}</span>
        <span class="index-time">${Number(issue.readingMinutes) || 4} MIN</span>
        <button type="button" class="bookmark-inline-btn${saved ? ' is-saved' : ''}" data-bookmark-id="${escapeHtml(issue.id)}" aria-label="북마크 토글" title="북마크">
          ${saved ? '★' : '☆'}
        </button>
      </article>
    `;
  }

  function bindCoverFallbacks(container) {
    const imgs = container.querySelectorAll('.js-cover-img');
    for (const img of imgs) {
      img.addEventListener('error', () => {
        const id = img.dataset.issueId;
        const issue = state.issues.find((item) => item.id === id);
        if (!issue || !img.parentElement) return;
        img.parentElement.innerHTML = buildTypoPosterHtml(issue);
      }, { once: true });
    }
  }

  function renderPortal() {
    const total = state.issues.length;
    if (dom.todayDateText) dom.todayDateText.textContent = formatKoreanToday();

    if (total > 0) {
      const latest = state.issues[0];
      dom.volIssueText.textContent = `VOL. 01 · NO. ${latest.number || latest.id}`;
      if (dom.mobileVolBadge) dom.mobileVolBadge.textContent = `NO. ${latest.number || latest.id}`;
      dom.colophonIssueCount.textContent = `총 ${total}호`;
      dom.colophonLatestBtn.hidden = false;
      dom.colophonLatestBtn.dataset.openId = latest.id;
    } else {
      dom.volIssueText.textContent = 'VOL. 01 · ARCHIVE';
      if (dom.mobileVolBadge) dom.mobileVolBadge.textContent = 'ARCHIVE';
      dom.colophonIssueCount.textContent = state.indexStatus === 'ready' ? '0호' : '-';
      dom.colophonLatestBtn.hidden = true;
    }

    dom.colophonUpdated.textContent = state.updatedAt ? state.updatedAt.slice(0, 10) : '-';

    for (const btn of dom.viewBtns) {
      btn.classList.toggle('is-active', btn.dataset.view === state.prefs.archiveView);
    }

    renderCategoryChips();

    if (total === 0) {
      dom.heroSection.hidden = true;
      dom.quoteBand.hidden = true;
      dom.archiveSection.hidden = true;
      dom.noResultsState.hidden = true;
      dom.emptyState.hidden = state.indexStatus !== 'ready';
      dom.indexState.hidden = state.indexStatus === 'ready';
      const failed = state.indexStatus === 'error';
      dom.indexMessage.textContent = failed ? '목록을 불러오지 못했습니다' : '발행 목록을 불러오는 중입니다';
      dom.indexHint.hidden = !failed;
      dom.retryIndexBtn.hidden = !failed;
      return;
    }

    dom.emptyState.hidden = true;
    dom.indexState.hidden = true;

    const isDefaultFilter =
      state.filterStatus === 'all' &&
      state.filterCategory === 'all' &&
      !state.searchQuery.trim();

    const filtered = getFilteredIssues();
    if (state.searchQuery.trim()) {
      dom.searchCountMeta.textContent = `${filtered.length}건`;
      dom.searchCountMeta.hidden = false;
    } else {
      dom.searchCountMeta.hidden = true;
    }

    const isIndexView = state.prefs.archiveView === 'index';
    dom.archiveGrid.classList.toggle('is-index-view', isIndexView);

    const renderItem = isIndexView ? renderIndexRow : renderMagazineEntry;

    if (isDefaultFilter) {
      const latest = state.issues[0];
      renderHero(latest);
      dom.heroSection.hidden = false;
      bindCoverFallbacks(dom.heroSection);

      renderQuoteBand(latest);

      const archiveList = state.issues.length > 1 ? state.issues.slice(1) : state.issues;
      dom.archiveKicker.textContent = state.issues.length > 1 ? 'BACK ISSUES' : 'EDITION ARCHIVE';
      dom.archiveHeading.textContent = state.issues.length > 1 ? '지난 호 아카이브' : '발행된 호수';
      dom.archiveCount.textContent = `${archiveList.length}호`;
      dom.archiveGrid.innerHTML = archiveList.map(renderItem).join('');
      dom.archiveSection.hidden = false;
      dom.noResultsState.hidden = true;
      if (!isIndexView) bindCoverFallbacks(dom.archiveGrid);
    } else {
      dom.heroSection.hidden = true;
      dom.quoteBand.hidden = true;
      if (filtered.length === 0) {
        dom.archiveSection.hidden = true;
        dom.noResultsState.hidden = false;
      } else {
        dom.archiveKicker.textContent = 'CURATED SELECTION';
        dom.archiveHeading.textContent = '선택된 호수';
        dom.archiveCount.textContent = `${filtered.length}호`;
        dom.archiveGrid.innerHTML = filtered.map(renderItem).join('');
        dom.archiveSection.hidden = false;
        dom.noResultsState.hidden = true;
        if (!isIndexView) bindCoverFallbacks(dom.archiveGrid);
      }
    }
  }

  function populateIssueSelect() {
    dom.issueSelect.innerHTML = state.issues
      .map((issue) => {
        const label = `NO. ${issue.number || issue.id} · ${issue.shortTitle || issue.title}`;
        return `<option value="${escapeHtml(issue.id)}">${escapeHtml(label)}</option>`;
      })
      .join('');
  }

  function updateReaderControls() {
    const activeScale = getActiveFontScale();
    const pct = Math.round(activeScale * 100);
    dom.fontResetBtn.textContent = `${pct}%`;
    if (dom.mobileFontResetBtn) dom.mobileFontResetBtn.textContent = `${pct}%`;

    const currentIdx = FONT_STEPS.indexOf(activeScale);
    const atMin = currentIdx <= 0;
    const atMax = currentIdx >= FONT_STEPS.length - 1;
    dom.fontDownBtn.disabled = atMin;
    dom.fontUpBtn.disabled = atMax;
    if (dom.mobileFontDownBtn) dom.mobileFontDownBtn.disabled = atMin;
    if (dom.mobileFontUpBtn) dom.mobileFontUpBtn.disabled = atMax;

    for (const btn of dom.widthBtns) {
      btn.classList.toggle('is-active', btn.dataset.width === state.prefs.pcWidth);
    }

    const isOriginal = !state.prefs.enhanced;
    dom.originalToggleBtn.setAttribute('aria-pressed', String(isOriginal));
    dom.originalToggleBtn.classList.toggle('is-active', isOriginal);
    dom.originalToggleBtn.textContent = isOriginal ? '보정 켜기' : '원본';

    if (dom.mobileEnhancedModeBtn && dom.mobileOriginalModeBtn) {
      dom.mobileEnhancedModeBtn.classList.toggle('is-active', state.prefs.enhanced);
      dom.mobileOriginalModeBtn.classList.toggle('is-active', !state.prefs.enhanced);
    }

    if (state.currentIssueId) {
      const saved = isBookmarked(state.currentIssueId);
      dom.readerBookmarkBtn.setAttribute('aria-pressed', String(saved));
      dom.readerBookmarkBtn.textContent = saved ? '★' : '☆';
      if (dom.mobileReaderBookmarkBtn) {
        dom.mobileReaderBookmarkBtn.setAttribute('aria-pressed', String(saved));
        dom.mobileReaderBookmarkBtn.textContent = saved ? '★' : '☆';
      }
    }
  }

  function applyReaderPreferencesToFrame() {
    const doc = dom.issueFrame.contentDocument;
    if (!doc || !doc.documentElement) return;

    const root = doc.documentElement;
    if (state.prefs.enhanced) {
      root.classList.add('san-enhanced');
      root.setAttribute('data-san-width', state.prefs.pcWidth);
      root.style.setProperty('--san-scale', String(getActiveFontScale()));
    } else {
      root.classList.remove('san-enhanced');
      root.removeAttribute('data-san-width');
      root.style.removeProperty('--san-scale');
    }

    const computedPaper = getComputedStyle(root).getPropertyValue('--paper').trim();
    const fallbackBg = getComputedStyle(doc.body).backgroundColor;
    dom.readerStage.style.backgroundColor = computedPaper || fallbackBg || '#F5F3EE';
  }

  function updateReaderFooterNav(issueIndex) {
    const olderIssue = issueIndex >= 0 && issueIndex + 1 < state.issues.length ? state.issues[issueIndex + 1] : null;
    const newerIssue = issueIndex > 0 ? state.issues[issueIndex - 1] : null;

    if (olderIssue) {
      dom.prevIssueBtn.disabled = false;
      dom.prevIssueBtn.dataset.targetId = olderIssue.id;
      dom.prevIssueTitle.textContent = `NO. ${olderIssue.number || olderIssue.id} · ${olderIssue.shortTitle || olderIssue.title}`;
    } else {
      dom.prevIssueBtn.disabled = true;
      delete dom.prevIssueBtn.dataset.targetId;
      dom.prevIssueTitle.textContent = '첫 번째 호입니다';
    }

    if (newerIssue) {
      dom.nextIssueBtn.disabled = false;
      dom.nextIssueBtn.dataset.targetId = newerIssue.id;
      dom.nextIssueTitle.textContent = `NO. ${newerIssue.number || newerIssue.id} · ${newerIssue.shortTitle || newerIssue.title}`;
    } else {
      dom.nextIssueBtn.disabled = true;
      delete dom.nextIssueBtn.dataset.targetId;
      dom.nextIssueTitle.textContent = '가장 최신 호입니다';
    }
  }

  function showReaderError(detail) {
    dom.readerLoading.hidden = true;
    dom.issueFrame.hidden = true;
    dom.readerErrorDetail.textContent = detail;
    dom.readerError.hidden = false;
  }

  function openIssue(id) {
    const issueIndex = state.issues.findIndex((item) => item.id === id);
    if (issueIndex === -1) {
      showPortalView();
      showToast('요청하신 호수를 찾을 수 없습니다.');
      return;
    }

    const issue = state.issues[issueIndex];
    cleanupFrameObservers();

    state.currentIssueId = issue.id;
    toggleMobileReaderSheet(false);
    dom.portalView.hidden = true;
    dom.readerView.hidden = false;
    dom.readerError.hidden = true;
    dom.readerLoading.hidden = false;
    dom.issueFrame.hidden = false;
    dom.issueFrame.style.height = '320px';
    dom.readProgress.style.width = '0%';

    const accent = sanitizeCssColor(issue.palette && issue.palette.accent, '#3730A3');
    const paper = sanitizeCssColor(issue.palette && issue.palette.paper, '#F5F3EE');
    dom.readProgress.style.setProperty('--reader-accent', accent);
    dom.readerStage.style.backgroundColor = paper;

    populateIssueSelect();
    dom.issueSelect.value = issue.id;
    updateReaderControls();
    updateReaderFooterNav(issueIndex);
    document.title = `${issue.title || issue.shortTitle} | 상식 비틀기 매거진`;
    window.scrollTo(0, 0);

    const safePath = './' + String(issue.path || `issues/${issue.id}.html`).replace(/^\.?\//, '');

    dom.issueFrame.onload = () => {
      try {
        const doc = dom.issueFrame.contentDocument;
        if (!doc || !doc.head || !doc.body || !doc.querySelector('.page, main, article, h1')) {
          showReaderError('이슈 본문 구조가 올바르지 않거나 파일이 아직 준비되지 않았습니다.');
          return;
        }

        const existingStyle = doc.getElementById('san-reader-override');
        if (existingStyle) existingStyle.remove();

        if (state.overrideCss) {
          const styleEl = doc.createElement('style');
          styleEl.id = 'san-reader-override';
          styleEl.textContent = state.overrideCss;
          doc.head.appendChild(styleEl);
        }

        applyOrphanGuardToDocument(doc);
        applyReaderPreferencesToFrame();
        dom.readerLoading.hidden = true;

        const syncIframeHeight = () => {
          if (!doc || !doc.body) return;
          const contentEl = doc.querySelector('.page, main') || doc.body;
          const bodyRectH = doc.body.getBoundingClientRect().height;
          const contentRectH = contentEl.getBoundingClientRect().height;
          const nextH = Math.ceil(Math.max(bodyRectH, contentRectH));
          if (nextH > 0) {
            dom.issueFrame.style.height = `${nextH + 16}px`;
          }
        };

        syncIframeHeight();
        if (doc.fonts && doc.fonts.ready) {
          doc.fonts.ready.then(syncIframeHeight).catch(() => {});
        }

        const imgs = Array.from(doc.querySelectorAll('img'));
        for (const img of imgs) {
          if (!img.complete) {
            img.addEventListener('load', syncIframeHeight, { once: true });
          }
        }

        let ro = null;
        let rafPending = false;
        const scheduleHeightSync = () => {
          if (rafPending) return;
          rafPending = true;
          requestAnimationFrame(() => {
            rafPending = false;
            syncIframeHeight();
          });
        };

        if (typeof ResizeObserver === 'function') {
          ro = new ResizeObserver(scheduleHeightSync);
          ro.observe(doc.body);
        }
        window.addEventListener('resize', scheduleHeightSync);

        state.frameCleanup = () => {
          if (ro) ro.disconnect();
          window.removeEventListener('resize', scheduleHeightSync);
        };
      } catch (_err) {
        showReaderError('동일 출처 보안 정책 또는 파일 로딩 오류로 본문을 표시할 수 없습니다.');
      }
    };

    dom.issueFrame.onerror = () => {
      showReaderError('HTML 파일을 불러오는 중 오류가 발생했습니다.');
    };

    dom.issueFrame.src = `${safePath}?t=${encodeURIComponent(issue.driveModifiedTime || '1')}`;
  }

  function stepFontScale(delta) {
    const activeScale = getActiveFontScale();
    const idx = FONT_STEPS.indexOf(activeScale);
    const safeIdx = idx === -1 ? 2 : idx;
    const nextIdx = Math.min(FONT_STEPS.length - 1, Math.max(0, safeIdx + delta));
    if (nextIdx === safeIdx) return;
    setActiveFontScale(FONT_STEPS[nextIdx]);
    savePrefs();
    updateReaderControls();
    applyReaderPreferencesToFrame();
    triggerManualHeightSync();
  }

  function resetActiveFontScale() {
    setActiveFontScale(1);
    savePrefs();
    updateReaderControls();
    applyReaderPreferencesToFrame();
    triggerManualHeightSync();
  }

  function setEnhancedMode(nextEnhanced) {
    state.prefs.enhanced = Boolean(nextEnhanced);
    savePrefs();
    updateReaderControls();
    applyReaderPreferencesToFrame();
    triggerManualHeightSync();
    showToast(state.prefs.enhanced ? 'PC·모바일 가독성 보정을 켰습니다.' : '원본 HTML 스타일로 표시합니다.');
  }

  function toggleMobileReaderSheet(forceOpen) {
    if (!dom.mobileReaderSheet || !dom.mobileReaderMenuBtn) return;
    const isCurrentlyOpen = !dom.mobileReaderSheet.hidden;
    const nextOpen = typeof forceOpen === 'boolean' ? forceOpen : !isCurrentlyOpen;
    dom.mobileReaderSheet.hidden = !nextOpen;
    dom.mobileReaderMenuBtn.setAttribute('aria-expanded', String(nextOpen));
    dom.mobileReaderMenuBtn.classList.toggle('is-active', nextOpen);
  }

  async function copyCurrentIssueUrl() {
    const shareUrl = window.location.href;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showToast('이 호수의 링크를 복사했습니다.');
        return;
      }
    } catch (_err) {
      // Fallback below
    }
    showToast(shareUrl);
  }

  function triggerManualHeightSync() {
    const doc = dom.issueFrame.contentDocument;
    if (!doc || !doc.body) return;
    requestAnimationFrame(() => {
      const contentEl = doc.querySelector('.page, main') || doc.body;
      const bodyRectH = doc.body.getBoundingClientRect().height;
      const contentRectH = contentEl.getBoundingClientRect().height;
      const h = Math.ceil(Math.max(bodyRectH, contentRectH));
      if (h > 0) dom.issueFrame.style.height = `${h + 16}px`;
    });
  }

  function isStandaloneApp() {
    return (
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  }

  function updateInstallButtonVisibility() {
    const hideInstall = isStandaloneApp();
    if (dom.installAppBtn) dom.installAppBtn.hidden = hideInstall;
    if (dom.mobileInstallAppBtn) dom.mobileInstallAppBtn.hidden = hideInstall;
  }

  function buildInstallGuideHtml() {
    const ua = navigator.userAgent || '';
    const isInApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line/i.test(ua);
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);

    if (isInApp) {
      return `
        <p>현재 <strong>인앱 브라우저(카카오톡·네이버 등)</strong>에서는 바로 설치가 제한될 수 있습니다.</p>
        <ol class="install-steps">
          <li>아래 <strong>주소 복사</strong> 버튼을 누르거나 우측 상단(또는 하단) 메뉴에서 <strong>다른 브라우저로 열기</strong>를 선택하세요.</li>
          <li><strong>iPhone</strong>은 Safari에서, <strong>Android</strong>는 Chrome에서 연 뒤 다시 상단의 <strong>앱 설치</strong> 버튼을 누르면 홈 화면에 추가됩니다.</li>
        </ol>
      `;
    }

    if (isIOS) {
      return `
        <p>iPhone / iPad의 <strong>Safari</strong>에서 아래 순서로 홈 화면에 앱 아이콘을 추가할 수 있습니다.</p>
        <ol class="install-steps">
          <li>Safari 화면 하단(또는 상단)의 <strong>공유 버튼(⎋)</strong>을 누릅니다.</li>
          <li>메뉴를 위로 올려 <strong>「홈 화면에 추가」</strong>를 선택합니다.</li>
          <li>우측 상단 <strong>「추가」</strong>를 누르면 바탕화면에 <strong>상식 비틀기</strong> 앱이 생성됩니다.</li>
        </ol>
      `;
    }

    if (isAndroid) {
      return `
        <p>브라우저 메뉴에서 홈 화면에 바로 설치할 수 있습니다.</p>
        <ol class="install-steps">
          <li>Chrome 또는 삼성 인터넷 우측 상단의 <strong>⋮ 메뉴</strong>(또는 ☰ 메뉴)를 누릅니다.</li>
          <li><strong>「앱 설치」</strong> 또는 <strong>「홈 화면에 추가」</strong>를 선택합니다.</li>
          <li><strong>「설치」</strong>를 누르면 일반 앱처럼 전체 화면으로 실행됩니다.</li>
        </ol>
      `;
    }

    return `
      <p>PC 브라우저에서도 독립 앱 창으로 설치해 매일 아침 바로 열어보실 수 있습니다.</p>
      <ol class="install-steps">
        <li>Chrome 또는 Edge 주소창 오른쪽 끝의 <strong>앱 설치 아이콘(⊕ / 모니터 화살표)</strong>을 클릭하세요.</li>
        <li>또는 브라우저 우측 상단 <strong>⋮ 메뉴 → 저장 및 공유 → 페이지를 앱으로 설치</strong>를 선택하세요.</li>
        <li>모바일에 설치하려면 아래 <strong>주소 복사</strong> 후 스마트폰 Safari(iOS) 또는 Chrome(Android)에서 열어주세요.</li>
      </ol>
    `;
  }

  function openInstallModal() {
    if (!dom.installModal || !dom.installGuideBody) return;
    dom.installGuideBody.innerHTML = buildInstallGuideHtml();
    dom.installModal.hidden = false;
  }

  function closeInstallModal() {
    if (!dom.installModal) return;
    dom.installModal.hidden = true;
  }

  async function handleInstallButtonClick() {
    if (state.deferredInstallPrompt) {
      try {
        state.deferredInstallPrompt.prompt();
        const choice = await state.deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          state.deferredInstallPrompt = null;
          updateInstallButtonVisibility();
          return;
        }
      } catch (_err) {
        // Fallback to manual guide modal below
      }
    }
    openInstallModal();
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    });
  }

  function toggleSearchDrawer(forceOpen) {
    const nextOpen = typeof forceOpen === 'boolean' ? forceOpen : !state.searchOpen;
    state.searchOpen = nextOpen;
    dom.searchDrawer.hidden = !nextOpen;
    dom.searchToggleBtn.setAttribute('aria-expanded', String(nextOpen));
    if (dom.mobileSearchToggleBtn) {
      dom.mobileSearchToggleBtn.setAttribute('aria-expanded', String(nextOpen));
    }
    if (nextOpen) {
      dom.searchInput.focus();
    }
  }

  function bindEvents() {
    if (dom.installAppBtn) {
      dom.installAppBtn.addEventListener('click', handleInstallButtonClick);
    }
    if (dom.mobileInstallAppBtn) {
      dom.mobileInstallAppBtn.addEventListener('click', handleInstallButtonClick);
    }
    if (dom.installBackdrop) {
      dom.installBackdrop.addEventListener('click', closeInstallModal);
    }
    if (dom.closeInstallModalBtn) {
      dom.closeInstallModalBtn.addEventListener('click', closeInstallModal);
    }
    if (dom.confirmInstallModalBtn) {
      dom.confirmInstallModalBtn.addEventListener('click', closeInstallModal);
    }
    if (dom.copySiteUrlBtn) {
      dom.copySiteUrlBtn.addEventListener('click', async () => {
        const baseUrl = window.location.origin + window.location.pathname;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(baseUrl);
            showToast('매거진 주소를 복사했습니다.');
            return;
          }
        } catch (_err) {
          // Fallback below
        }
        showToast(baseUrl);
      });
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      updateInstallButtonVisibility();
    });

    window.addEventListener('appinstalled', () => {
      state.deferredInstallPrompt = null;
      closeInstallModal();
      updateInstallButtonVisibility();
      showToast('홈 화면에 앱이 설치되었습니다.');
    });

    const handleThemeToggle = () => {
      state.prefs.portalTheme = state.prefs.portalTheme === 'dark' ? 'light' : 'dark';
      savePrefs();
      applyPortalTheme();
    };
    dom.themeToggleBtn.addEventListener('click', handleThemeToggle);
    if (dom.mobileThemeToggleBtn) {
      dom.mobileThemeToggleBtn.addEventListener('click', handleThemeToggle);
    }

    dom.searchToggleBtn.addEventListener('click', () => {
      toggleSearchDrawer();
    });
    if (dom.mobileSearchToggleBtn) {
      dom.mobileSearchToggleBtn.addEventListener('click', () => {
        toggleSearchDrawer();
      });
    }

    dom.closeSearchBtn.addEventListener('click', () => {
      if (state.searchQuery) {
        state.searchQuery = '';
        dom.searchInput.value = '';
        dom.clearSearchBtn.hidden = true;
        renderPortal();
      }
      toggleSearchDrawer(false);
    });

    dom.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      dom.clearSearchBtn.hidden = !state.searchQuery;
      renderPortal();
    });

    dom.clearSearchBtn.addEventListener('click', () => {
      state.searchQuery = '';
      dom.searchInput.value = '';
      dom.clearSearchBtn.hidden = true;
      dom.searchInput.focus();
      renderPortal();
    });

    for (const tab of dom.statusTabs) {
      tab.addEventListener('click', () => {
        state.filterStatus = tab.dataset.filter || 'all';
        for (const t of dom.statusTabs) {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        }
        renderPortal();
      });
    }

    dom.categoryChips.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-category]');
      if (!btn) return;
      state.filterCategory = btn.dataset.category || 'all';
      renderPortal();
    });

    for (const btn of dom.viewBtns) {
      btn.addEventListener('click', () => {
        const nextView = btn.dataset.view;
        if (!VALID_VIEWS.includes(nextView)) return;
        state.prefs.archiveView = nextView;
        savePrefs();
        renderPortal();
      });
    }

    dom.resetFiltersBtn.addEventListener('click', () => {
      state.filterStatus = 'all';
      state.filterCategory = 'all';
      state.searchQuery = '';
      dom.searchInput.value = '';
      dom.clearSearchBtn.hidden = true;
      for (const t of dom.statusTabs) {
        const active = t.dataset.filter === 'all';
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      }
      renderPortal();
    });

    dom.portalView.addEventListener('click', (e) => {
      const bmBtn = e.target.closest('[data-bookmark-id]');
      if (bmBtn) {
        e.stopPropagation();
        toggleBookmark(bmBtn.dataset.bookmarkId);
        return;
      }
      const openTarget = e.target.closest('[data-open-id]');
      if (openTarget) {
        navigateToIssue(openTarget.dataset.openId, false);
      }
    });

    dom.backToPortalBtn.addEventListener('click', () => navigateToPortal(false));
    dom.footerPortalBtn.addEventListener('click', () => navigateToPortal(false));
    dom.errorBackBtn.addEventListener('click', () => navigateToPortal(false));

    dom.issueSelect.addEventListener('change', (e) => {
      if (e.target.value) navigateToIssue(e.target.value, false);
    });

    dom.fontDownBtn.addEventListener('click', () => stepFontScale(-1));
    dom.fontUpBtn.addEventListener('click', () => stepFontScale(1));
    dom.fontResetBtn.addEventListener('click', resetActiveFontScale);

    if (dom.mobileFontDownBtn) dom.mobileFontDownBtn.addEventListener('click', () => stepFontScale(-1));
    if (dom.mobileFontUpBtn) dom.mobileFontUpBtn.addEventListener('click', () => stepFontScale(1));
    if (dom.mobileFontResetBtn) dom.mobileFontResetBtn.addEventListener('click', resetActiveFontScale);

    for (const btn of dom.widthBtns) {
      btn.addEventListener('click', () => {
        const widthMode = btn.dataset.width;
        if (!VALID_WIDTHS.includes(widthMode)) return;
        state.prefs.pcWidth = widthMode;
        savePrefs();
        updateReaderControls();
        applyReaderPreferencesToFrame();
        triggerManualHeightSync();
      });
    }

    dom.originalToggleBtn.addEventListener('click', () => setEnhancedMode(!state.prefs.enhanced));
    if (dom.mobileEnhancedModeBtn) {
      dom.mobileEnhancedModeBtn.addEventListener('click', () => setEnhancedMode(true));
    }
    if (dom.mobileOriginalModeBtn) {
      dom.mobileOriginalModeBtn.addEventListener('click', () => setEnhancedMode(false));
    }

    dom.readerBookmarkBtn.addEventListener('click', () => {
      if (state.currentIssueId) toggleBookmark(state.currentIssueId);
    });
    if (dom.mobileReaderBookmarkBtn) {
      dom.mobileReaderBookmarkBtn.addEventListener('click', () => {
        if (state.currentIssueId) toggleBookmark(state.currentIssueId);
      });
    }

    if (dom.mobileReaderMenuBtn) {
      dom.mobileReaderMenuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleMobileReaderSheet();
      });
    }

    dom.shareIssueBtn.addEventListener('click', copyCurrentIssueUrl);
    if (dom.mobileShareBtn) {
      dom.mobileShareBtn.addEventListener('click', () => {
        copyCurrentIssueUrl();
        toggleMobileReaderSheet(false);
      });
    }

    document.addEventListener('click', (e) => {
      if (!dom.mobileReaderSheet || dom.mobileReaderSheet.hidden) return;
      if (dom.mobileReaderSheet.contains(e.target)) return;
      if (dom.mobileReaderMenuBtn && dom.mobileReaderMenuBtn.contains(e.target)) return;
      toggleMobileReaderSheet(false);
    });

    if (window.matchMedia) {
      const mobileMq = window.matchMedia('(max-width: 767px)');
      const onViewportBreak = () => {
        if (!mobileMq.matches) toggleMobileReaderSheet(false);
        if (!dom.readerView.hidden) {
          updateReaderControls();
          applyReaderPreferencesToFrame();
          triggerManualHeightSync();
        }
      };
      if (mobileMq.addEventListener) {
        mobileMq.addEventListener('change', onViewportBreak);
      }
    }

    dom.prevIssueBtn.addEventListener('click', () => {
      const targetId = dom.prevIssueBtn.dataset.targetId;
      if (targetId) navigateToIssue(targetId, false);
    });

    dom.nextIssueBtn.addEventListener('click', () => {
      const targetId = dom.nextIssueBtn.dataset.targetId;
      if (targetId) navigateToIssue(targetId, false);
    });

    window.addEventListener('scroll', () => {
      if (dom.readerView.hidden || !state.currentIssueId) return;
      const docEl = document.documentElement;
      const scrollable = docEl.scrollHeight - window.innerHeight;
      if (scrollable <= 0) {
        dom.readProgress.style.width = '100%';
        return;
      }
      const ratio = Math.min(1, Math.max(0, window.scrollY / scrollable));
      dom.readProgress.style.width = `${Math.round(ratio * 100)}%`;
      if (ratio >= 0.7) {
        markAsRead(state.currentIssueId);
      }
    }, { passive: true });

    window.addEventListener('popstate', () => {
      const routeId = getRouteIssueId();
      if (routeId) {
        openIssue(routeId);
      } else {
        showPortalView();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (dom.installModal && !dom.installModal.hidden) {
        if (e.key === 'Escape') closeInstallModal();
        return;
      }
      if (dom.readerView.hidden) {
        if (e.key === '/' && document.activeElement !== dom.searchInput) {
          const tag = document.activeElement && document.activeElement.tagName;
          if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
            e.preventDefault();
            toggleSearchDrawer(true);
          }
        }
        return;
      }
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (dom.mobileReaderSheet && !dom.mobileReaderSheet.hidden) {
          toggleMobileReaderSheet(false);
          return;
        }
        navigateToPortal(false);
      } else if (e.key === 'ArrowLeft' && !dom.prevIssueBtn.disabled) {
        navigateToIssue(dom.prevIssueBtn.dataset.targetId, false);
      } else if (e.key === 'ArrowRight' && !dom.nextIssueBtn.disabled) {
        navigateToIssue(dom.nextIssueBtn.dataset.targetId, false);
      } else if (e.key === '+' || e.key === '=') {
        stepFontScale(1);
      } else if (e.key === '-') {
        stepFontScale(-1);
      }
    });
  }

  async function init() {
    applyPortalTheme();
    updateInstallButtonVisibility();
    registerServiceWorker();
    bindEvents();

    const staticTagline = document.querySelector('.masthead-tagline');
    if (staticTagline) staticTagline.textContent = preventKoreanOrphan(staticTagline.textContent);
    const staticColophon = document.querySelector('.colophon-desc');
    if (staticColophon) staticColophon.textContent = preventKoreanOrphan(staticColophon.textContent);

    dom.retryIndexBtn.addEventListener('click', loadArchive);
    await loadArchive();
  }

  async function loadArchive() {
    const retry = state.indexStatus === 'error';
    state.indexStatus = 'loading';
    renderPortal();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const options = { cache: 'no-store', signal: controller.signal };
    try {
      const [data, css] = await Promise.all([
        fetch(`./data/issues.json?t=${Date.now()}`, options).then((res) => {
          if (!res.ok) throw new Error('index unavailable');
          return res.json();
        }),
        fetch('./assets/reader-override.css', options)
          .then((res) => res.ok ? res.text() : '')
          .catch(() => '') // 선택 사항인 읽기 스타일이 없어도 목록은 열 수 있다.
      ]);
      if (!Array.isArray(data?.issues)) throw new Error('invalid index');
      const ids = new Set();
      for (const issue of data.issues) {
        if (typeof issue?.id !== 'string' || !issue.id.trim() || ids.has(issue.id) ||
            (issue.fields != null && !Array.isArray(issue.fields))) {
          throw new Error('invalid issue');
        }
        ids.add(issue.id);
      }
      state.issues = data.issues.sort((a, b) => {
        const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
        return dateCmp || Number(b.number || b.id || 0) - Number(a.number || a.id || 0);
      });
      state.overrideCss = css;
      state.updatedAt = typeof data.updatedAt === 'string' ? data.updatedAt : null;
      state.indexStatus = 'ready';
    } catch (_err) {
      state.indexStatus = 'error';
      renderPortal();
      if (retry) dom.retryIndexBtn.focus();
      return;
    } finally {
      clearTimeout(timer);
      controller.abort();
    }

    const initialIssueId = getRouteIssueId();
    if (initialIssueId && state.issues.some((i) => i.id === initialIssueId)) {
      openIssue(initialIssueId);
      if (retry) dom.backToPortalBtn.focus();
    } else {
      renderPortal();
      if (retry) dom.statusTabs.find((tab) => tab.classList.contains('is-active'))?.focus();
    }
  }

  init();
})();
