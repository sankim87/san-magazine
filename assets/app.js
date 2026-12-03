(() => {
  'use strict';

  const STORAGE_KEY = 'san_mag_prefs_v1';
  const FONT_STEPS = [0.85, 0.92, 1, 1.08, 1.16, 1.25];
  const VALID_WIDTHS = ['compact', 'standard', 'wide'];

  const DEFAULT_PREFS = {
    fontScale: 1,
    pcWidth: 'standard',
    enhanced: true,
    portalTheme: 'light',
    readIds: [],
    bookmarkIds: []
  };

  const state = {
    issues: [],
    updatedAt: null,
    overrideCss: '',
    prefs: loadPrefs(),
    filterStatus: 'all',
    filterCategory: 'all',
    searchQuery: '',
    currentIssueId: null,
    frameCleanup: null,
    toastTimer: null
  };

  const dom = {
    portalView: document.getElementById('portalView'),
    readerView: document.getElementById('readerView'),
    issueStats: document.getElementById('issueStats'),
    lastUpdatedBadge: document.getElementById('lastUpdatedBadge'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    themeToggleLabel: document.getElementById('themeToggleLabel'),
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    statusTabs: Array.from(document.querySelectorAll('.status-tab')),
    categoryChips: document.getElementById('categoryChips'),
    heroSection: document.getElementById('heroSection'),
    archiveSection: document.getElementById('archiveSection'),
    archiveHeading: document.getElementById('archiveHeading'),
    archiveCount: document.getElementById('archiveCount'),
    archiveGrid: document.getElementById('archiveGrid'),
    noResultsState: document.getElementById('noResultsState'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    emptyState: document.getElementById('emptyState'),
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
      return {
        fontScale: FONT_STEPS.includes(parsed.fontScale) ? parsed.fontScale : 1,
        pcWidth: VALID_WIDTHS.includes(parsed.pcWidth) ? parsed.pcWidth : 'standard',
        enhanced: typeof parsed.enhanced === 'boolean' ? parsed.enhanced : true,
        portalTheme: parsed.portalTheme === 'dark' ? 'dark' : 'light',
        readIds: Array.isArray(parsed.readIds) ? parsed.readIds : [],
        bookmarkIds: Array.isArray(parsed.bookmarkIds) ? parsed.bookmarkIds : []
      };
    } catch (_err) {
      return { ...DEFAULT_PREFS };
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

  function sanitizeCssColor(value, fallback) {
    const str = String(value || '').trim();
    if (/^(#[0-9a-fA-F]{3,8}|rgb\([0-9.,\s%]+\)|rgba\([0-9.,\s%]+\)|hsl\([0-9.,\s%]+\)|hsla\([0-9.,\s%]+\))$/.test(str)) {
      return str;
    }
    return fallback;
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
      dom.themeToggleLabel.textContent = isDark ? '라이트 모드' : '다크 모드';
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
      `<button type="button" class="chip-btn${state.filterCategory === 'all' ? ' is-active' : ''}" data-category="all">모든 분야</button>`
    ];
    for (const cat of categories) {
      const active = state.filterCategory === cat.name ? ' is-active' : '';
      buttons.push(
        `<button type="button" class="chip-btn${active}" data-category="${escapeHtml(cat.name)}">${escapeHtml(cat.name)} (${cat.count})</button>`
      );
    }
    dom.categoryChips.innerHTML = buttons.join('');
  }

  function renderHero(latestIssue) {
    const p = latestIssue.palette || {};
    const paper = sanitizeCssColor(p.paper, '#F2F1F6');
    const ink = sanitizeCssColor(p.ink, '#18181B');
    const ink2 = sanitizeCssColor(p.ink2, '#3F3F46');
    const mute = sanitizeCssColor(p.mute, '#646472');
    const accent = sanitizeCssColor(p.accent, '#3730A3');

    const saved = isBookmarked(latestIssue.id);
    const read = isRead(latestIssue.id);
    const fieldLabel = latestIssue.fieldRaw || (latestIssue.fields || []).join(' · ');
    const wisdom = latestIssue.conventionalWisdom || '';
    const twist = latestIssue.twistIdea || latestIssue.deck || '';

    dom.heroSection.innerHTML = `
      <article class="hero-card" style="background:${paper}; --issue-accent:${accent}; --issue-ink:${ink}; --issue-ink-2:${ink2}; --issue-mute:${mute};">
        <div class="hero-meta-row">
          <div class="hero-badges">
            <span class="issue-no-pill">NO. ${escapeHtml(latestIssue.number || latestIssue.id)}</span>
            <span class="latest-pill">LATEST ISSUE</span>
            ${read ? '<span class="latest-pill">읽음</span>' : ''}
          </div>
          <span class="issue-date-txt">${escapeHtml(latestIssue.date || '')}</span>
        </div>

        ${fieldLabel ? `<div class="field-line">${escapeHtml(fieldLabel)}</div>` : ''}

        <h2 class="hero-headline">${escapeHtml(latestIssue.title || latestIssue.shortTitle)}</h2>
        ${latestIssue.deck ? `<p class="hero-deck">${escapeHtml(latestIssue.deck)}</p>` : ''}

        ${(wisdom || twist) ? `
          <div class="hero-contrast">
            ${wisdom ? `
              <div class="contrast-box">
                <span class="contrast-label">기존 상식</span>
                <p>${escapeHtml(wisdom)}</p>
              </div>
            ` : ''}
            ${twist ? `
              <div class="contrast-box is-twist">
                <span class="contrast-label">상식 비틀기</span>
                <p>${escapeHtml(twist)}</p>
              </div>
            ` : ''}
          </div>
        ` : ''}

        <div class="hero-footer">
          <div class="hero-meta-left">
            <span>약 ${Number(latestIssue.readingMinutes) || 4}분 읽기</span>
          </div>
          <div class="hero-actions">
            <button type="button" class="bookmark-btn${saved ? ' is-saved' : ''}" data-bookmark-id="${escapeHtml(latestIssue.id)}" aria-label="북마크 토글" title="북마크">
              ${saved ? '★' : '☆'}
            </button>
            <button type="button" class="hero-cta-btn" data-open-id="${escapeHtml(latestIssue.id)}">
              <span>이번 호 읽기</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function renderArchiveCard(issue) {
    const p = issue.palette || {};
    const accent = sanitizeCssColor(p.accent, '#3730A3');
    const saved = isBookmarked(issue.id);
    const read = isRead(issue.id);
    const fieldLabel = issue.fieldRaw || (issue.fields || []).join(' · ');
    const summary = issue.twistIdea || issue.deck || issue.freshPoint || '';

    return `
      <article class="issue-card" style="--card-accent:${accent};">
        <div class="issue-card-stripe"></div>
        <div class="issue-card-body">
          <div class="issue-card-top">
            <div class="issue-card-meta">
              <span class="card-num">NO. ${escapeHtml(issue.number || issue.id)}</span>
              <span>·</span>
              <span>${escapeHtml(issue.date || '')}</span>
            </div>
            <button type="button" class="bookmark-btn card-bookmark-btn${saved ? ' is-saved' : ''}" data-bookmark-id="${escapeHtml(issue.id)}" aria-label="북마크 토글" title="북마크">
              ${saved ? '★' : '☆'}
            </button>
          </div>

          ${fieldLabel ? `<div class="card-field">${escapeHtml(fieldLabel)}</div>` : ''}

          <h3 class="card-title" data-open-id="${escapeHtml(issue.id)}">${escapeHtml(issue.title || issue.shortTitle)}</h3>
          ${summary ? `<p class="card-twist">${escapeHtml(summary)}</p>` : ''}

          <div class="issue-card-footer">
            <div class="card-badges">
              <span class="read-pill${read ? ' is-done' : ''}">${read ? '읽음' : '안 읽음'}</span>
              <span>${Number(issue.readingMinutes) || 4}분</span>
            </div>
            <button type="button" class="card-open-link" data-open-id="${escapeHtml(issue.id)}">읽기 →</button>
          </div>
        </div>
      </article>
    `;
  }

  function renderPortal() {
    const total = state.issues.length;
    dom.issueStats.textContent = total > 0 ? `총 ${total}호 발행` : '발행 대기 중';

    if (state.updatedAt) {
      dom.lastUpdatedBadge.textContent = `SYNC ${state.updatedAt.slice(0, 10)}`;
      dom.lastUpdatedBadge.hidden = false;
    } else {
      dom.lastUpdatedBadge.hidden = true;
    }

    renderCategoryChips();

    if (total === 0) {
      dom.heroSection.hidden = true;
      dom.archiveSection.hidden = true;
      dom.noResultsState.hidden = true;
      dom.emptyState.hidden = false;
      return;
    }

    dom.emptyState.hidden = true;

    const isDefaultFilter =
      state.filterStatus === 'all' &&
      state.filterCategory === 'all' &&
      !state.searchQuery.trim();

    const filtered = getFilteredIssues();

    if (isDefaultFilter) {
      const latest = state.issues[0];
      renderHero(latest);
      dom.heroSection.hidden = false;

      const archiveList = state.issues.length > 1 ? state.issues.slice(1) : state.issues;
      dom.archiveHeading.textContent = state.issues.length > 1 ? '지난 호 아카이브' : '발행된 호수';
      dom.archiveCount.textContent = `${archiveList.length}호`;
      dom.archiveGrid.innerHTML = archiveList.map(renderArchiveCard).join('');
      dom.archiveSection.hidden = false;
      dom.noResultsState.hidden = true;
    } else {
      dom.heroSection.hidden = true;
      if (filtered.length === 0) {
        dom.archiveSection.hidden = true;
        dom.noResultsState.hidden = false;
      } else {
        dom.archiveHeading.textContent = '검색 · 필터 결과';
        dom.archiveCount.textContent = `${filtered.length}호`;
        dom.archiveGrid.innerHTML = filtered.map(renderArchiveCard).join('');
        dom.archiveSection.hidden = false;
        dom.noResultsState.hidden = true;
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
    const pct = Math.round(state.prefs.fontScale * 100);
    dom.fontResetBtn.textContent = `${pct}%`;

    const currentIdx = FONT_STEPS.indexOf(state.prefs.fontScale);
    dom.fontDownBtn.disabled = currentIdx <= 0;
    dom.fontUpBtn.disabled = currentIdx >= FONT_STEPS.length - 1;

    for (const btn of dom.widthBtns) {
      btn.classList.toggle('is-active', btn.dataset.width === state.prefs.pcWidth);
    }

    const isOriginal = !state.prefs.enhanced;
    dom.originalToggleBtn.setAttribute('aria-pressed', String(isOriginal));
    dom.originalToggleBtn.classList.toggle('is-active', isOriginal);
    dom.originalToggleBtn.textContent = isOriginal ? '보정 켜기' : '원본';

    if (state.currentIssueId) {
      const saved = isBookmarked(state.currentIssueId);
      dom.readerBookmarkBtn.setAttribute('aria-pressed', String(saved));
      dom.readerBookmarkBtn.textContent = saved ? '★' : '☆';
    }
  }

  function applyReaderPreferencesToFrame() {
    const doc = dom.issueFrame.contentDocument;
    if (!doc || !doc.documentElement) return;

    const root = doc.documentElement;
    if (state.prefs.enhanced) {
      root.classList.add('san-enhanced');
      root.setAttribute('data-san-width', state.prefs.pcWidth);
      root.style.setProperty('--san-scale', String(state.prefs.fontScale));
    } else {
      root.classList.remove('san-enhanced');
      root.removeAttribute('data-san-width');
      root.style.removeProperty('--san-scale');
    }

    // 배경색을 이슈의 --paper 변수와 동일하게 동기화
    const computedPaper = getComputedStyle(root).getPropertyValue('--paper').trim();
    const fallbackBg = getComputedStyle(doc.body).backgroundColor;
    dom.readerStage.style.backgroundColor = computedPaper || fallbackBg || '#F5F3EE';
  }

  function updateReaderFooterNav(issueIndex) {
    // issues 배열은 최신순(내림차순: 004, 003, 002, 001)으로 정렬되어 있음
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
    const idx = FONT_STEPS.indexOf(state.prefs.fontScale);
    const safeIdx = idx === -1 ? 2 : idx;
    const nextIdx = Math.min(FONT_STEPS.length - 1, Math.max(0, safeIdx + delta));
    if (nextIdx === safeIdx) return;
    state.prefs.fontScale = FONT_STEPS[nextIdx];
    savePrefs();
    updateReaderControls();
    applyReaderPreferencesToFrame();
    triggerManualHeightSync();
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

  function bindEvents() {
    dom.themeToggleBtn.addEventListener('click', () => {
      state.prefs.portalTheme = state.prefs.portalTheme === 'dark' ? 'light' : 'dark';
      savePrefs();
      applyPortalTheme();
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

    // 포털 내 북마크 및 호수 열기 이벤트 위임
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
    dom.fontResetBtn.addEventListener('click', () => {
      state.prefs.fontScale = 1;
      savePrefs();
      updateReaderControls();
      applyReaderPreferencesToFrame();
      triggerManualHeightSync();
    });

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

    dom.originalToggleBtn.addEventListener('click', () => {
      state.prefs.enhanced = !state.prefs.enhanced;
      savePrefs();
      updateReaderControls();
      applyReaderPreferencesToFrame();
      triggerManualHeightSync();
      showToast(state.prefs.enhanced ? 'PC·모바일 가독성 보정을 켰습니다.' : '원본 HTML 스타일로 표시합니다.');
    });

    dom.readerBookmarkBtn.addEventListener('click', () => {
      if (state.currentIssueId) toggleBookmark(state.currentIssueId);
    });

    dom.shareIssueBtn.addEventListener('click', async () => {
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
    });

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
      if (dom.readerView.hidden) return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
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
    bindEvents();

    const [indexRes, cssRes] = await Promise.allSettled([
      fetch(`./data/issues.json?t=${Date.now()}`, { cache: 'no-store' }),
      fetch('./assets/reader-override.css', { cache: 'no-store' })
    ]);

    if (cssRes.status === 'fulfilled' && cssRes.value.ok) {
      state.overrideCss = await cssRes.value.text();
    }

    if (indexRes.status === 'fulfilled' && indexRes.value.ok) {
      try {
        const data = await indexRes.value.json();
        state.updatedAt = data.updatedAt || null;
        const list = Array.isArray(data.issues) ? data.issues.slice() : [];
        list.sort((a, b) => {
          const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
          if (dateCmp !== 0) return dateCmp;
          return Number(b.number || b.id || 0) - Number(a.number || a.id || 0);
        });
        state.issues = list;
      } catch (_err) {
        state.issues = [];
      }
    }

    const initialIssueId = getRouteIssueId();
    if (initialIssueId && state.issues.some((i) => i.id === initialIssueId)) {
      openIssue(initialIssueId);
    } else {
      renderPortal();
    }
  }

  init();
})();
