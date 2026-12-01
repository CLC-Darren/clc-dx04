/* 首頁背景影片（共用 v1）— 原 YA js/home-appearance.js 為底，SR 差異用參數。
 * 用法：先設 window.CLC_HOME_APPEARANCE = {...}，再載入本檔（各站 js/home-appearance.js 是轉接小檔）。
 *   folder:'ya'            // clc-assets/videos/<folder>/home-background.mp4，也是上傳訊息顯示的資料夾
 *   overlayOpacity:0.7     // 預設黑色遮罩
 *   maxOpacity:100         // 遮罩滑桿上限（%）
 *   maxDuration:30         // 影片秒數上限；0＝不限
 *   allowUndecodable:false // true＝這台裝置讀不了影片也讓他上傳（只提示）
 *   prepend:false          // true＝背景放 body 最前面（SR）
 *   cacheKey:''            // 有值＝設定另存 localStorage，下次開頁先套用
 * 需要：window.db、window.auth、window.firebase；上傳走本站 api/home-video-upload。CSS 仍在各站 js/home-appearance.css。
 */
(function () {
  'use strict';
  const C = Object.assign({ folder: 'ya', overlayOpacity: 0.7, maxOpacity: 100, maxDuration: 30, allowUndecodable: false, prepend: false, cacheKey: '' }, window.CLC_HOME_APPEARANCE || {});

  const MAX_SIZE = 50 * 1024 * 1024;
  const MAX_DURATION = C.maxDuration;
  const GITHUB_OWNER = 'CLC-Darren';
  const GITHUB_REPO = 'clc-assets';
  const GITHUB_BRANCH = 'main';
  const ASSETS_RAW_URL = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${GITHUB_BRANCH}/videos/${C.folder}/home-background.mp4`;

  const DEFAULT = Object.freeze({ enabled: false, videoUrl: '', storagePath: '', overlayOpacity: C.overlayOpacity });

  // 強化解析：可精準抓取各類 YouTube 網址中的 11 碼 Video ID（包含帶有 &list、&index、時間戳等參數）
  function parseYouTubeId(url) {
    if (!url || typeof url !== 'string') return null;
    const cleanUrl = url.trim();
    const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i;
    const match = cleanUrl.match(regExp);
    return match ? match[1] : null;
  }

  function start() {
    if (!document.querySelector('main') || document.getElementById('homeAppearanceBackground')) return;
    if (!window.db || !window.auth || !window.firebase) return;
    const settingsRef = window.db.collection('system_config').doc('home_appearance');
    // DX 左右滑換站時（clc-site-enter.js）：背景影片還沒開始播之前，經文等待不要消失
    const root = document.documentElement;
    root.dataset.clcWait = 'video';
    const pageReady = () => { delete root.dataset.clcWait; };
    setTimeout(pageReady, 15000);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let saved = { ...DEFAULT };
    let draft = { ...DEFAULT };
    let loaded = false;
    let editing = false;
    let busy = false;
    let committing = false;
    let validating = false;
    let pendingFile = null;
    let previewUrl = '';
    let selectionVersion = 0;
    let operationVersion = 0;
    let playbackVersion = 0;
    let currentSource = '';
    let activePlayer = null;
    let originalFocus = null;
    let warnUndecodable = false;

    const background = document.createElement('div');
    background.id = 'homeAppearanceBackground';
    background.setAttribute('aria-hidden', 'true');
    background.dataset.playing = 'false';
    const shade = document.createElement('div');
    shade.className = 'home-appearance-shade';
    background.appendChild(shade);
    document.body.classList.add('home-appearance-host');
    if (C.prepend) document.body.prepend(background); else document.body.appendChild(background);

    const editButton = document.createElement('button');
    editButton.id = 'homeAppearanceEditButton';
    editButton.type = 'button';
    editButton.hidden = true;
    editButton.title = '首頁風格調整';
    editButton.setAttribute('aria-label', '首頁風格調整');
    editButton.setAttribute('aria-expanded', 'false');
    editButton.setAttribute('aria-controls', 'homeAppearancePanel');
    editButton.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 6Z"/></svg>';
    document.body.appendChild(editButton);

    const panel = document.createElement('section');
    panel.id = 'homeAppearancePanel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-labelledby', 'homeAppearanceTitle');
    panel.innerHTML = `
      <div class="home-appearance-panel-heading">
        <h2 id="homeAppearanceTitle">首頁風格調整</h2>
        <button type="button" data-home-action="close" aria-label="取消編輯並關閉">×</button>
      </div>
      <p class="home-appearance-hint">直接預覽首頁，儲存後才會套用給所有人。</p>
      <label class="home-appearance-field home-appearance-check"><input type="checkbox" data-home-enabled> 啟用背景影片</label>
      
      <!-- 方式一：上傳檔案 -->
      <label class="home-appearance-field">上傳背景影片檔案
        <input type="file" accept="video/mp4,.mp4" data-home-file>
        <span class="home-appearance-hint" data-home-filename>尚未設定影片</span>
      </label>

      <!-- 方式二：網路串流或 YouTube 超連結 -->
      <label class="home-appearance-field">或輸入網路影片 / YouTube 網址
        <input type="url" data-home-url placeholder="支援 YouTube 連結或 MP4 網址" spellcheck="false">
        <span class="home-appearance-hint">
          支援 YouTube 網址、直連 MP4。
          <button type="button" data-home-action="copy-url" style="background:none;border:none;padding:0;margin:0;color:#38bdf8;font:inherit;cursor:pointer;text-decoration:underline;" hidden>複製目前背景連結</button>
        </span>
      </label>

      <p class="home-appearance-hint">MP4 最多 50 MB${MAX_DURATION ? '、' + MAX_DURATION + ' 秒' : ''}。影片會靜音循環播放；建議使用 720p 的短片。</p>
      
      <label class="home-appearance-field" for="homeAppearanceOpacity">黑色遮罩深淺 <output id="homeAppearanceOpacityValue" for="homeAppearanceOpacity">${Math.round(C.overlayOpacity * 100)}%</output>
        <input id="homeAppearanceOpacity" type="range" min="0" max="${C.maxOpacity}" step="1" value="${Math.round(C.overlayOpacity * 100)}" data-home-opacity>
      </label>
      <progress data-home-progress max="100" value="0" hidden aria-label="影片上傳進度"></progress>
      <div class="home-appearance-actions">
        <button type="button" data-home-action="reset">恢復預設</button>
        <button type="button" data-home-action="cancel">取消</button>
        <button type="button" data-home-action="save">儲存套用</button>
      </div>
      <p role="status" aria-live="polite" data-home-status></p>`;
    document.body.appendChild(panel);
    
    const enabledInput = panel.querySelector('[data-home-enabled]');
    const fileInput = panel.querySelector('[data-home-file]');
    const urlInput = panel.querySelector('[data-home-url]');
    const opacityInput = panel.querySelector('[data-home-opacity]');
    const opacityValue = panel.querySelector('output');
    const filename = panel.querySelector('[data-home-filename]');
    const copyBtn = panel.querySelector('[data-home-action="copy-url"]');
    const status = panel.querySelector('[data-home-status]');
    const saveButton = panel.querySelector('[data-home-action="save"]');

    // ★ 完整保留 YA 原有管理員權限邏輯 ★
    function authorized() {
      return window.isAdmin === true && !!window.auth.currentUser?.uid && window.auth.currentUser.emailVerified === true;
    }

    function statusText(message, error = false) {
      status.textContent = message;
      status.dataset.error = String(error);
    }

    function normalize(value) {
      if (!value || typeof value !== 'object') return { ...DEFAULT };
      const opacity = typeof value.overlayOpacity === 'number' && Number.isFinite(value.overlayOpacity)
        ? Math.min(1, Math.max(0, value.overlayOpacity)) : DEFAULT.overlayOpacity;
      return {
        enabled: value.enabled === true,
        videoUrl: value.videoUrl || (value.enabled ? ASSETS_RAW_URL : ''),
        storagePath: '',
        overlayOpacity: opacity
      };
    }

    function hideBackground() {
      background.dataset.playing = 'false';
      document.body.classList.remove('home-appearance-playing');
    }

    // LF 外殼把這一頁放在背後預載（看不到）時暫停背景影片，換到前面再播，省電（2026-12-01 LF 框裡預載左右兩站）
    window.addEventListener('clc-shell-visibility', event => {
      const on = !!(event.detail && event.detail.visible), p = activePlayer;
      if (!p) return;
      try {
        if (p.tagName && p.tagName.toLowerCase() === 'video') { if (on) p.play().catch(() => {}); else p.pause(); }
        else if (p.contentWindow) p.contentWindow.postMessage(JSON.stringify({ event: 'command', func: on ? 'playVideo' : 'pauseVideo', args: [] }), '*');
      } catch (_) {}
    });

    function stopVideo() {
      playbackVersion++;
      hideBackground();
      if (activePlayer) {
        if (activePlayer.tagName && activePlayer.tagName.toLowerCase() === 'video') {
          activePlayer.pause();
          activePlayer.removeAttribute('src');
          activePlayer.load();
        }
        activePlayer.remove();
        activePlayer = null;
      }
      currentSource = '';
    }

    function applyAppearance(value, sourceOverride = '') {
      background.style.setProperty('--home-overlay-opacity', String(value.overlayOpacity));
      const source = (sourceOverride || value.videoUrl || '').trim();
      if (!value.enabled || !source || (reducedMotion.matches && !editing)) {
        stopVideo();
        return;
      }
      if (source === currentSource && activePlayer) return;
      stopVideo();
      currentSource = source;
      const version = playbackVersion;

      // 判斷是否為 YouTube 網址
      const ytId = parseYouTubeId(source);
      if (ytId) {
        const iframe = document.createElement('iframe');
        activePlayer = iframe;
        iframe.className = 'home-appearance-youtube-frame';
        iframe.setAttribute('aria-hidden', 'true');
        iframe.tabIndex = -1;
        iframe.src = `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&mute=1&controls=0&loop=1&playlist=${ytId}&playsinline=1&rel=0&showinfo=0&iv_load_policy=3&modestbranding=1&disablekb=1&fs=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
        iframe.allow = 'autoplay; encrypted-media';
        // 等影片「真的開始播」才顯示背景、才算頁面好了（換站的等待畫面才不會先收掉、影片之後才跳出來）
        let shown = false;
        const showVideo = () => {
          if (shown || version !== playbackVersion) return;
          shown = true; window.removeEventListener('message', onYT);
          if (window.__clcShellHidden) try { iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), '*'); } catch (_) {} // 在 LF 背後預載中：先停
          background.dataset.playing = 'true';
          document.body.classList.add('home-appearance-playing');
          setTimeout(pageReady, 250);
        };
        const onYT = event => {
          if (event.source !== iframe.contentWindow) return;
          let d; try { d = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch (_) { return; }
          const state = d && (d.event === 'onStateChange' ? d.info : d.event === 'infoDelivery' && d.info ? d.info.playerState : undefined);
          if (state === 1) showVideo();
        };
        window.addEventListener('message', onYT);
        iframe.onload = () => {
          if (version !== playbackVersion) return;
          try { iframe.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'); } catch (_) {}
          setTimeout(showVideo, 6000); // 收不到播放訊息（例如被擋）：最多等 6 秒
        };
        background.insertBefore(iframe, shade);
        return;
      }

      // 一般 MP4 / 直連影片檔案
      const video = document.createElement('video');
      activePlayer = video;
      video.muted = true;
      video.defaultMuted = true;
      video.autoplay = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('aria-hidden', 'true');
      video.tabIndex = -1;
      video.addEventListener('volumechange', () => {
        if (!video.muted) video.muted = true;
      });
      const playbackFailed = () => {
        if (version !== playbackVersion) return;
        pageReady();
        hideBackground();
        if (editing) statusText('此裝置目前無法播放影片，首頁會保留原本背景。', true);
      };
      video.addEventListener('playing', () => {
        if (version !== playbackVersion) return;
        pageReady();
        background.dataset.playing = 'true';
        document.body.classList.add('home-appearance-playing');
      });
      video.addEventListener('error', playbackFailed);
      video.src = source;
      background.insertBefore(video, shade);
      const playing = video.play();
      if (playing && typeof playing.catch === 'function') playing.catch(playbackFailed);
    }

    function renderDraft() { applyAppearance(draft, previewUrl || draft.videoUrl || ASSETS_RAW_URL); }

    function updateControls() {
      enabledInput.checked = draft.enabled;
      opacityInput.value = String(Math.round(draft.overlayOpacity * 100));
      opacityValue.value = opacityInput.value + '%';
      opacityValue.textContent = opacityInput.value + '%';

      const isAssetRepo = draft.videoUrl && draft.videoUrl.includes('clc-assets');
      const isCustomUrl = draft.videoUrl && !isAssetRepo;

      if (pendingFile) {
        filename.textContent = pendingFile.name + '（儲存時自動上傳）';
      } else if (isAssetRepo) {
        filename.textContent = '目前設定：clc-assets/videos/' + C.folder + '';
      } else {
        filename.textContent = '尚未設定影片';
      }

      // 控制複製按鈕顯示
      if (isCustomUrl) {
        copyBtn.hidden = false;
        copyBtn.dataset.url = draft.videoUrl;
      } else {
        copyBtn.hidden = true;
        copyBtn.removeAttribute('data-url');
      }

      panel.querySelectorAll('input, [data-home-action="reset"]').forEach(el => { el.disabled = busy; });
      saveButton.disabled = busy || validating || !loaded || !authorized();
      panel.querySelectorAll('[data-home-action="cancel"], [data-home-action="close"]').forEach(el => { el.disabled = committing; });
    }

    function clearPreviewFile() {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = '';
      pendingFile = null;
      fileInput.value = '';
    }

    function closeEditor(returnFocus = true) {
      if (committing) return;
      editing = false;
      operationVersion++;
      selectionVersion++;
      validating = false;
      busy = false;
      panel.hidden = true;
      editButton.setAttribute('aria-expanded', 'false');
      // 取消關閉時還原為上次儲存的狀態
      applyAppearance(saved);
      clearPreviewFile();
      if (returnFocus && authorized()) {
        const target = originalFocus?.isConnected ? originalFocus : editButton;
        target.focus();
      }
    }

    function openEditor() {
      if (!authorized()) return;
      originalFocus = document.activeElement;
      editing = true;
      draft = { ...saved };
      panel.hidden = false;
      editButton.setAttribute('aria-expanded', 'true');
      statusText(loaded ? '調整會立即預覽，按「儲存套用」才會發布。' : '正在讀取目前設定…');

      // 每次打開時輸入框保持清空乾淨
      urlInput.value = '';
      clearPreviewFile();

      updateControls();
      renderDraft();
      enabledInput.focus();
    }

    function refreshPermission() {
      const allowed = authorized();
      editButton.hidden = !allowed;
      if (!allowed && editing) {
        committing = false;
        closeEditor(false);
      }
      if (editing) updateControls();
    }

    function validateFile(file, url) {
      if (!file || file.size === 0 || file.size > MAX_SIZE) return Promise.reject(new Error('請選擇不超過 50 MB 的影片。'));
      if (!/\.mp4$/i.test(file.name) || (file.type && file.type !== 'video/mp4')) return Promise.reject(new Error('請選擇 MP4 格式的影片。'));
      return new Promise((resolve, reject) => {
        const probe = document.createElement('video');
        let settled = false;
        const timer = setTimeout(() => finish(new Error('讀取影片逾時，請重新選擇檔案。')), 12000);
        function finish(error, hard) {
          if (settled) return;
          if (error && C.allowUndecodable && !hard) { warnUndecodable = true; error = null; }
          settled = true;
          clearTimeout(timer);
          probe.removeAttribute('src');
          probe.load();
          if (error) reject(error); else resolve();
        }
        probe.muted = true;
        probe.preload = 'metadata';
        probe.onloadedmetadata = () => {
          if (!Number.isFinite(probe.duration) || probe.duration <= 0) finish(new Error('讀不到影片長度，請使用 H.264 編碼的 MP4。'));
          else if (MAX_DURATION && probe.duration > MAX_DURATION) finish(new Error('請選擇 ' + MAX_DURATION + ' 秒以內的短片。'), true);
          else if (!probe.videoWidth || !probe.videoHeight) finish(new Error('這個檔案沒有可播放的影像。'));
          else finish();
        };
        probe.onerror = () => finish(new Error('瀏覽器無法讀取這支影片，請使用 H.264 編碼的 MP4。'));
        probe.src = url;
        probe.load();
      });
    }

    async function chooseFile() {
      if (!editing || busy || !authorized()) return;
      const file = fileInput.files?.[0];
      if (!file) return;
      const version = ++selectionVersion;
      const candidate = URL.createObjectURL(file);
      validating = true;
      warnUndecodable = false;
      updateControls();
      statusText('正在檢查影片…');
      try {
        await validateFile(file, candidate);
        if (!editing || version !== selectionVersion || !authorized()) { URL.revokeObjectURL(candidate); return; }
        const oldUrl = previewUrl;
        pendingFile = file;
        urlInput.value = '';
        previewUrl = candidate;
        draft.enabled = true;
        renderDraft();
        if (oldUrl) URL.revokeObjectURL(oldUrl);
        statusText(warnUndecodable ? '此裝置無法預覽這支影片，仍可按「儲存套用」上傳。若上傳後其他裝置也播不出來，請轉成 H.264 的 MP4（建議 720p、30 秒內）。' : '影片已可預覽；按「儲存套用」將自動上傳 GitHub。', warnUndecodable);
      } catch (error) {
        URL.revokeObjectURL(candidate);
        if (editing && version === selectionVersion) statusText(error.message, true);
      } finally {
        if (version === selectionVersion) { validating = false; updateControls(); }
      }
    }

    function fileToBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('讀取影片檔案失敗。'));
        reader.onload = () => {
          const value = String(reader.result || '');
          const marker = ';base64,';
          const offset = value.indexOf(marker);
          if (offset < 0) reject(new Error('無法準備 MP4 上傳資料。'));
          else resolve(value.slice(offset + marker.length));
        };
        reader.readAsDataURL(file);
      });
    }

    async function uploadVideoToGitHub(file, user) {
      const token = await user.getIdToken();
      const payload = await fileToBase64(file);
      const res = await fetch('api/home-video-upload', {
        method: 'POST',
        headers: {
          'authorization': 'Bearer ' + token,
          'content-type': 'text/plain; charset=US-ASCII',
          'x-home-video-size': String(file.size)
        },
        body: payload,
        cache: 'no-store'
      });
      let data = {};
      try { data = await res.json(); } catch (_) {}
      if (!res.ok || data.ok !== true) throw new Error(data.error || '上傳 GitHub 失敗，請稍後再試。');
    }

    async function saveAppearance() {
      if (!editing || busy || validating || !loaded || !authorized()) return;
      const version = ++operationVersion;
      const user = window.auth.currentUser;
      const canContinue = () => version === operationVersion && editing && authorized() && window.auth.currentUser?.uid === user.uid;
      busy = true;
      committing = true;
      statusText(pendingFile ? '正在把影片上傳至 clc-assets/videos/' + C.folder + '…' : '正在儲存設定…');
      updateControls();
      try {
        const next = { ...draft };
        if (pendingFile) {
          await uploadVideoToGitHub(pendingFile, user);
          if (!canContinue()) return;
          next.videoUrl = ASSETS_RAW_URL + '?v=' + Date.now();
          next.enabled = true;
        } else {
          const customUrl = (urlInput.value || '').trim();
          if (customUrl) {
            next.videoUrl = customUrl;
          }
        }

        if (!canContinue()) return;
        statusText('正在儲存設定…');
        await settingsRef.set({
          enabled: next.enabled,
          videoUrl: next.videoUrl,
          storagePath: '',
          overlayOpacity: next.overlayOpacity,
          updatedAt: window.firebase.firestore.FieldValue.serverTimestamp(),
          updatedBy: user.email
        });
        if (C.cacheKey) try { localStorage.setItem(C.cacheKey, JSON.stringify(next)); } catch (_) {}
        saved = normalize(next);
        committing = false;
        if (version === operationVersion) closeEditor();
        else if (!editing) applyAppearance(saved);
      } catch (error) {
        if (version === operationVersion && editing) {
          statusText(error.message || '儲存失敗，請重試。', true);
        }
      } finally {
        if (version === operationVersion) {
          busy = false;
          committing = false;
          updateControls();
        }
      }
    }

    urlInput.addEventListener('input', () => {
      const val = urlInput.value.trim();
      clearPreviewFile();
      if (val) {
        draft.videoUrl = val;
        draft.enabled = true;
        enabledInput.checked = true;
      } else {
        draft.videoUrl = saved.videoUrl;
      }
      renderDraft();
      updateControls();
    });

    editButton.addEventListener('click', () => { if (editing) closeEditor(); else openEditor(); });
    fileInput.addEventListener('change', chooseFile);
    enabledInput.addEventListener('change', () => {
      if (!editing || !authorized() || busy) return;
      draft.enabled = enabledInput.checked;
      renderDraft();
    });
    opacityInput.addEventListener('input', () => {
      if (!editing || !authorized() || busy) return;
      draft.overlayOpacity = Number(opacityInput.value) / 100;
      updateControls();
      renderDraft();
    });
    panel.addEventListener('click', async event => {
      const action = event.target.closest('[data-home-action]')?.dataset.homeAction;
      if (action === 'cancel' || action === 'close') closeEditor();
      if (action === 'save') saveAppearance();
      if (action === 'reset' && !busy && authorized()) {
        draft = { ...DEFAULT };
        urlInput.value = '';
        renderDraft();
        clearPreviewFile();
        updateControls();
      }
      if (action === 'copy-url') {
        const link = copyBtn.dataset.url || '';
        if (!link) return;
        try {
          await navigator.clipboard.writeText(link);
          const original = copyBtn.textContent;
          copyBtn.textContent = '已複製！';
          setTimeout(() => { copyBtn.textContent = original; }, 2000);
        } catch (_) {
          statusText('複製失敗，請手動複製。', true);
        }
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && editing && !committing) { event.preventDefault(); closeEditor(); }
    });
    window.addEventListener('clc-admin-changed', refreshPermission);
    window.auth.onAuthStateChanged(refreshPermission);
    const motionChanged = () => { if (!editing) applyAppearance(saved); };
    if (typeof reducedMotion.addEventListener === 'function') reducedMotion.addEventListener('change', motionChanged);
    else reducedMotion.addListener(motionChanged);
    document.addEventListener('visibilitychange', () => {
      if (!activePlayer) return;
      if (document.hidden) {
        if (activePlayer.tagName && activePlayer.tagName.toLowerCase() === 'video') activePlayer.pause();
      } else {
        if (activePlayer.tagName && activePlayer.tagName.toLowerCase() === 'video') {
          const playing = activePlayer.play();
          if (playing?.catch) playing.catch(() => hideBackground());
        }
      }
    });
    refreshPermission();

    let loadTimedOut = false;
    const loadTimer = setTimeout(() => {
      loadTimedOut = true;
      if (editing) statusText('讀取設定逾時，請重新整理後再編輯。原有首頁仍可使用。', true);
    }, 15000);
    if (C.cacheKey) try { const c = localStorage.getItem(C.cacheKey); if (c) { saved = normalize(JSON.parse(c)); applyAppearance(saved); } } catch (_) {}
    settingsRef.get({ source: 'server' }).then(snapshot => {
      clearTimeout(loadTimer);
      saved = normalize(snapshot.exists ? snapshot.data() : null);
      loaded = true;
      if (editing) {
        if (!dirty) {
          draft = { ...saved };
          renderDraft();
          statusText('調整會立即預覽，按「儲存套用」才會發布。');
        } else if (loadTimedOut) statusText('已重新取得設定，可以儲存目前的預覽。');
        updateControls();
      } else applyAppearance(saved);
      if (!activePlayer) pageReady(); // 沒有背景影片：不用等
    }).catch(() => {
      clearTimeout(loadTimer);
      pageReady();
      if (editing) statusText('無法讀取目前設定，請重新整理後再試；原有首頁仍可使用。', true);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
