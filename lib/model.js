/**
 * Shared data helpers for X Media Downloader.
 * Loaded in the service worker, popup and content script (as a classic script).
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.XMD = api;
})(typeof globalThis !== "undefined" ? globalThis : self, function () {
  "use strict";

  var MEDIA_HOSTS = { "pbs.twimg.com": true, "video.twimg.com": true };
  var IMAGE_EXTENSIONS = { jpg: "jpg", jpeg: "jpg", png: "png", webp: "webp", gif: "gif" };
  var DEFAULT_SETTINGS = Object.freeze({
    folder: "X媒体",
    subfolder: true,
    quality: "best",
    showButtons: true,
    hoverButton: true,
    gifAsGif: true
  });
  var QUALITY_OPTIONS = Object.freeze([
    { value: "best", label: "最高画质" },
    { value: "2160", label: "最高 4K" },
    { value: "1440", label: "最高 2K" },
    { value: "1080", label: "最高 1080p" },
    { value: "720", label: "最高 720p" },
    { value: "540", label: "最高 540p" },
    { value: "480", label: "最高 480p" },
    { value: "360", label: "最高 360p" }
  ]);
  var QUALITY_VALUES = QUALITY_OPTIONS.map(function (item) {
    return item.value;
  });

  function isTweetId(value) {
    return /^\d{1,25}$/.test(String(value || ""));
  }

  function tweetUrl(id, handle) {
    if (!isTweetId(id)) return "";
    var safeHandle = /^[A-Za-z0-9_]{1,30}$/.test(String(handle || "")) ? handle : "i";
    return "https://x.com/" + safeHandle + "/status/" + id;
  }

  /**
   * Accepts a full X/Twitter URL, a URL without a scheme, or a numeric status id.
   */
  function parseTweetInput(input) {
    var value = String(input == null ? "" : input).trim();
    if (!value) return null;
    if (isTweetId(value)) {
      return { id: value, handle: "", url: tweetUrl(value, "") };
    }

    var candidate = /^https?:\/\//i.test(value) ? value : "https://" + value;
    var url;
    try {
      url = new URL(candidate);
    } catch (error) {
      return null;
    }

    var host = url.hostname.toLowerCase();
    if (!/^(?:www\.|mobile\.|pro\.)?(?:x|twitter)\.com$/.test(host)) return null;

    var parts = url.pathname.split("/").filter(Boolean);
    var statusIndex = parts.findIndex(function (part) {
      return part === "status" || part === "statuses";
    });
    if (statusIndex < 0) return null;

    var id = parts[statusIndex + 1] || "";
    if (!isTweetId(id)) return null;

    var rawHandle = statusIndex > 0 ? parts[statusIndex - 1] : "";
    var handle = /^[A-Za-z0-9_]{1,30}$/.test(rawHandle) &&
      rawHandle !== "i" && rawHandle !== "web"
      ? rawHandle
      : "";

    return {
      id: id,
      handle: handle,
      url: tweetUrl(id, handle)
    };
  }

  function isAllowedMediaUrl(value) {
    if (!value) return false;
    var url;
    try {
      url = new URL(String(value));
    } catch (error) {
      return false;
    }
    return url.protocol === "https:" && MEDIA_HOSTS[url.hostname.toLowerCase()] === true;
  }

  function isPbsUrl(value) {
    try {
      return new URL(String(value)).hostname.toLowerCase() === "pbs.twimg.com";
    } catch (error) {
      return false;
    }
  }

  function withImageName(value, name) {
    if (!isAllowedMediaUrl(value)) return "";
    var url = new URL(String(value));
    url.searchParams.set("name", name);
    return url.href;
  }

  function imageOriginalUrl(value) {
    return withImageName(value, "orig");
  }

  function imageThumbUrl(value, size) {
    return withImageName(value, size || "small");
  }

  function videoThumbUrl(value, size) {
    if (!isPbsUrl(value)) return "";
    return imageThumbUrl(value, size || "small");
  }

  function extensionFromImageUrl(value) {
    try {
      var url = new URL(String(value));
      var format = (url.searchParams.get("format") || "").toLowerCase();
      if (IMAGE_EXTENSIONS[format]) return IMAGE_EXTENSIONS[format];
      var match = url.pathname.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
      if (match && IMAGE_EXTENSIONS[match[1]]) return IMAGE_EXTENSIONS[match[1]];
    } catch (error) {
      /* ignore */
    }
    return "jpg";
  }

  function dimsFromUrl(value) {
    var match = String(value || "").match(/\/(\d{2,5})x(\d{2,5})(?:\/|\?|$)/);
    if (!match) return { width: 0, height: 0 };
    return {
      width: Number(match[1]) || 0,
      height: Number(match[2]) || 0
    };
  }

  function qualityLabel(width, height, bitrate) {
    var knownWidth = Number(width) || 0;
    var knownHeight = Number(height) || 0;
    var pixels = knownWidth > 0 && knownHeight > 0
      ? Math.min(knownWidth, knownHeight)
      : Math.max(knownWidth, knownHeight);
    if (pixels >= 2160) return "4K";
    if (pixels >= 1440) return "1440p";
    if (pixels >= 1080) return "1080p";
    if (pixels >= 720) return "720p";
    if (pixels >= 540) return "540p";
    if (pixels >= 480) return "480p";
    if (pixels >= 360) return "360p";
    if (pixels > 0) return pixels + "p";
    if ((Number(bitrate) || 0) >= 4000000) return "HD";
    return "MP4";
  }

  function normalizeMp4Variants(list) {
    var seen = Object.create(null);
    var variants = [];

    (Array.isArray(list) ? list : []).forEach(function (item) {
      if (!item) return;
      var url = typeof item === "string" ? item : item.url;
      if (!isAllowedMediaUrl(url)) return;

      var contentType = String(
        (item && (item.content_type || item.contentType)) || ""
      ).toLowerCase();
      var lowerUrl = String(url).toLowerCase();
      var isHls = contentType.indexOf("mpegurl") !== -1 ||
        contentType.indexOf("m3u8") !== -1 ||
        lowerUrl.indexOf(".m3u8") !== -1;
      if (isHls) return;

      var isMp4 = contentType === "video/mp4" ||
        contentType === "" ||
        contentType.indexOf("mp4") !== -1 ||
        /\.mp4(?:[?#]|$)/i.test(lowerUrl) ||
        lowerUrl.indexOf("/vid/") !== -1;
      if (!isMp4) return;

      var key = String(url);
      if (seen[key]) return;
      seen[key] = true;

      var dimensions = dimsFromUrl(url);
      var width = Number(item.width || dimensions.width) || 0;
      var height = Number(item.height || dimensions.height) || 0;
      var bitrateValue = Number(item.bitrate) || 0;

      variants.push({
        url: String(url),
        contentType: "video/mp4",
        bitrate: bitrateValue,
        width: width,
        height: height,
        label: qualityLabel(width, height, bitrateValue)
      });
    });

    variants.sort(function (a, b) {
      return b.bitrate - a.bitrate ||
        b.width * b.height - a.width * a.height ||
        b.height - a.height;
    });

    return variants;
  }

  function variantShortSide(variant) {
    var width = Number(variant && variant.width) || 0;
    var height = Number(variant && variant.height) || 0;
    if (width > 0 && height > 0) return Math.min(width, height);
    return Math.max(width, height);
  }

  function selectVariant(media, quality) {
    var variants = media && Array.isArray(media.variants) ? media.variants.slice() : [];
    if (!variants.length) return null;
    variants.sort(function (a, b) {
      return b.bitrate - a.bitrate ||
        b.width * b.height - a.width * a.height ||
        variantShortSide(b) - variantShortSide(a);
    });

    if (!quality || quality === "best") return variants[0];

    var target = Number(quality);
    if (!Number.isFinite(target) || target <= 0) return variants[0];

    var rated = variants.filter(function (variant) {
      return variantShortSide(variant) > 0;
    });
    if (!rated.length) return variants[0];

    var atOrBelow = rated.filter(function (variant) {
      return variantShortSide(variant) <= target;
    });
    if (atOrBelow.length) {
      atOrBelow.sort(function (a, b) {
        return variantShortSide(b) - variantShortSide(a) || b.bitrate - a.bitrate;
      });
      return atOrBelow[0];
    }

    // Requested cap is below every available rendition: use the best rendition.
    return variants[0];
  }

  function sanitizeSegment(value, fallback, maxLength) {
    var text = String(value == null ? "" : value)
      .normalize("NFKC")
      .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[.\s]+$/g, "")
      .trim();

    if (!text) text = String(fallback || "download");
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(text)) text = "_" + text;

    var limit = maxLength || 80;
    if (text.length > limit) {
      text = Array.from(text).slice(0, limit).join("").replace(/[.\s]+$/g, "");
    }
    return text || String(fallback || "download");
  }

  function normalizeSettings(raw) {
    var input = raw && typeof raw === "object" ? raw : {};
    var folder = sanitizeSegment(input.folder || DEFAULT_SETTINGS.folder, DEFAULT_SETTINGS.folder, 50);
    return {
      folder: folder,
      subfolder: input.subfolder !== false,
      quality: QUALITY_VALUES.indexOf(String(input.quality)) >= 0
        ? String(input.quality)
        : DEFAULT_SETTINGS.quality,
      showButtons: input.showButtons !== false,
      hoverButton: input.hoverButton !== false,
      gifAsGif: input.gifAsGif !== false
    };
  }

  function folderForSettings(settings) {
    var normalized = normalizeSettings(settings);
    return normalized.subfolder ? normalized.folder : "";
  }

  function formatDuration(milliseconds) {
    var total = Math.max(0, Math.round((Number(milliseconds) || 0) / 1000));
    if (!total) return "";
    var hours = Math.floor(total / 3600);
    var minutes = Math.floor((total % 3600) / 60);
    var seconds = total % 60;
    if (hours) {
      return hours + ":" + String(minutes).padStart(2, "0") +
        ":" + String(seconds).padStart(2, "0");
    }
    return minutes + ":" + String(seconds).padStart(2, "0");
  }

  function formatDate(value, locale) {
    if (!value) return "";
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    try {
      return new Intl.DateTimeFormat(locale || "zh-CN", {
        year: "numeric",
        month: "short",
        day: "numeric"
      }).format(date);
    } catch (error) {
      return date.toISOString().slice(0, 10);
    }
  }

  function dateFromTweetId(id) {
    if (!isTweetId(id)) return "";
    try {
      var ms = (BigInt(id) >> 22n) + 1288834974657n;
      return new Date(Number(ms)).toISOString();
    } catch (error) {
      return "";
    }
  }

  function buildFilename(tweet, media, index, quality) {
    var safeHandle = sanitizeSegment(
      (tweet && tweet.author && tweet.author.screenName) || "x",
      "x",
      30
    );
    var id = isTweetId(tweet && tweet.id) ? String(tweet.id) : "unknown";
    var serial = String(Math.max(1, Number(index) || 1)).padStart(2, "0");
    var parts = [safeHandle, id, serial];

    if (media.fromQuote) {
      var quoteHandle = sanitizeSegment(
        (media.quoteAuthor && media.quoteAuthor.screenName) ||
          (media.quoteAuthor && media.quoteAuthor.name) ||
          "quote",
        "quote",
        30
      );
      parts.push("quote-" + quoteHandle);
    }

    if (media.kind === "photo") {
      parts.push("photo");
      return sanitizeSegment(parts.join("_"), safeHandle + "_" + id, 180) +
        "." + extensionFromImageUrl(media.url);
    }

    var variant = selectVariant(media, quality);
    var variantLabel = variant && (variant.label ||
      qualityLabel(variant.width, variant.height, variant.bitrate));
    var label = media.kind === "gif" ? "gif" : variantLabel || "video";
    parts.push(label);
    return sanitizeSegment(parts.join("_"), safeHandle + "_" + id, 180) + ".mp4";
  }

  function mediaThumbnail(media) {
    if (!media) return "";
    if (media.kind === "photo") return imageThumbUrl(media.url);
    return imageThumbUrl(media.thumbnail || "");
  }

  function mediaKey(media, prefix) {
    var kind = media && media.kind ? media.kind : "media";
    var id = (media && (media.id || media.url || media.thumbnail)) || Math.random().toString(36).slice(2);
    return (prefix || "") + kind + ":" + id;
  }

  function typeLabel(media) {
    if (!media) return "";
    if (media.kind === "photo") return "图片";
    if (media.kind === "gif") return "GIF";
    return "视频";
  }

  function normalizeMediaList(list, fromQuote, quoteAuthor) {
    var seen = Object.create(null);
    var output = [];
    (Array.isArray(list) ? list : []).forEach(function (media) {
      if (!media) return;
      var key = mediaKey(media, fromQuote ? "q:" : "");
      if (seen[key]) return;
      seen[key] = true;
      output.push(Object.assign({}, media, {
        key: key,
        fromQuote: !!fromQuote,
        quoteAuthor: fromQuote ? quoteAuthor || null : null
      }));
    });
    return output;
  }

  /**
   * Returns the X media id from a pbs.twimg.com photo or video-thumbnail URL.
   */
  function pbsMediaIdFromUrl(value) {
    if (!isPbsUrl(value)) return "";
    try {
      var parts = new URL(String(value)).pathname.split("/").filter(Boolean);
      if (!parts.length) return "";
      var folder = parts[0].toLowerCase();
      if (!parts[1]) return "";
      if (folder === "media") {
        return decodeURIComponent(parts[1]).replace(/\.[a-z0-9]{2,5}$/i, "");
      }
      if (folder === "amplify_video_thumb" ||
        folder === "ext_tw_video_thumb" ||
        folder === "tweet_video_thumb") {
        return decodeURIComponent(parts[1]).replace(/\.[a-z0-9]{2,5}$/i, "");
      }
    } catch (error) {
      /* ignore malformed URLs */
    }
    return "";
  }

  /**
   * Finds the exact cached media item represented by a DOM image/poster URL.
   * Falls back to a kind match only when the tweet contains one such item.
   */
  function findMediaByDomUrl(mediaList, domUrl, kindHint) {
    var list = Array.isArray(mediaList) ? mediaList : [];
    var domId = pbsMediaIdFromUrl(domUrl);

    if (domId) {
      for (var index = 0; index < list.length; index += 1) {
        var media = list[index];
        if (!media) continue;
        if (String(media.id || "") === domId) return media;
        if (pbsMediaIdFromUrl(media.url) === domId) return media;
        if (pbsMediaIdFromUrl(media.thumbnail) === domId) return media;
      }
    }

    var preferredKind = kindHint === "photo" || kindHint === "video" ? kindHint : "";
    var candidates = preferredKind
      ? list.filter(function (item) {
        return preferredKind === "photo"
          ? item.kind === "photo"
          : item.kind === "video" || item.kind === "gif";
      })
      : list;

    if (candidates.length === 1) return candidates[0];
    if (!preferredKind && list.length === 1) return list[0];
    return null;
  }

  return {
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    QUALITY_OPTIONS: QUALITY_OPTIONS,
    QUALITY_VALUES: QUALITY_VALUES,
    isTweetId: isTweetId,
    tweetUrl: tweetUrl,
    parseTweetInput: parseTweetInput,
    isAllowedMediaUrl: isAllowedMediaUrl,
    isPbsUrl: isPbsUrl,
    imageOriginalUrl: imageOriginalUrl,
    imageThumbUrl: imageThumbUrl,
    videoThumbUrl: videoThumbUrl,
    extensionFromImageUrl: extensionFromImageUrl,
    dimsFromUrl: dimsFromUrl,
    qualityLabel: qualityLabel,
    normalizeMp4Variants: normalizeMp4Variants,
    variantShortSide: variantShortSide,
    selectVariant: selectVariant,
    sanitizeSegment: sanitizeSegment,
    normalizeSettings: normalizeSettings,
    folderForSettings: folderForSettings,
    formatDuration: formatDuration,
    formatDate: formatDate,
    dateFromTweetId: dateFromTweetId,
    buildFilename: buildFilename,
    mediaThumbnail: mediaThumbnail,
    mediaKey: mediaKey,
    typeLabel: typeLabel,
    normalizeMediaList: normalizeMediaList,
    pbsMediaIdFromUrl: pbsMediaIdFromUrl,
    findMediaByDomUrl: findMediaByDomUrl
  };
});
