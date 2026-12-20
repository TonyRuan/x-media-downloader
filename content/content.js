/* global chrome, XMD */
(function () {
  "use strict";

  var ACTION_CLASS = "xmd-action";
  var FLOAT_CLASS = "xmd-media-float";
  var FLOAT_SIZE = 30;
  var FLOAT_INSET = 8;
  var settings = XMD.normalizeSettings(null);
  var scanScheduled = false;
  var toastTimer = 0;
  var floatButton = null;
  var floatInfo = null;
  var floatHideTimer = 0;
  var floatPositionFrame = 0;

  var ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
    '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 3.5v10.2m0 0 3.6-3.6M12 13.7 8.4 10.1M5 15.7v3.1a1.7 1.7 0 0 0 1.7 1.7h10.6a1.7 1.7 0 0 0 1.7-1.7v-3.1"/>' +
    "</svg><span class=\"xmd-sr-only\">下载此推文的媒体</span>";
  var FLOAT_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">' +
    '<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" d="M12 3.8v10.3m0 0 3.7-3.7M12 14.1l-3.7-3.7M5.4 16.2v2.9a1.5 1.5 0 0 0 1.5 1.5h10.2a1.5 1.5 0 0 0 1.5-1.5v-2.9"/>' +
    "</svg><span class=\"xmd-sr-only\">下载此媒体</span>";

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

  function loadSettings() {
    return chrome.storage.sync.get("xmdSettings").then(function (result) {
      settings = XMD.normalizeSettings(result && result.xmdSettings);
      return settings;
    }).catch(function () {
      return settings;
    });
  }

  function stopEvent(event) {
    event.preventDefault();
    event.stopPropagation();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
  }

  function showToast(message, isError, duration) {
    var toast = document.getElementById("xmd-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "xmd-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.documentElement.appendChild(toast);
    }
    toast.textContent = String(message || "");
    toast.className = "xmd-toast" + (isError ? " xmd-toast-error" : "");
    toast.dataset.visible = "1";
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.dataset.visible = "0";
    }, duration || (isError ? 4200 : 2800));
  }

  function friendlyError(error) {
    var code = error && error.code;
    var message = error && error.message ? error.message : "";
    if (code === "NO_MEDIA") return "没有找到可下载的媒体，请刷新页面后再试。";
    if (code === "NOT_FOUND") return "这条推文不可见、已删除或受保护。";
    if (code === "FETCH_FAILED") return "无法读取推文。请刷新 X 页面后再试。";
    if (code === "DOWNLOAD_FAILED") return "下载未能启动，请稍后重试。";
    if (code === "NO_VARIANT") return "这条视频没有可下载的 MP4 版本。";
    if (code === "AMBIGUOUS_MEDIA") return "无法确定是哪一个媒体，请点击扩展图标手动选择。";
    if (/context invalidated|Receiving end does not exist/i.test(message)) {
      return "扩展已更新或重新加载，请刷新 X 页面。";
    }
    return message || "操作失败，请稍后重试。";
  }

  function sameArticle(element, article) {
    return element && element.closest('article[data-testid="tweet"], article') === article;
  }

  function tweetFromArticle(article) {
    if (!article) return null;
    var times = article.querySelectorAll("time");
    for (var index = 0; index < times.length; index += 1) {
      var time = times[index];
      if (!sameArticle(time, article)) continue;
      if (time.closest('[data-testid="quoteTweet"], [data-testid="quote-tweet"]')) continue;
      var timeLink = time.closest('a[href*="/status/"]');
      if (!timeLink) continue;
      var parsedTime = XMD.parseTweetInput(timeLink.href);
      if (parsedTime) return parsedTime;
    }

    var links = article.querySelectorAll('a[href*="/status/"]');
    for (var linkIndex = 0; linkIndex < links.length; linkIndex += 1) {
      var link = links[linkIndex];
      if (!sameArticle(link, article)) continue;
      if (link.closest('[data-testid="quoteTweet"], [data-testid="quote-tweet"]')) continue;
      if (/\/(?:photo|video|analytics)(?:\/|$)/.test(link.pathname)) continue;
      var parsedLink = XMD.parseTweetInput(link.href);
      if (parsedLink) return parsedLink;
    }

    if (/\/status(?:es)?\/\d+/.test(location.pathname)) {
      return XMD.parseTweetInput(location.href);
    }
    return null;
  }

  function hasDomMedia(article) {
    if (!article) return false;
    return !!article.querySelector(
      '[data-testid="tweetPhoto"], ' +
      '[data-testid="videoPlayer"], ' +
      '[data-testid="videoComponent"], ' +
      'video, ' +
      'img[src*="pbs.twimg.com/media/"], ' +
      'img[src*="pbs.twimg.com/amplify_video_thumb/"], ' +
      'img[src*="pbs.twimg.com/ext_tw_video_thumb/"], ' +
      'img[src*="pbs.twimg.com/tweet_video_thumb/"]'
    );
  }

  function findActionGroup(article) {
    var groups = article.querySelectorAll('div[role="group"]');
    for (var index = 0; index < groups.length; index += 1) {
      var group = groups[index];
      if (group.querySelector(
        '[data-testid="reply"], [data-testid="retweet"], ' +
        '[data-testid="like"], [data-testid="bookmark"], ' +
        '[data-engagement-action="reply"], [data-engagement-action="retweet"], ' +
        '[data-engagement-action="like"], [data-engagement-action="bookmark"], ' +
        'button[aria-label*="Reply" i], button[aria-label*="Like" i], ' +
        'button[aria-label*="Repost" i], button[aria-label*="Bookmark" i]'
      )) {
        return group;
      }
    }
    return groups.length ? groups[groups.length - 1] : null;
  }

  function setBusy(button, busy) {
    if (!button) return;
    button.dataset.state = busy ? "busy" : "";
    button.disabled = busy;
    button.setAttribute("aria-busy", busy ? "true" : "false");
  }

  async function getTweetForParsed(parsed) {
    var lookup = await sendMessage({ type: "GET_TWEET", id: parsed.id });
    var tweet = lookup && lookup.tweet;
    if (!tweet || !tweet.media || !tweet.media.length) {
      var resolved = await sendMessage({
        type: "RESOLVE_TWEET",
        input: {
          id: parsed.id,
          handle: parsed.handle,
          url: parsed.url
        }
      });
      if (!resolved || !resolved.ok) {
        var resolveError = new Error(resolved && resolved.error ? resolved.error : "未找到媒体。");
        resolveError.code = resolved && resolved.code;
        throw resolveError;
      }
      tweet = resolved.tweet;
    }

    if (!tweet || !tweet.media || !tweet.media.length) {
      throw Object.assign(new Error("没有找到可下载的媒体。"), { code: "NO_MEDIA" });
    }
    return tweet;
  }

  async function downloadArticle(article, button) {
    if (button && button.dataset.state === "busy") return;
    var parsed = tweetFromArticle(article);
    if (!parsed) {
      showToast("没有找到这条推文的链接。", true);
      return;
    }

    setBusy(button, true);
    try {
      var tweet = await getTweetForParsed(parsed);
      if (settings.gifAsGif && tweet.media.some(function (media) {
        return media.kind === "gif";
      })) {
        showToast("正在转换为 GIF，请稍候…", false, 60000);
      }
      var result = await sendMessage({
        type: "DOWNLOAD_TWEET_MEDIA",
        tweetId: parsed.id,
        tweet: tweet,
        quality: settings.quality
      });
      if (!result || !result.ok) {
        var downloadError = new Error(result && result.error ? result.error : "下载失败。");
        downloadError.code = result && result.code;
        throw downloadError;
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
      setBusy(button, false);
    }
  }

  function createActionButton(article) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = ACTION_CLASS;
    button.title = "下载此推文的图片、视频和 GIF";
    button.setAttribute("aria-label", "下载此推文的图片、视频和 GIF");
    button.innerHTML = ICON;

    ["pointerdown", "mousedown", "mouseup", "touchstart"].forEach(function (type) {
      button.addEventListener(type, function (event) {
        event.stopPropagation();
      }, true);
    });

    button.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") event.stopPropagation();
    }, true);

    button.addEventListener("click", function (event) {
      stopEvent(event);
      downloadArticle(article, button);
    }, true);

    return button;
  }

  function clearFloatHideTimer() {
    clearTimeout(floatHideTimer);
    floatHideTimer = 0;
  }

  function hideFloat() {
    clearFloatHideTimer();
    floatInfo = null;
    if (floatButton) {
      floatButton.dataset.visible = "0";
      floatButton.setAttribute("aria-hidden", "true");
    }
  }

  function scheduleFloatHide() {
    clearFloatHideTimer();
    floatHideTimer = window.setTimeout(hideFloat, 90);
  }

  function ensureFloatButton() {
    if (floatButton && floatButton.isConnected) return floatButton;

    var button = document.createElement("button");
    button.type = "button";
    button.id = "xmd-media-float";
    button.className = FLOAT_CLASS;
    button.dataset.visible = "0";
    button.dataset.state = "";
    button.tabIndex = -1;
    button.title = "下载此媒体";
    button.setAttribute("aria-label", "下载此媒体");
    button.setAttribute("aria-hidden", "true");
    button.innerHTML = FLOAT_ICON;

    ["pointerdown", "mousedown", "mouseup", "touchstart"].forEach(function (type) {
      button.addEventListener(type, function (event) {
        event.stopPropagation();
      }, true);
    });

    button.addEventListener("mouseenter", clearFloatHideTimer);
    button.addEventListener("mouseleave", scheduleFloatHide);
    button.addEventListener("click", function (event) {
      stopEvent(event);
      downloadFloatingMedia(button);
    }, true);

    (document.documentElement || document.body).appendChild(button);
    floatButton = button;
    return button;
  }

  function mediaHostRect(host) {
    if (!host || !host.isConnected || typeof host.getBoundingClientRect !== "function") {
      return null;
    }
    var rect = host.getBoundingClientRect();
    if (rect.width < 36 || rect.height < 36) return null;
    if (rect.bottom <= 0 || rect.right <= 0 ||
      rect.top >= window.innerHeight || rect.left >= window.innerWidth) {
      return null;
    }
    return rect;
  }

  function positionFloatButton(rect) {
    if (!floatButton || !rect) return;
    var right = Math.min(rect.right, window.innerWidth - 6);
    var bottom = Math.min(rect.bottom, window.innerHeight - 6);
    var left = Math.max(6, right - FLOAT_SIZE - FLOAT_INSET);
    var top = Math.max(6, bottom - FLOAT_SIZE - FLOAT_INSET);
    floatButton.style.left = Math.round(left) + "px";
    floatButton.style.top = Math.round(top) + "px";
  }

  function showFloatFor(info) {
    if (!settings.hoverButton || !info) return;
    var rect = mediaHostRect(info.host);
    if (!rect) {
      hideFloat();
      return;
    }

    var button = ensureFloatButton();
    floatInfo = info;
    clearFloatHideTimer();
    button.title = info.kindHint === "video" ? "下载此视频 / GIF" : "下载此图片";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-hidden", "false");
    positionFloatButton(rect);
    button.dataset.visible = "1";
  }

  function mediaImageSource(image) {
    if (!image) return "";
    var source = image.currentSrc || image.src || image.getAttribute("src") || "";
    return XMD.pbsMediaIdFromUrl(source) ? String(source) : "";
  }

  function videoFloatTarget(target, article) {
    var videoBox = target.closest(
      '[data-testid="videoPlayer"], [data-testid="videoComponent"], ' +
      '[data-testid="videoContainer"]'
    );
    var video = target.closest("video");
    if (!videoBox && !video) {
      // Current X covers the player with a transparent Play/Pause button, so
      // the hover target is an overlay inside the player rather than <video>.
      var overlay = target.closest(
        'button[aria-label*="Pause" i], button[aria-label*="Play" i], ' +
        'button[aria-label*="Mute" i], a[href*="/video/"]'
      );
      var scope = overlay && overlay.parentElement;
      for (var depth = 0; depth < 5 && scope; depth += 1, scope = scope.parentElement) {
        video = scope.querySelector("video");
        if (video) break;
        videoBox = scope.querySelector(
          '[data-testid="videoPlayer"], [data-testid="videoComponent"], ' +
          '[data-testid="videoContainer"]'
        );
        if (videoBox) break;
      }
    }
    if (!videoBox && !video) return null;

    var host = videoBox || (video && video.parentElement) || video;
    var videoElement = video || (videoBox && videoBox.querySelector("video"));
    var source = "";
    if (videoElement && videoElement.poster) source = videoElement.poster;

    if (!XMD.pbsMediaIdFromUrl(source) && host) {
      var poster = host.querySelector('img[src*="pbs.twimg.com/"]');
      source = mediaImageSource(poster);
    }

    if (!source && videoElement) {
      var current = videoElement.currentSrc || videoElement.src || "";
      if (XMD.pbsMediaIdFromUrl(current)) source = current;
    }

    return {
      host: host,
      article: article,
      sourceUrl: source,
      kindHint: "video"
    };
  }

  function photoFloatTarget(target, article) {
    var photoHost = target.closest('[data-testid="tweetPhoto"]');
    var image = target.closest("img");
    var linkedPhoto = target.closest('a[href*="/photo/"], a[href*="/video/"]');

    if (!image && photoHost) {
      image = photoHost.querySelector("img");
    }
    if (!image && linkedPhoto) {
      // Current X renders the photo link as a transparent overlay above the
      // image, so the <img> is a sibling inside the link's parent container.
      image = linkedPhoto.querySelector("img");
      if (!image && linkedPhoto.parentElement) {
        var candidates = linkedPhoto.parentElement.querySelectorAll(
          'img[src*="pbs.twimg.com/"]'
        );
        for (var index = 0; index < candidates.length; index += 1) {
          if (mediaImageSource(candidates[index])) {
            image = candidates[index];
            break;
          }
        }
      }
    }
    if (!image) return null;

    var source = mediaImageSource(image);
    if (!source) return null;

    var isVideoThumb = /(?:amplify_video_thumb|ext_tw_video_thumb|tweet_video_thumb)/.test(source);
    var host = photoHost ||
      image.closest('[data-testid="tweetPhoto"]') ||
      image.closest('a[href*="/photo/"], a[href*="/video/"]') ||
      image;

    return {
      host: host,
      article: article,
      sourceUrl: source,
      kindHint: isVideoThumb ? "video" : "photo"
    };
  }

  function findFloatTarget(target) {
    if (!settings.hoverButton) return null;
    if (!target || target.nodeType !== 1 || typeof target.closest !== "function") return null;
    if (target.closest("." + FLOAT_CLASS)) return null;

    var article = target.closest('article[data-testid="tweet"]') || target.closest("article") || null;
    if (!article && !XMD.parseTweetInput(location.href)) return null;

    return videoFloatTarget(target, article) || photoFloatTarget(target, article);
  }

  function onFloatMouseOver(event) {
    if (!settings.hoverButton) return;
    if (floatButton && (event.target === floatButton || floatButton.contains(event.target))) {
      clearFloatHideTimer();
      return;
    }
    if (!event.target || typeof event.target.closest !== "function") return;
    if (!event.target.closest(
      'img, video, [data-testid="tweetPhoto"], [data-testid="videoPlayer"], ' +
      '[data-testid="videoComponent"], [data-testid="videoContainer"], ' +
      'a[href*="/photo/"], a[href*="/video/"], ' +
      'button[aria-label*="Pause" i], button[aria-label*="Play" i], ' +
      'button[aria-label*="Mute" i]'
    )) {
      return;
    }

    var info = findFloatTarget(event.target);
    if (!info) return;
    showFloatFor(info);
  }

  function onFloatMouseOut(event) {
    if (!floatInfo || !floatInfo.host) return;
    if (!floatInfo.host.isConnected) {
      hideFloat();
      return;
    }
    if (!floatInfo.host.contains(event.target)) return;
    var related = event.relatedTarget;
    if (related && (floatInfo.host.contains(related) ||
      (floatButton && (related === floatButton || floatButton.contains(related))))) {
      return;
    }
    scheduleFloatHide();
  }

  function scheduleFloatPosition() {
    if (!floatInfo || floatPositionFrame) return;
    floatPositionFrame = window.requestAnimationFrame(function () {
      floatPositionFrame = 0;
      if (!floatInfo) return;
      var rect = mediaHostRect(floatInfo.host);
      if (!rect) {
        hideFloat();
        return;
      }
      positionFloatButton(rect);
    });
  }

  function applyHoverButtonSetting() {
    if (settings.hoverButton && floatButton) return;
    if (!settings.hoverButton) {
      hideFloat();
      if (floatButton) {
        floatButton.remove();
        floatButton = null;
      }
    }
  }

  async function downloadFloatingMedia(button) {
    if (!floatInfo || (button && button.dataset.state === "busy")) return;
    var info = floatInfo;
    var parsed = info.article
      ? tweetFromArticle(info.article)
      : XMD.parseTweetInput(location.href);
    if (!parsed) {
      showToast("没有找到这条推文的链接。", true);
      return;
    }

    setBusy(button, true);
    try {
      var tweet = await getTweetForParsed(parsed);
      var media = XMD.findMediaByDomUrl(tweet.media, info.sourceUrl, info.kindHint);
      if (!media) {
        throw Object.assign(new Error("无法确定是哪一个媒体。"), { code: "AMBIGUOUS_MEDIA" });
      }

      if (media.kind === "gif" && settings.gifAsGif) {
        showToast("正在转换为 GIF，请稍候…", false, 60000);
      }
      var result = await sendMessage({
        type: "DOWNLOAD_TWEET_MEDIA",
        tweetId: parsed.id,
        tweet: tweet,
        keys: [media.key],
        quality: settings.quality
      });
      if (!result || !result.ok) {
        var downloadError = new Error(result && result.error ? result.error : "下载失败。");
        downloadError.code = result && result.code;
        throw downloadError;
      }

      var typeLabel = media.kind === "photo"
        ? "1 张图片"
        : media.kind === "gif" ? "1 个 GIF" : "1 个视频";
      if (result.errors && result.errors.length) {
        showToast("下载未能启动，请稍后重试。", true);
      } else if (result.warnings && result.warnings.length) {
        showToast(result.warnings[0], true);
      } else {
        showToast("已开始下载 " + typeLabel);
        hideFloat();
      }
    } catch (error) {
      showToast(friendlyError(error), true);
    } finally {
      setBusy(button, false);
    }
  }

  function removeButtons() {
    document.querySelectorAll("." + ACTION_CLASS).forEach(function (button) {
      button.remove();
    });
  }

  function scan() {
    if (floatInfo && (!floatInfo.host || !floatInfo.host.isConnected)) {
      hideFloat();
    }
    if (!settings.showButtons) {
      removeButtons();
      return;
    }

    var articles = document.querySelectorAll('article[data-testid="tweet"], article');
    for (var index = 0; index < articles.length; index += 1) {
      var article = articles[index];
      if (!hasDomMedia(article)) continue;
      var group = findActionGroup(article);
      if (!group) continue;
      if (group.querySelector(":scope > ." + ACTION_CLASS)) continue;
      group.appendChild(createActionButton(article));
    }
  }

  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    window.setTimeout(function () {
      scanScheduled = false;
      scan();
    }, 140);
  }

  window.addEventListener("message", function (event) {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    var data = event.data;
    if (!data || data.source !== "xmd-media-bridge" || !Array.isArray(data.tweets)) return;
    if (!data.tweets.length) return;

    sendMessage({ type: "CACHE_TWEETS", tweets: data.tweets }).then(function () {
      scheduleScan();
    }).catch(function () {
      /* The extension may have been reloaded; a page refresh fixes it. */
    });
  });

  document.addEventListener("mouseover", onFloatMouseOver, true);
  document.addEventListener("mouseout", onFloatMouseOut, true);
  document.addEventListener("pointerdown", function (event) {
    if (!floatInfo) return;
    if (floatButton && (event.target === floatButton || floatButton.contains(event.target))) {
      return;
    }
    hideFloat();
  }, true);
  document.addEventListener("contextmenu", hideFloat, true);
  window.addEventListener("scroll", scheduleFloatPosition, true);
  window.addEventListener("resize", scheduleFloatPosition, true);
  window.addEventListener("blur", hideFloat);

  chrome.storage.onChanged.addListener(function (changes, areaName) {
    if (areaName !== "sync" || !changes.xmdSettings) return;
    settings = XMD.normalizeSettings(changes.xmdSettings.newValue);
    applyHoverButtonSetting();
    if (!settings.showButtons) {
      removeButtons();
    } else {
      scheduleScan();
    }
  });

  loadSettings().then(function () {
    applyHoverButtonSetting();
    scan();
    var observer = new MutationObserver(scheduleScan);
    var target = document.documentElement || document.body;
    if (target) {
      observer.observe(target, { childList: true, subtree: true });
    } else {
      document.addEventListener("DOMContentLoaded", function () {
        scan();
        observer.observe(document.documentElement, { childList: true, subtree: true });
      }, { once: true });
    }
    window.setInterval(scan, 2500);
  });
})();
