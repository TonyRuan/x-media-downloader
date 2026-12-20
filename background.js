/* global chrome, importScripts */
"use strict";

importScripts("lib/model.js", "lib/syndication.js");

var XMD = self.XMD;
var XMDSyndication = self.XMDSyndication;

var CACHE_KEY = "xmdTweetCacheV2";
var SETTINGS_KEY = "xmdSettings";
var MAX_CACHE = 350;
var MAX_MEDIA = 32;

var tweetCache = new Map();
var persistChain = Promise.resolve();
var ready = restoreCache();
var offscreenCreating = null;
var gifConversionQueue = Promise.resolve();

function makeError(code, message) {
  var error = new Error(message || code);
  error.code = code;
  return error;
}

function restoreCache() {
  return chrome.storage.session.get(CACHE_KEY).then(function (result) {
    var stored = result && result[CACHE_KEY];
    if (!stored || typeof stored !== "object") return;
    Object.keys(stored).forEach(function (id) {
      var tweet = cleanTweet(stored[id]);
      if (tweet && tweet.media.length) tweetCache.set(tweet.id, tweet);
    });
    trimCache();
  }).catch(function () {
    tweetCache.clear();
  });
}

function serializeCache() {
  var output = Object.create(null);
  tweetCache.forEach(function (tweet, id) {
    output[id] = tweet;
  });
  return output;
}

function persistCache() {
  var snapshot = serializeCache();
  persistChain = persistChain.catch(function () {}).then(function () {
    return chrome.storage.session.set({ [CACHE_KEY]: snapshot });
  });
  return persistChain;
}

function trimCache() {
  while (tweetCache.size > MAX_CACHE) {
    var oldest = tweetCache.keys().next();
    if (oldest.done) break;
    tweetCache.delete(oldest.value);
  }
}

function sanitizeHandle(value, fallback) {
  var handle = String(value || "");
  if (/^[A-Za-z0-9_]{1,30}$/.test(handle)) return handle;
  return fallback || "";
}

function cleanAuthor(author) {
  author = author && typeof author === "object" ? author : {};
  return {
    name: String(author.name || "").slice(0, 120),
    screenName: sanitizeHandle(author.screenName, "")
  };
}

function cleanMedia(raw, fromQuote, quoteAuthor) {
  if (!raw || typeof raw !== "object") return null;
  var kind = String(raw.kind || "");
  if (kind !== "photo" && kind !== "video" && kind !== "gif") return null;
  var id = String(raw.id || "").slice(0, 80);
  var media = {
    id: id,
    kind: kind,
    fromQuote: !!fromQuote,
    quoteAuthor: fromQuote ? cleanAuthor(quoteAuthor) : null,
    quoteTweetId: fromQuote && XMD.isTweetId(raw.quoteTweetId) ? String(raw.quoteTweetId) : "",
    altText: String(raw.altText || "").slice(0, 1000),
    width: Number(raw.width) || 0,
    height: Number(raw.height) || 0,
    durationMs: Number(raw.durationMs) || 0,
    thumbnail: XMD.isPbsUrl(raw.thumbnail) ? String(raw.thumbnail) : ""
  };

  if (kind === "photo") {
    if (!XMD.isPbsUrl(raw.url)) return null;
    media.url = String(raw.url);
    media.thumbnail = media.thumbnail || media.url;
    media.key = (fromQuote ? "q:" : "") + "photo:" + (id || media.url);
    return media;
  }

  var variants = XMD.normalizeMp4Variants(raw.variants);
  if (!variants.length) return null;
  media.variants = variants;
  media.url = "";
  media.key = (fromQuote ? "q:" : "") + kind + ":" + (id || variants[0].url);
  return media;
}

function cleanTweet(raw) {
  if (!raw || typeof raw !== "object") return null;
  var id = String(raw.id || "");
  if (!XMD.isTweetId(id)) return null;
  var author = cleanAuthor(raw.author);
  var media = [];
  var seen = Object.create(null);
  var quoteAuthor = raw.quotedTweet && raw.quotedTweet.author
    ? raw.quotedTweet.author
    : null;

  (Array.isArray(raw.media) ? raw.media : []).slice(0, MAX_MEDIA).forEach(function (item) {
    var cleaned = cleanMedia(
      item,
      !!item.fromQuote,
      item.quoteAuthor || quoteAuthor
    );
    if (cleaned) {
      var identity = mediaIdentity(cleaned);
      if (seen[identity]) {
        mergeMedia(seen[identity], cleaned);
      } else {
        seen[identity] = cleaned;
        media.push(cleaned);
      }
    }
  });

  return {
    id: id,
    url: XMD.tweetUrl(id, author.screenName),
    author: author,
    text: String(raw.text || "").slice(0, 2000),
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : XMD.dateFromTweetId(id),
    quoteId: XMD.isTweetId(raw.quoteId) ? String(raw.quoteId) : "",
    quotedTweet: raw.quotedTweet && XMD.isTweetId(raw.quotedTweet.id) ? {
      id: String(raw.quotedTweet.id),
      author: cleanAuthor(raw.quotedTweet.author)
    } : null,
    media: media,
    source: String(raw.source || "unknown").slice(0, 30),
    savedAt: Number(raw.savedAt) || Date.now()
  };
}

function mediaIdentity(media) {
  if (!media) return "";
  if (media.kind === "photo") {
    var photoUrl = String(media.url || media.thumbnail || "").split("?")[0];
    return photoUrl ? "photo:" + photoUrl : media.key;
  }
  var thumbnail = String(media.thumbnail || "").split("?")[0];
  var firstVariant = media.variants && media.variants[0]
    ? String(media.variants[0].url)
    : "";
  var fallback = thumbnail || firstVariant;
  return fallback ? media.kind + ":" + fallback : media.key;
}

function mergeMedia(existing, incoming) {
  if (incoming.kind === "photo") {
    if (incoming.width * incoming.height > existing.width * existing.height) {
      existing.url = incoming.url;
      existing.thumbnail = incoming.thumbnail;
      existing.width = incoming.width;
      existing.height = incoming.height;
    }
    if (!existing.altText && incoming.altText) existing.altText = incoming.altText;
    return;
  }

  var variants = new Map();
  (existing.variants || []).concat(incoming.variants || []).forEach(function (variant) {
    variants.set(variant.url, variant);
  });
  existing.variants = Array.from(variants.values()).sort(function (a, b) {
    return b.bitrate - a.bitrate ||
      b.width * b.height - a.width * a.height ||
      b.height - a.height;
  });
  if (!existing.thumbnail && incoming.thumbnail) existing.thumbnail = incoming.thumbnail;
  if (!existing.durationMs && incoming.durationMs) existing.durationMs = incoming.durationMs;
  if (!existing.width && incoming.width) existing.width = incoming.width;
  if (!existing.height && incoming.height) existing.height = incoming.height;
  if (!existing.altText && incoming.altText) existing.altText = incoming.altText;
}

function mergeTweet(existing, incoming) {
  if (!existing.author.screenName && incoming.author.screenName) existing.author = incoming.author;
  if (!existing.author.name && incoming.author.name) existing.author.name = incoming.author.name;
  if ((incoming.text || "").length > (existing.text || "").length) existing.text = incoming.text;
  if (!existing.createdAt && incoming.createdAt) existing.createdAt = incoming.createdAt;
  if (!existing.quoteId && incoming.quoteId) existing.quoteId = incoming.quoteId;
  if (!existing.quotedTweet && incoming.quotedTweet) existing.quotedTweet = incoming.quotedTweet;

  var mediaMap = new Map();
  existing.media.forEach(function (media) {
    var identity = mediaIdentity(media);
    var previous = mediaMap.get(identity);
    if (previous) mergeMedia(previous, media);
    else mediaMap.set(identity, media);
  });
  incoming.media.forEach(function (media) {
    var identity = mediaIdentity(media);
    var previous = mediaMap.get(identity);
    if (previous) mergeMedia(previous, media);
    else mediaMap.set(identity, media);
  });
  existing.media = Array.from(mediaMap.values()).slice(0, MAX_MEDIA);
  existing.savedAt = Date.now();
  return existing;
}

function cacheTweet(raw) {
  var incoming = cleanTweet(raw);
  if (!incoming || !incoming.media.length) return Promise.resolve(null);
  var existing = tweetCache.get(incoming.id);
  var tweet = existing ? mergeTweet(existing, incoming) : incoming;
  tweetCache.delete(tweet.id);
  tweetCache.set(tweet.id, tweet);
  trimCache();
  return persistCache().catch(function () {
    return undefined;
  }).then(function () {
    return tweet;
  });
}

function getSettings() {
  return chrome.storage.sync.get(SETTINGS_KEY).then(function (result) {
    return XMD.normalizeSettings(result && result[SETTINGS_KEY]);
  }).catch(function () {
    return XMD.normalizeSettings(null);
  });
}

function saveSettings(settings) {
  var normalized = XMD.normalizeSettings(settings);
  return chrome.storage.sync.set({ [SETTINGS_KEY]: normalized }).then(function () {
    return normalized;
  });
}

function fetchSyndication(parsed) {
  var controller = new AbortController();
  var timer = setTimeout(function () {
    controller.abort();
  }, 15000);
  var url = XMDSyndication.buildSyndicationUrl(parsed.id, "en");

  return fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    credentials: "omit",
    cache: "no-store",
    signal: controller.signal
  }).then(function (response) {
    if (response.status === 401 || response.status === 403 ||
      response.status === 404 || response.status === 410) {
      throw makeError("NOT_FOUND", "This post is unavailable or private.");
    }
    if (response.status === 429) {
      throw makeError("FETCH_FAILED", "X is rate limiting requests. Try again shortly.");
    }
    if (!response.ok) {
      throw makeError("FETCH_FAILED", "X returned HTTP " + response.status + ".");
    }
    return response.json().catch(function () {
      throw makeError("BAD_RESPONSE", "X returned an unexpected response.");
    });
  }).then(function (data) {
    return XMDSyndication.normalizeSyndication(data, parsed);
  }).catch(function (error) {
    if (error && error.name === "AbortError") {
      throw makeError("FETCH_FAILED", "Timed out while contacting X.");
    }
    throw error;
  }).finally(function () {
    clearTimeout(timer);
  });
}

function resolveTweet(input) {
  var parsed;
  if (input && typeof input === "object") {
    var id = String(input.id || "");
    if (!XMD.isTweetId(id)) throw makeError("BAD_URL", "Invalid post id.");
    parsed = {
      id: id,
      handle: sanitizeHandle(input.handle, ""),
      url: XMD.tweetUrl(id, input.handle)
    };
  } else {
    parsed = XMD.parseTweetInput(input);
  }
  if (!parsed) return Promise.reject(makeError("BAD_URL", "Not an X post URL."));

  return ready.then(function () {
    var cached = tweetCache.get(parsed.id);
    if (cached && cached.media.length) return cached;

    return fetchSyndication(parsed).then(function (tweet) {
      if (!tweet.media.length) {
        throw makeError("NO_MEDIA", "This post has no downloadable media.");
      }
      return cacheTweet(tweet).then(function (cachedTweet) {
        return cachedTweet || tweet;
      });
    }).catch(function (error) {
      if (cached && cached.media.length) return cached;
      throw error;
    });
  });
}

function ensureOffscreenDocument() {
  if (offscreenCreating) return offscreenCreating;
  if (!chrome.offscreen) {
    return Promise.reject(makeError("OFFSCREEN_UNAVAILABLE", "Offscreen documents are unavailable."));
  }

  offscreenCreating = (async function () {
    if (chrome.runtime.getContexts) {
      try {
        var contexts = await chrome.runtime.getContexts({
          contextTypes: ["OFFSCREEN_DOCUMENT"],
          documentUrls: [chrome.runtime.getURL("offscreen.html")]
        });
        if (contexts && contexts.length) return;
      } catch (error) {
        /* Fall through and try creating the document. */
      }
    }

    try {
      await chrome.offscreen.createDocument({
        url: "offscreen.html",
        reasons: ["BLOBS", "DOM_PARSER"],
        justification: "Decode X's animated GIF MP4 locally and re-encode it as a real GIF file."
      });
    } catch (error) {
      // Chrome versions without runtime.getContexts report an error if the
      // document already exists; in that case it is safe to reuse it.
      if (!/single offscreen|already exists|only one offscreen/i.test(
        String(error && error.message || "")
      )) {
        throw error;
      }
    }
  })();

  return offscreenCreating.finally(function () {
    offscreenCreating = null;
  });
}

function convertGifToDownload(videoUrl, filename) {
  var job = gifConversionQueue.catch(function () {}).then(function () {
    return ensureOffscreenDocument().then(function () {
      return chrome.runtime.sendMessage({
        target: "xmd-offscreen",
        type: "CONVERT_GIF",
        url: videoUrl,
        maxSide: 480,
        fps: 10,
        maxDuration: 30,
        maxFrames: 300
      });
    }).then(function (response) {
      if (!response || !response.ok) {
        throw makeError(
          response && response.code ? response.code : "GIF_CONVERT_FAILED",
          response && response.error ? response.error : "GIF conversion failed."
        );
      }
      if (!response.url || response.url.indexOf("blob:") !== 0) {
        throw makeError("GIF_CONVERT_FAILED", "The GIF converter returned an invalid URL.");
      }
      return chrome.downloads.download({
        url: response.url,
        filename: filename,
        conflictAction: "uniquify",
        saveAs: false
      }).then(function (downloadId) {
        return {
          downloadId: downloadId,
          width: response.width,
          height: response.height,
          frames: response.frames,
          truncated: !!response.truncated
        };
      });
    });
  });

  gifConversionQueue = job.catch(function () {});
  return job;
}

function downloadOne(tweet, media, index, quality, settings) {
  var url;
  var variant = null;
  if (media.kind === "photo") {
    url = XMD.imageOriginalUrl(media.url);
  } else {
    variant = XMD.selectVariant(media, quality);
    if (!variant) throw makeError("NO_VARIANT", "No MP4 rendition is available.");
    url = variant.url;
  }

  if (!XMD.isAllowedMediaUrl(url)) {
    throw makeError("BAD_URL", "Refusing to download an untrusted URL.");
  }

  var filename = XMD.buildFilename(tweet, media, index, quality);
  var folder = XMD.folderForSettings(settings);
  if (folder) filename = folder + "/" + filename;

  if (media.kind === "gif" && settings.gifAsGif) {
    var gifFilename = filename.replace(/\.mp4$/i, ".gif");
    return convertGifToDownload(url, gifFilename).then(function (result) {
      return {
        downloadId: result.downloadId,
        fallback: false,
        gif: true,
        truncated: result.truncated
      };
    }).catch(function (error) {
      console.warn("[XMD] GIF conversion failed; saving the original MP4 instead.", error);
      return chrome.downloads.download({
        url: url,
        filename: filename,
        conflictAction: "uniquify",
        saveAs: false
      }).then(function (downloadId) {
        return {
          downloadId: downloadId,
          fallback: true,
          gif: true,
          truncated: false
        };
      });
    });
  }

  return chrome.downloads.download({
    url: url,
    filename: filename,
    conflictAction: "uniquify",
    saveAs: false
  }).then(function (downloadId) {
    return {
      downloadId: downloadId,
      fallback: false,
      gif: false,
      truncated: false
    };
  });
}

function downloadTweetMedia(input) {
  var requestedKeys = Array.isArray(input.keys)
    ? input.keys.map(String).slice(0, MAX_MEDIA)
    : null;
  var requestedQualityValue = String(input.quality || "");
  var requestedQuality = requestedQualityValue === "best" ||
    (/^\d{2,4}$/.test(requestedQualityValue) && Number(requestedQualityValue) > 0)
    ? requestedQualityValue
    : "";

  var findTweet;
  if (input.tweetId) {
    findTweet = ready.then(function () {
      var cached = tweetCache.get(String(input.tweetId));
      if (cached && cached.media.length) return cached;
      if (input.tweet) {
        var fallback = cleanTweet(input.tweet);
        if (fallback && fallback.media.length) return fallback;
      }
      return resolveTweet({ id: String(input.tweetId) });
    });
  } else if (input.tweet) {
    var supplied = cleanTweet(input.tweet);
    findTweet = supplied && supplied.media.length
      ? Promise.resolve(supplied)
      : Promise.reject(makeError("NO_MEDIA", "No downloadable media."));
  } else {
    return Promise.reject(makeError("BAD_URL", "Missing post id."));
  }

  return findTweet.then(function (tweet) {
    if (!tweet || !tweet.media.length) {
      throw makeError("NO_MEDIA", "No downloadable media.");
    }

    var selected = tweet.media.map(function (media, index) {
      return { media: media, index: index + 1 };
    });
    if (requestedKeys && requestedKeys.length) {
      var keySet = new Set(requestedKeys);
      selected = selected.filter(function (item) {
        return keySet.has(item.media.key);
      });
    }
    if (!selected.length) {
      throw makeError("NO_MEDIA", "No media was selected.");
    }

    return getSettings().then(function (settings) {
      var quality = requestedQuality || settings.quality;
      var results = [];
      var errors = [];
      var warnings = [];
      var chain = Promise.resolve();

      selected.forEach(function (item) {
        chain = chain.then(function () {
          return downloadOne(tweet, item.media, item.index, quality, settings)
            .then(function (outcome) {
              results.push(outcome.downloadId);
              if (outcome.fallback) {
                warnings.push("GIF 转码失败，已改为保存原始 MP4。");
              }
              if (outcome.truncated) {
                warnings.push("GIF 超过 30 秒，已保存前 30 秒。");
              }
            })
            .catch(function (error) {
              errors.push(error && error.message ? error.message : "Download failed.");
            });
        });
      });

      return chain.then(function () {
        if (!results.length) {
          throw makeError(
            "DOWNLOAD_FAILED",
            errors[0] || "The browser did not start any downloads."
          );
        }
        return {
          count: results.length,
          requested: selected.length,
          errors: errors.slice(0, 3),
          warnings: Array.from(new Set(warnings)).slice(0, 3),
          quality: quality
        };
      });
    });
  });
}

function downloadContextImage(info, tab) {
  var src = info && info.srcUrl;
  if (!XMD.isPbsUrl(src)) {
    return Promise.reject(makeError("BAD_URL", "Only X images can be downloaded."));
  }
  var parsed = XMD.parseTweetInput((info && info.pageUrl) || (tab && tab.url) || "");
  var tweet = {
    id: parsed ? parsed.id : String(Date.now()),
    author: { screenName: parsed ? parsed.handle : "" }
  };
  var media = {
    kind: "photo",
    url: src
  };
  var quality = "best";
  var filename = XMD.buildFilename(tweet, media, 1, quality);
  return getSettings().then(function (settings) {
    var folder = XMD.folderForSettings(settings);
    if (folder) filename = folder + "/" + filename;
    var url = XMD.imageOriginalUrl(src);
    if (!XMD.isAllowedMediaUrl(url)) {
      throw makeError("BAD_URL", "Refusing to download an untrusted URL.");
    }
    return chrome.downloads.download({
      url: url,
      filename: filename,
      conflictAction: "uniquify",
      saveAs: false
    });
  }).then(function (downloadId) {
    return { count: 1, requested: 1, errors: [], downloadId: downloadId };
  });
}

function flashBadge(tabId, text, color) {
  if (tabId == null) return;
  try {
    chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: color || "#1d9bf0" });
    if (chrome.action.setBadgeTextColor) {
      chrome.action.setBadgeTextColor({ tabId: tabId, color: "#ffffff" });
    }
    chrome.action.setBadgeText({ tabId: tabId, text: text || "" });
    if (text) {
      setTimeout(function () {
        try {
          chrome.action.setBadgeText({ tabId: tabId, text: "" });
        } catch (error) {
          /* tab may be gone */
        }
      }, 3500);
    }
  } catch (error) {
    /* badge APIs can disappear with the tab */
  }
}

function broadcast(message) {
  try {
    var promise = chrome.runtime.sendMessage(message);
    if (promise && typeof promise.catch === "function") promise.catch(function () {});
  } catch (error) {
    /* no popup open */
  }
}

function setupContextMenus() {
  chrome.contextMenus.removeAll(function () {
    chrome.contextMenus.create({
      id: "xmd-tweet-link",
      title: "下载此推文的媒体",
      contexts: ["link"],
      targetUrlPatterns: [
        "https://x.com/*/status/*",
        "https://www.x.com/*/status/*",
        "https://twitter.com/*/status/*",
        "https://www.twitter.com/*/status/*",
        "https://mobile.twitter.com/*/status/*",
        "https://pro.x.com/*/status/*"
      ]
    });
    chrome.contextMenus.create({
      id: "xmd-tweet-page",
      title: "下载此推文的全部媒体",
      contexts: ["page", "video"],
      documentUrlPatterns: [
        "https://x.com/*",
        "https://www.x.com/*",
        "https://twitter.com/*",
        "https://www.twitter.com/*",
        "https://mobile.twitter.com/*",
        "https://pro.x.com/*"
      ]
    });
    chrome.contextMenus.create({
      id: "xmd-image",
      title: "下载此图片（原图）",
      contexts: ["image"],
      targetUrlPatterns: ["https://pbs.twimg.com/media/*"],
      documentUrlPatterns: [
        "https://x.com/*",
        "https://www.x.com/*",
        "https://twitter.com/*",
        "https://www.twitter.com/*",
        "https://mobile.twitter.com/*",
        "https://pro.x.com/*"
      ]
    });
  });
}

function ensureDefaultSettings() {
  chrome.storage.sync.get(SETTINGS_KEY).then(function (result) {
    if (!result || !result[SETTINGS_KEY]) {
      return chrome.storage.sync.set({ [SETTINGS_KEY]: XMD.DEFAULT_SETTINGS });
    }
    return undefined;
  }).catch(function () {});
}

chrome.runtime.onInstalled.addListener(function () {
  setupContextMenus();
  ensureDefaultSettings();
});

chrome.contextMenus.onClicked.addListener(function (info, tab) {
  var tabId = tab && tab.id;
  if (info.menuItemId === "xmd-image") {
    downloadContextImage(info, tab).then(function () {
      flashBadge(tabId, "✓", "#00ba7c");
    }).catch(function () {
      flashBadge(tabId, "!", "#f4212e");
    });
    return;
  }

  var target = (info && info.linkUrl) || (info && info.pageUrl) ||
    (tab && tab.url) || "";
  var parsed = XMD.parseTweetInput(target);
  if (!parsed) {
    flashBadge(tabId, "!", "#f4212e");
    return;
  }

  flashBadge(tabId, "…", "#1d9bf0");
  resolveTweet(parsed).then(function (tweet) {
    return downloadTweetMedia({ tweetId: tweet.id, tweet: tweet, quality: "best" });
  }).then(function (result) {
    flashBadge(tabId, String(result.count), "#00ba7c");
  }).catch(function () {
    flashBadge(tabId, "!", "#f4212e");
  });
});

chrome.commands.onCommand.addListener(function (command) {
  if (command !== "download-current") return;
  chrome.tabs.query({ active: true, currentWindow: true }).then(function (tabs) {
    var tab = tabs && tabs[0];
    var parsed = XMD.parseTweetInput((tab && tab.url) || "");
    if (!parsed) {
      flashBadge(tab && tab.id, "!", "#f4212e");
      return;
    }
    flashBadge(tab.id, "…", "#1d9bf0");
    resolveTweet(parsed).then(function (tweet) {
      return downloadTweetMedia({ tweetId: tweet.id, tweet: tweet, quality: "best" });
    }).then(function (result) {
      flashBadge(tab.id, String(result.count), "#00ba7c");
    }).catch(function () {
      flashBadge(tab.id, "!", "#f4212e");
    });
  }).catch(function () {});
});

function handleMessage(message, sender) {
  if (!message || typeof message.type !== "string") return null;

  if (message.type === "CACHE_TWEETS") {
    var tweets = Array.isArray(message.tweets) ? message.tweets.slice(0, 60) : [];
    return ready.then(function () {
      return Promise.all(tweets.map(cacheTweet));
    }).then(function (saved) {
      var ids = saved.filter(Boolean).map(function (tweet) {
        return tweet.id;
      });
      if (ids.length) broadcast({ type: "TWEETS_CACHED", ids: ids });
      return { ok: true, count: ids.length };
    });
  }

  if (message.type === "GET_TWEET") {
    return ready.then(function () {
      var tweet = tweetCache.get(String(message.id || "")) || null;
      return { ok: true, tweet: tweet };
    });
  }

  if (message.type === "RESOLVE_TWEET") {
    return resolveTweet(message.input || message).then(function (tweet) {
      return { ok: true, tweet: tweet };
    });
  }

  if (message.type === "DOWNLOAD_TWEET_MEDIA") {
    return downloadTweetMedia(message).then(function (result) {
      var tabId = sender && sender.tab && sender.tab.id;
      flashBadge(tabId, String(result.count), "#00ba7c");
      return Object.assign({ ok: true }, result);
    }).catch(function (error) {
      var tabId = sender && sender.tab && sender.tab.id;
      flashBadge(tabId, "!", "#f4212e");
      throw error;
    });
  }

  if (message.type === "GET_SETTINGS") {
    return getSettings().then(function (settings) {
      return { ok: true, settings: settings };
    });
  }

  if (message.type === "SAVE_SETTINGS") {
    return saveSettings(message.settings).then(function (settings) {
      return { ok: true, settings: settings };
    });
  }

  return null;
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  var task;
  try {
    task = handleMessage(message, sender);
  } catch (error) {
    task = Promise.reject(error);
  }
  if (!task) return false;

  task.then(function (response) {
    sendResponse(response);
  }).catch(function (error) {
    sendResponse({
      ok: false,
      code: error && error.code ? error.code : "UNKNOWN",
      error: error && error.message ? error.message : "Unknown error."
    });
  });
  return true;
});
