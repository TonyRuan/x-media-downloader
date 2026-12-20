/* global chrome, XMD */
(function () {
  "use strict";

  var CHECK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="m5 12.2 4.2 4.2L19 6.8"/></svg>';
  var PLAY_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">' +
    '<path fill="#fff" d="M8.2 5.9c0-.8.9-1.3 1.6-.9l9 5.6c.7.4.7 1.4 0 1.8l-9 5.6c-.7.4-1.6-.1-1.6-.9V5.9Z"/></svg>';
  var MEDIA_ICON = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">' +
    '<path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M4.5 5.5h15v13h-15z"/>' +
    '<path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="m5.5 16.5 4.2-4.2 3.1 3.1 2.1-2.1 3.6 3.6"/>' +
    '<circle cx="9" cy="9" r="1.35" fill="currentColor"/></svg>';
  var WARNING_ICON = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">' +
    '<path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M12 3.4 21 20H3L12 3.4Z"/>' +
    '<path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" d="M12 9.2v4.6M12 17.2v.1"/></svg>';

  var state = {
    currentTab: null,
    settings: XMD.normalizeSettings(null),
    parsed: null,
    pending: null,
    tweet: null,
    selected: new Set(),
    quality: "best",
    view: "loading",
    loading: false,
    downloading: false,
    loadToken: 0
  };

  var loadingState = document.getElementById("loadingState");
  var messageState = document.getElementById("messageState");
  var messageIcon = document.getElementById("messageIcon");
  var tweetView = document.getElementById("tweetView");
  var actionBar = document.getElementById("actionBar");
  var linkSection = document.getElementById("linkSection");
  var messageTitle = document.getElementById("messageTitle");
  var messageText = document.getElementById("messageText");
  var retryButton = document.getElementById("retryButton");
  var refreshButton = document.getElementById("refreshButton");
  var openPostButton = document.getElementById("openPostButton");
  var tweetHandle = document.getElementById("tweetHandle");
  var tweetDate = document.getElementById("tweetDate");
  var tweetText = document.getElementById("tweetText");
  var quoteNote = document.getElementById("quoteNote");
  var mediaCount = document.getElementById("mediaCount");
  var mediaGrid = document.getElementById("mediaGrid");
  var selectAll = document.getElementById("selectAll");
  var qualitySelect = document.getElementById("qualitySelect");
  var selectionHint = document.getElementById("selectionHint");
  var downloadButton = document.getElementById("downloadButton");
  var downloadButtonLabel = document.getElementById("downloadButtonLabel");
  var linkForm = document.getElementById("linkForm");
  var linkInput = document.getElementById("linkInput");
  var linkError = document.getElementById("linkError");
  var extractButton = document.getElementById("extractButton");
  var settingsButton = document.getElementById("settingsButton");
  var settingsPanel = document.getElementById("settingsPanel");
  var closeSettings = document.getElementById("closeSettings");
  var folderInput = document.getElementById("folderInput");
  var subfolderToggle = document.getElementById("subfolderToggle");
  var defaultQuality = document.getElementById("defaultQuality");
  var gifAsGifToggle = document.getElementById("gifAsGifToggle");
  var showButtonsToggle = document.getElementById("showButtonsToggle");
  var hoverButtonToggle = document.getElementById("hoverButtonToggle");
  var resetSettings = document.getElementById("resetSettings");
  var saveSettings = document.getElementById("saveSettings");
  var popupToast = document.getElementById("popupToast");
  var toastTimer = 0;

  function sendMessage(message) {
    return new Promise(function (resolve, reject) {
      try {
        chrome.runtime.sendMessage(message, function (response) {
          var error = chrome.runtime.lastError;
          if (error) {
            reject(new Error(error.message));
            return;
          }
          resolve(response);
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  function setView(name) {
    state.view = name;
    loadingState.hidden = name !== "loading";
    tweetView.hidden = name !== "tweet";
    actionBar.hidden = name !== "tweet";
    messageState.hidden = name !== "message" && name !== "start";
    linkSection.hidden = name !== "start" && name !== "message";
  }

  function showToast(message, isError, duration) {
    popupToast.textContent = String(message || "");
    popupToast.className = "popup-toast" + (isError ? " error" : "");
    popupToast.dataset.visible = "1";
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      popupToast.dataset.visible = "0";
    }, duration || (isError ? 4200 : 2600));
  }

  function friendlyError(error) {
    var code = error && error.code;
    var message = error && error.message ? error.message : "";
    if (code === "NO_MEDIA") {
      return "这条推文没有可下载的媒体。如果视频还没加载，请先在 X 中播放一次再重试。";
    }
    if (code === "NOT_FOUND") {
      return "推文不可见、已删除或受保护。受保护推文需要在已登录的当前页面中捕获。";
    }
    if (code === "FETCH_FAILED") {
      return "无法连接 X 获取推文信息，请检查网络后重试。";
    }
    if (code === "BAD_URL") return "请输入有效的 X / Twitter 推文链接。";
    if (code === "BAD_RESPONSE") return "X 返回了无法识别的数据，请稍后重试。";
    if (code === "DOWNLOAD_FAILED") return "下载未能启动，请检查浏览器下载权限后重试。";
    if (code === "NO_VARIANT") return "这条视频没有可下载的 MP4 版本。";
    if (/context invalidated|Receiving end does not exist/i.test(message)) {
      return "扩展已更新或重新加载，请刷新 X 页面后再试。";
    }
    return message || "读取失败，请刷新 X 页面后重试。";
  }

  function isXPage(url) {
    try {
      return /^(?:www\.|mobile\.|pro\.)?(?:x|twitter)\.com$/i.test(new URL(url).hostname);
    } catch (error) {
      return false;
    }
  }

  function tabMatchesParsed(parsed) {
    var tabParsed = state.currentTab && XMD.parseTweetInput(state.currentTab.url || "");
    return !!(tabParsed && parsed && tabParsed.id === parsed.id);
  }

  async function readSettings() {
    try {
      var result = await chrome.storage.sync.get("xmdSettings");
      return XMD.normalizeSettings(result && result.xmdSettings);
    } catch (error) {
      return XMD.normalizeSettings(null);
    }
  }

  function fillQualityOptions(select, selectedValue) {
    select.replaceChildren();
    XMD.QUALITY_OPTIONS.forEach(function (option) {
      var node = document.createElement("option");
      node.value = option.value;
      node.textContent = option.label;
      select.appendChild(node);
    });
    select.value = XMD.QUALITY_VALUES.indexOf(String(selectedValue)) >= 0
      ? String(selectedValue)
      : "best";
  }

  function setLinkError(text) {
    linkError.textContent = text || "";
    linkError.hidden = !text;
    linkInput.classList.toggle("invalid", !!text);
  }

  function showStartState() {
    state.tweet = null;
    state.parsed = null;
    state.pending = null;
    state.loading = false;
    state.selected = new Set();

    var onX = state.currentTab && isXPage(state.currentTab.url || "");
    messageState.classList.add("is-info");
    messageIcon.innerHTML = MEDIA_ICON;
    messageTitle.textContent = onX ? "打开一条推文" : "粘贴推文链接";
    messageText.textContent = onX
      ? "打开包含图片或视频的推文详情页，或直接粘贴一条 X 推文链接。含媒体的推文操作栏也会出现下载按钮。"
      : "在 x.com 打开推文后点击扩展图标，或直接粘贴一条公开推文链接。";
    retryButton.hidden = true;
    refreshButton.hidden = true;
    openPostButton.hidden = true;
    setLinkError("");
    setView("start");
  }

  function showErrorState(parsed, error) {
    state.tweet = null;
    state.selected = new Set();
    state.pending = parsed || null;
    messageState.classList.remove("is-info");
    messageIcon.innerHTML = WARNING_ICON;

    var code = error && error.code;
    if (code === "NO_MEDIA") {
      messageTitle.textContent = "没有找到可下载的媒体";
    } else if (code === "NOT_FOUND") {
      messageTitle.textContent = "无法读取这条推文";
    } else if (code === "BAD_URL") {
      messageTitle.textContent = "链接格式不正确";
    } else if (code === "FETCH_FAILED") {
      messageTitle.textContent = "连接 X 失败";
    } else {
      messageTitle.textContent = "读取推文失败";
    }

    messageText.textContent = friendlyError(error);
    retryButton.hidden = !parsed;
    refreshButton.hidden = !(parsed && tabMatchesParsed(parsed));
    openPostButton.hidden = !parsed;
    if (parsed) {
      openPostButton.dataset.url = parsed.url;
      linkInput.value = parsed.url;
    } else {
      openPostButton.dataset.url = "";
    }
    setLinkError("");
    setView("message");
    if (error) console.warn("[XMD] Could not load post:", error);
  }

  function setLoadingState(parsed) {
    state.pending = parsed || null;
    state.loading = true;
    setView("loading");
  }

  function extractVideoQualities() {
    var qualities = Object.create(null);
    (state.tweet ? state.tweet.media : []).forEach(function (media) {
      if (media.kind === "photo") return;
      (media.variants || []).forEach(function (variant) {
        var side = XMD.variantShortSide(variant);
        if (side > 0) qualities[side] = true;
      });
    });
    return Object.keys(qualities).map(Number).sort(function (a, b) {
      return b - a;
    });
  }

  function tuneQualityOptions() {
    var qualities = extractVideoQualities();
    var field = qualitySelect.closest(".quality-field");
    if (!qualities.length) {
      field.hidden = true;
      state.quality = "best";
      return;
    }

    var maxQuality = qualities[0];
    var bestOption = "最高画质 · " + XMD.qualityLabel(maxQuality, maxQuality);
    var options = [{ value: "best", label: bestOption }];
    qualities.slice(1).forEach(function (quality) {
      options.push({
        value: String(quality),
        label: XMD.qualityLabel(quality, quality)
      });
    });

    qualitySelect.replaceChildren();
    options.forEach(function (option) {
      var node = document.createElement("option");
      node.value = option.value;
      node.textContent = option.label;
      qualitySelect.appendChild(node);
    });

    var settingsQuality = String(state.settings.quality || "best");
    var preferred = options.some(function (option) {
      return option.value === settingsQuality;
    }) ? settingsQuality : "best";
    qualitySelect.value = preferred;
    state.quality = preferred;
    field.hidden = false;
  }

  function badgeText(media) {
    if (media.kind === "photo") return "图片";
    if (media.kind === "gif") return "GIF";
    var variant = XMD.selectVariant(media, state.quality);
    return variant ? "视频 · " + variant.label : "视频";
  }

  function showPlaceholder(card, image) {
    if (image && image.parentNode) image.remove();
    var placeholder = document.createElement("span");
    placeholder.className = "media-placeholder";
    placeholder.innerHTML = MEDIA_ICON;
    var scrim = card.querySelector(".media-scrim");
    if (scrim) card.insertBefore(placeholder, scrim);
    else card.insertBefore(placeholder, card.firstChild);
  }

  function createMediaCard(media, index) {
    var card = document.createElement("button");
    card.type = "button";
    card.className = "media-card";
    card.dataset.key = media.key;
    card.setAttribute("aria-pressed", state.selected.has(media.key) ? "true" : "false");

    var thumbnail = XMD.mediaThumbnail(media);
    if (thumbnail) {
      var image = document.createElement("img");
      image.src = thumbnail;
      image.alt = media.altText || ("媒体 " + (index + 1));
      image.loading = "lazy";
      image.decoding = "async";
      image.draggable = false;
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", function () {
        showPlaceholder(card, image);
      });
      card.appendChild(image);
    } else {
      showPlaceholder(card, null);
    }

    var scrim = document.createElement("span");
    scrim.className = "media-scrim";
    card.appendChild(scrim);

    var check = document.createElement("span");
    check.className = "media-check";
    check.innerHTML = CHECK_ICON;
    card.appendChild(check);

    if (media.fromQuote) {
      var quoteBadge = document.createElement("span");
      quoteBadge.className = "quote-badge";
      quoteBadge.textContent = "引用";
      card.appendChild(quoteBadge);
    }

    if (media.kind !== "photo") {
      var play = document.createElement("span");
      play.className = "play-badge";
      play.innerHTML = PLAY_ICON;
      card.appendChild(play);
    }

    var duration = XMD.formatDuration(media.durationMs);
    if (duration) {
      var durationBadge = document.createElement("span");
      durationBadge.className = "duration-badge";
      durationBadge.textContent = duration;
      card.appendChild(durationBadge);
    }

    var typeBadge = document.createElement("span");
    typeBadge.className = "type-badge";
    typeBadge.textContent = badgeText(media);
    card.appendChild(typeBadge);

    var label = "选择" + (media.kind === "photo" ? "图片" : media.kind === "gif" ? "GIF" : "视频") +
      " " + (index + 1);
    if (media.kind !== "photo") {
      var variant = XMD.selectVariant(media, state.quality);
      if (variant) label += "，" + variant.label;
    }
    if (media.fromQuote) label += "，来自引用推文";
    card.setAttribute("aria-label", label);
    card.title = media.altText || label;

    card.addEventListener("click", function () {
      if (state.selected.has(media.key)) state.selected.delete(media.key);
      else state.selected.add(media.key);
      card.setAttribute("aria-pressed", state.selected.has(media.key) ? "true" : "false");
      syncSelection();
    });

    return card;
  }

  function renderMediaGrid() {
    if (!state.tweet) return;
    mediaGrid.replaceChildren();
    state.tweet.media.forEach(function (media, index) {
      mediaGrid.appendChild(createMediaCard(media, index));
    });
    syncSelection();
  }

  function syncSelection() {
    var total = state.tweet ? state.tweet.media.length : 0;
    var count = state.selected.size;
    selectAll.checked = total > 0 && count === total;
    selectAll.indeterminate = count > 0 && count < total;

    var videoCount = 0;
    if (state.tweet) {
      state.tweet.media.forEach(function (media) {
        if (media.kind !== "photo" && state.selected.has(media.key)) videoCount += 1;
      });
    }

    if (!total) {
      selectionHint.textContent = "";
    } else {
      selectionHint.textContent = count
        ? "已选 " + count + "/" + total + (videoCount ? " · " + videoCount + " 个视频/GIF" : "")
        : "请选择媒体";
    }

    downloadButton.disabled = state.downloading || count === 0;
    if (state.downloading) {
      downloadButtonLabel.textContent = "正在处理媒体…";
    } else if (count) {
      downloadButtonLabel.textContent = "下载选中媒体 (" + count + ")";
    } else {
      downloadButtonLabel.textContent = "下载选中媒体";
    }
  }

  function showTweet(tweet) {
    state.tweet = tweet;
    state.loading = false;
    state.downloading = false;

    var handle = (tweet.author && tweet.author.screenName) ||
      (state.parsed && state.parsed.handle) || "x";
    tweetHandle.textContent = "@" + handle;
    var date = XMD.formatDate(tweet.createdAt);
    tweetDate.textContent = date;
    tweetDate.hidden = !date;

    tweetText.textContent = tweet.text || "";
    tweetText.hidden = !tweet.text;
    quoteNote.hidden = !tweet.media.some(function (media) {
      return media.fromQuote;
    });

    mediaCount.textContent = String(tweet.media.length);
    state.selected = new Set(tweet.media.map(function (media) {
      return media.key;
    }));

    tuneQualityOptions();
    renderMediaGrid();
    linkInput.value = tweet.url || (state.parsed && state.parsed.url) || "";
    setLinkError("");
    setView("tweet");
    extractButton.disabled = false;
  }

  async function loadTweet(parsed, options) {
    options = options || {};
    if (!parsed || !parsed.id) {
      showToast("推文链接无效。", true);
      return;
    }

    var token = state.loadToken + 1;
    state.loadToken = token;
    state.parsed = parsed;
    state.pending = parsed;
    state.loading = true;
    if (!options.silent) setLoadingState(parsed);
    setLinkError("");

    try {
      var lookup = await sendMessage({ type: "GET_TWEET", id: parsed.id });
      if (token !== state.loadToken) return;
      var tweet = lookup && lookup.ok ? lookup.tweet : null;

      if (!tweet || !tweet.media || !tweet.media.length) {
        var resolved = await sendMessage({
          type: "RESOLVE_TWEET",
          input: {
            id: parsed.id,
            handle: parsed.handle,
            url: parsed.url
          }
        });
        if (token !== state.loadToken) return;
        if (!resolved || !resolved.ok) {
          var resolveError = new Error(resolved && resolved.error ? resolved.error : "Failed to load post.");
          resolveError.code = resolved && resolved.code;
          throw resolveError;
        }
        tweet = resolved.tweet;
      }

      if (!tweet || !tweet.media || !tweet.media.length) {
        throw Object.assign(new Error("No downloadable media."), { code: "NO_MEDIA" });
      }
      if (token !== state.loadToken) return;
      showTweet(tweet);
    } catch (error) {
      if (token !== state.loadToken) return;
      showErrorState(parsed, error);
    } finally {
      if (token === state.loadToken) {
        state.loading = false;
        extractButton.disabled = false;
      }
    }
  }

  async function downloadSelected() {
    if (state.downloading || !state.tweet) return;
    var media = state.tweet.media.filter(function (item) {
      return state.selected.has(item.key);
    });
    if (!media.length) {
      showToast("请先选择要下载的媒体。", true);
      return;
    }

    state.downloading = true;
    syncSelection();
    if (state.settings.gifAsGif && media.some(function (item) {
      return item.kind === "gif";
    })) {
      showToast("正在转换为 GIF，请稍候…", false, 60000);
    }

    try {
      var result = await sendMessage({
        type: "DOWNLOAD_TWEET_MEDIA",
        tweetId: state.tweet.id,
        tweet: state.tweet,
        keys: media.map(function (item) {
          return item.key;
        }),
        quality: state.quality
      });
      if (!result || !result.ok) {
        var error = new Error(result && result.error ? result.error : "Download failed.");
        error.code = result && result.code;
        throw error;
      }
      if (result.errors && result.errors.length) {
        showToast("已开始下载 " + result.count + " 个文件，部分媒体失败。", true);
      } else if (result.warnings && result.warnings.length) {
        showToast(result.warnings[0], true);
      } else {
        showToast("已开始下载 " + result.count + " 个文件");
      }
    } catch (error) {
      showToast(friendlyError(error), true);
    } finally {
      state.downloading = false;
      syncSelection();
    }
  }

  function openSettingsPanel() {
    folderInput.value = state.settings.folder;
    subfolderToggle.checked = state.settings.subfolder;
    folderInput.disabled = !state.settings.subfolder;
    gifAsGifToggle.checked = state.settings.gifAsGif;
    showButtonsToggle.checked = state.settings.showButtons;
    hoverButtonToggle.checked = state.settings.hoverButton;
    fillQualityOptions(defaultQuality, state.settings.quality);
    settingsPanel.hidden = false;
    window.setTimeout(function () {
      if (!folderInput.disabled) folderInput.focus();
      else closeSettings.focus();
    }, 20);
  }

  function closeSettingsPanel() {
    settingsPanel.hidden = true;
    settingsButton.focus();
  }

  async function saveSettingsPanel() {
    saveSettings.disabled = true;
    try {
      var next = XMD.normalizeSettings({
        folder: folderInput.value,
        subfolder: subfolderToggle.checked,
        quality: defaultQuality.value,
        gifAsGif: gifAsGifToggle.checked,
        showButtons: showButtonsToggle.checked,
        hoverButton: hoverButtonToggle.checked
      });
      var result = await sendMessage({ type: "SAVE_SETTINGS", settings: next });
      if (!result || !result.ok) {
        throw new Error(result && result.error ? result.error : "Save failed.");
      }
      state.settings = XMD.normalizeSettings(result.settings || next);
      folderInput.value = state.settings.folder;
      settingsPanel.hidden = true;
      showToast("设置已保存");
    } catch (error) {
      showToast(friendlyError(error), true);
    } finally {
      saveSettings.disabled = false;
    }
  }

  function bindEvents() {
    settingsButton.addEventListener("click", openSettingsPanel);
    closeSettings.addEventListener("click", closeSettingsPanel);
    resetSettings.addEventListener("click", function () {
      var defaults = XMD.DEFAULT_SETTINGS;
      folderInput.value = defaults.folder;
      subfolderToggle.checked = defaults.subfolder;
      folderInput.disabled = !defaults.subfolder;
      gifAsGifToggle.checked = defaults.gifAsGif;
      showButtonsToggle.checked = defaults.showButtons;
      hoverButtonToggle.checked = defaults.hoverButton;
      fillQualityOptions(defaultQuality, defaults.quality);
    });
    saveSettings.addEventListener("click", saveSettingsPanel);
    settingsPanel.addEventListener("click", function (event) {
      if (event.target === settingsPanel) closeSettingsPanel();
    });
    folderInput.addEventListener("input", function () {
      if (folderInput.value.trim()) {
        folderInput.classList.remove("invalid");
      }
    });
    subfolderToggle.addEventListener("change", function () {
      folderInput.disabled = !subfolderToggle.checked;
      if (!folderInput.disabled) folderInput.focus();
    });

    linkInput.addEventListener("input", function () {
      setLinkError("");
    });
    linkForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var parsed = XMD.parseTweetInput(linkInput.value);
      if (!parsed) {
        setLinkError("请输入有效的 X / Twitter 推文链接。");
        linkInput.focus();
        return;
      }
      setLinkError("");
      extractButton.disabled = true;
      loadTweet(parsed, { fromLink: true });
    });

    retryButton.addEventListener("click", function () {
      if (state.pending) loadTweet(state.pending);
    });
    refreshButton.addEventListener("click", function () {
      if (state.currentTab && state.currentTab.id != null) {
        chrome.tabs.reload(state.currentTab.id, {}, function () {
          void chrome.runtime.lastError;
        });
        window.close();
      }
    });
    openPostButton.addEventListener("click", function () {
      var url = openPostButton.dataset.url || (state.pending && state.pending.url);
      if (url) {
        chrome.tabs.create({ url: url }, function () {
          void chrome.runtime.lastError;
        });
      }
    });

    selectAll.addEventListener("change", function () {
      if (!state.tweet) return;
      if (selectAll.checked) {
        state.selected = new Set(state.tweet.media.map(function (media) {
          return media.key;
        }));
      } else {
        state.selected.clear();
      }
      mediaGrid.querySelectorAll(".media-card").forEach(function (card) {
        card.setAttribute("aria-pressed", state.selected.has(card.dataset.key) ? "true" : "false");
      });
      syncSelection();
    });

    qualitySelect.addEventListener("change", function () {
      state.quality = qualitySelect.value;
      renderMediaGrid();
    });

    downloadButton.addEventListener("click", downloadSelected);

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !settingsPanel.hidden) closeSettingsPanel();
    });

    chrome.runtime.onMessage.addListener(function (message) {
      if (!message || message.type !== "TWEETS_CACHED") return false;
      var pendingId = state.pending && state.pending.id;
      if (!pendingId || !Array.isArray(message.ids) || message.ids.indexOf(pendingId) === -1) {
        return false;
      }
      if (!state.tweet && (state.view === "message" || state.view === "loading")) {
        loadTweet(state.pending, { silent: true });
      }
      return false;
    });
  }

  async function getActiveTab() {
    try {
      var tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      return tabs && tabs[0] ? tabs[0] : null;
    } catch (error) {
      return null;
    }
  }

  async function init() {
    bindEvents();
    state.settings = await readSettings();
    fillQualityOptions(defaultQuality, state.settings.quality);
    fillQualityOptions(qualitySelect, state.settings.quality);
    state.currentTab = await getActiveTab();

    var parsed = state.currentTab && XMD.parseTweetInput(state.currentTab.url || "");
    if (parsed) {
      await loadTweet(parsed);
    } else {
      showStartState();
    }
  }

  init().catch(function (error) {
    showErrorState(null, error);
  });
})();
