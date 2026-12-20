/**
 * Extracts compact tweet/media records from X GraphQL responses.
 * This file runs in the page's MAIN world, so it must not depend on extension APIs.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.XMDParser = api;
})(typeof globalThis !== "undefined" ? globalThis : self, function () {
  "use strict";

  var MAX_NODES = 70000;
  var MAX_TWEETS = 150;
  var MAX_MEDIA_PER_TWEET = 32;
  var X_EPOCH_MS = 1288834974657n;

  function isTweetId(value) {
    return /^\d{1,25}$/.test(String(value || ""));
  }

  function isPbsUrl(value) {
    try {
      return new URL(String(value)).hostname.toLowerCase() === "pbs.twimg.com";
    } catch (error) {
      return false;
    }
  }

  function isVideoCdnUrl(value) {
    try {
      return new URL(String(value)).hostname.toLowerCase() === "video.twimg.com";
    } catch (error) {
      return false;
    }
  }

  function dimsFromUrl(value) {
    var match = String(value || "").match(/\/(\d{2,5})x(\d{2,5})(?:\/|\?|$)/);
    if (!match) return { width: 0, height: 0 };
    return { width: Number(match[1]) || 0, height: Number(match[2]) || 0 };
  }

  function qualityLabel(width, height, bitrate) {
    var pixels = Math.min(Number(width) || 0, Number(height) || 0);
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

  function normalizeVariants(list) {
    var seen = Object.create(null);
    var output = [];

    (Array.isArray(list) ? list : []).forEach(function (variant) {
      if (!variant || !variant.url || !isVideoCdnUrl(variant.url)) return;
      var contentType = String(variant.content_type || variant.contentType || "").toLowerCase();
      var url = String(variant.url);
      var lower = url.toLowerCase();
      if (contentType.indexOf("mpegurl") !== -1 || contentType.indexOf("m3u8") !== -1 ||
        lower.indexOf(".m3u8") !== -1) return;
      if (contentType && contentType.indexOf("mp4") === -1 &&
        lower.indexOf(".mp4") === -1 && lower.indexOf("/vid/") === -1) return;
      if (seen[url]) return;
      seen[url] = true;

      var dimensions = dimsFromUrl(url);
      var width = Number(variant.width || dimensions.width) || 0;
      var height = Number(variant.height || dimensions.height) || 0;
      var bitrate = Number(variant.bitrate) || 0;
      output.push({
        url: url,
        contentType: "video/mp4",
        bitrate: bitrate,
        width: width,
        height: height,
        label: qualityLabel(width, height, bitrate)
      });
    });

    output.sort(function (a, b) {
      return b.bitrate - a.bitrate ||
        b.width * b.height - a.width * a.height ||
        b.height - a.height;
    });
    return output;
  }

  function originalDims(raw, fallbackWidth, fallbackHeight) {
    var info = raw.original_info || raw.originalInfo || {};
    var large = raw.sizes && raw.sizes.large ? raw.sizes.large : {};
    return {
      width: Number(info.width || large.w || fallbackWidth) || 0,
      height: Number(info.height || large.h || fallbackHeight) || 0
    };
  }

  function rawMediaId(raw) {
    // URLs are not stable ids: the same media can arrive with or without an
    // id_str (for example media_entities2 vs legacy entities). Keep `id`
    // limited to real identifiers so DOM-to-media matching never sees a URL,
    // and let dedupe use mediaIdentity() instead.
    return String(raw.id_str || raw.media_key || raw.id || "");
  }

  function rawVariantList(raw) {
    var info = raw.video_info || raw.videoInfo || {};
    return info.variants || raw.variants || [];
  }

  function mediaType(raw) {
    var type = String(raw.type || raw.media_type || "").toLowerCase();
    if (type === "image") return "photo";
    if (type === "animated_gif" || type === "gif") return "gif";
    if (type === "video") return "video";
    if (type === "photo") return "photo";
    if (rawVariantList(raw).length) return "video";
    if (raw.media_url_https || raw.media_url) return "photo";
    return "";
  }

  function normalizeMedia(raw) {
    if (!raw || typeof raw !== "object") return null;
    if (raw.ext_media_availability && raw.ext_media_availability.status === "Unavailable") {
      return null;
    }
    var type = mediaType(raw);
    if (!type) return null;
    var id = rawMediaId(raw);
    var info = raw.video_info || raw.videoInfo || {};
    var thumbnail = String(
      raw.media_url_https || raw.media_url || info.poster || raw.thumbnail || ""
    );

    if (type === "photo") {
      if (!isPbsUrl(thumbnail)) return null;
      var photoDims = originalDims(raw);
      return {
        key: "photo:" + (id || thumbnail),
        id: id,
        kind: "photo",
        url: thumbnail,
        thumbnail: thumbnail,
        width: photoDims.width,
        height: photoDims.height,
        altText: String(raw.ext_alt_text || raw.alt_text || "").slice(0, 1000)
      };
    }

    var variants = normalizeVariants(rawVariantList(raw));
    if (!variants.length) return null;
    var videoDims = originalDims(raw);
    return {
      key: type + ":" + (id || thumbnail || variants[0].url),
      id: id,
      kind: type,
      url: "",
      thumbnail: isPbsUrl(thumbnail) ? thumbnail : "",
      width: videoDims.width,
      height: videoDims.height,
      durationMs: Number(info.duration_millis || info.durationMs || raw.duration_millis) || 0,
      altText: String(raw.ext_alt_text || raw.alt_text || "").slice(0, 1000),
      variants: variants
    };
  }

  function rawMediaLists(node) {
    var lists = [];
    var legacy = node.legacy || {};
    if (legacy.extended_entities && Array.isArray(legacy.extended_entities.media)) {
      lists.push(legacy.extended_entities.media);
    }
    if (Array.isArray(node.media_entities2)) lists.push(node.media_entities2);
    if (Array.isArray(node.media_entities)) lists.push(node.media_entities);
    if (node.extended_entities && Array.isArray(node.extended_entities.media)) {
      lists.push(node.extended_entities.media);
    }
    if (legacy.entities && Array.isArray(legacy.entities.media)) {
      lists.push(legacy.entities.media);
    }
    if (node.entities && Array.isArray(node.entities.media)) lists.push(node.entities.media);
    return lists;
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

  function mergeNormalizedMedia(target, media) {
    if (!media) return;
    var identity = mediaIdentity(media);
    var existing = target.get(identity);
    if (!existing) {
      target.set(identity, media);
      return;
    }
    if (!existing.id && media.id) existing.id = media.id;

    if (media.kind === "photo") {
      if ((media.width * media.height) > (existing.width * existing.height)) {
        existing.url = media.url;
        existing.thumbnail = media.thumbnail;
        existing.width = media.width;
        existing.height = media.height;
      }
      if (!existing.altText && media.altText) existing.altText = media.altText;
      return;
    }

    var variants = new Map();
    (existing.variants || []).concat(media.variants || []).forEach(function (variant) {
      variants.set(variant.url, variant);
    });
    existing.variants = Array.from(variants.values()).sort(function (a, b) {
      return b.bitrate - a.bitrate || b.width * b.height - a.width * a.height;
    });
    if (!existing.thumbnail && media.thumbnail) existing.thumbnail = media.thumbnail;
    if (!existing.durationMs && media.durationMs) existing.durationMs = media.durationMs;
    if (!existing.width && media.width) existing.width = media.width;
    if (!existing.height && media.height) existing.height = media.height;
    if (!existing.altText && media.altText) existing.altText = media.altText;
  }

  function extractMedia(node) {
    var map = new Map();
    rawMediaLists(node).forEach(function (list) {
      list.slice(0, MAX_MEDIA_PER_TWEET).forEach(function (raw) {
        mergeNormalizedMedia(map, normalizeMedia(raw));
      });
    });
    return Array.from(map.values());
  }

  function tweetIdOf(node) {
    var value = node.rest_id || (node.legacy && node.legacy.id_str) ||
      node.id_str || (node.tweet && node.tweet.rest_id);
    return isTweetId(value) ? String(value) : "";
  }

  function extractAuthor(node) {
    var result =
      (node.core && node.core.user_results && node.core.user_results.result) ||
      (node.legacy && node.legacy.user_results && node.legacy.user_results.result) ||
      (node.user_results && node.user_results.result) ||
      node.user ||
      {};
    if (result.user && typeof result.user === "object") result = result.user;

    var core = result.core || {};
    var legacy = result.legacy || {};
    var screenName = core.screen_name || legacy.screen_name || result.screen_name || "";
    var name = core.name || legacy.name || result.name || "";
    if (!/^[A-Za-z0-9_]{1,30}$/.test(String(screenName))) screenName = "";
    return {
      name: String(name || "").slice(0, 120),
      screenName: String(screenName || "").slice(0, 30)
    };
  }

  function extractText(node) {
    var legacy = node.legacy || {};
    var details = node.details || {};
    var note = node.note_tweet && node.note_tweet.note_tweet_results &&
      node.note_tweet.note_tweet_results.result;
    var candidates = [
      note && note.text,
      legacy.full_text,
      details.full_text,
      legacy.text,
      node.full_text,
      node.text
    ].filter(function (text) {
      return typeof text === "string" && text.trim();
    });
    var text = candidates.sort(function (a, b) {
      return b.length - a.length;
    })[0] || "";
    return text.slice(0, 2000);
  }

  function dateFromId(id) {
    try {
      return new Date(Number((BigInt(id) >> 22n) + X_EPOCH_MS)).toISOString();
    } catch (error) {
      return "";
    }
  }

  function extractCreatedAt(node, id) {
    var details = node.details || {};
    var legacy = node.legacy || {};
    if (details.created_at_ms != null) {
      var time = Number(details.created_at_ms);
      if (Number.isFinite(time) && time > 0) {
        try {
          return new Date(time).toISOString();
        } catch (error) {
          /* fall through */
        }
      }
    }
    var value = legacy.created_at || node.created_at || details.created_at;
    if (typeof value === "string" && value) {
      var date = new Date(value);
      if (!Number.isNaN(date.getTime())) return date.toISOString();
    }
    return dateFromId(id);
  }

  function quoteIdOf(node) {
    var quote =
      (node.quoted_status_result && node.quoted_status_result.result) ||
      (node.legacy && node.legacy.quoted_status_result &&
        node.legacy.quoted_status_result.result) ||
      (node.quoted_tweet_results && node.quoted_tweet_results.result) ||
      (node.quoted_tweet_results) ||
      node.quoted_tweet ||
      null;
    if (quote && quote.tweet && !isTweetId(quote.rest_id)) quote = quote.tweet;

    var direct = node.quoted_status_id_str ||
      (node.legacy && node.legacy.quoted_status_id_str) ||
      (node.quoted_tweet_results && node.quoted_tweet_results.rest_id) ||
      (quote && (quote.rest_id || (quote.legacy && quote.legacy.id_str) || quote.id_str));
    if (isTweetId(direct)) return String(direct);

    var permalink =
      (node.legacy && node.legacy.quoted_status_permalink &&
        node.legacy.quoted_status_permalink.expanded) ||
      (quote && quote.permalink) ||
      "";
    var match = String(permalink).match(/\/status(?:es)?\/(\d{1,25})/);
    return match ? match[1] : "";
  }

  function parseTweetNode(node) {
    var id = tweetIdOf(node);
    if (!id) return null;
    var media = extractMedia(node);
    var quoteId = quoteIdOf(node);
    // Keep quote-only posts in the intermediate map so the quoted media can
    // be attached below. Posts with neither own nor quoted media are ignored.
    if (!media.length && !quoteId) return null;
    return {
      id: id,
      url: "https://x.com/i/status/" + id,
      author: extractAuthor(node),
      text: extractText(node),
      createdAt: extractCreatedAt(node, id),
      quoteId: quoteId,
      media: media.slice(0, MAX_MEDIA_PER_TWEET),
      source: "graphql"
    };
  }

  function mergeTweets(existing, incoming) {
    if (!existing.author.screenName && incoming.author.screenName) {
      existing.author = incoming.author;
    }
    if (!existing.author.name && incoming.author.name) existing.author.name = incoming.author.name;
    if ((incoming.text || "").length > (existing.text || "").length) existing.text = incoming.text;
    if (!existing.createdAt && incoming.createdAt) existing.createdAt = incoming.createdAt;
    if (!existing.quoteId && incoming.quoteId) existing.quoteId = incoming.quoteId;

    var mediaMap = new Map();
    existing.media.forEach(function (media) {
      mediaMap.set(mediaIdentity(media), media);
    });
    incoming.media.forEach(function (media) {
      mergeNormalizedMedia(mediaMap, media);
    });
    existing.media = Array.from(mediaMap.values()).slice(0, MAX_MEDIA_PER_TWEET);
  }

  function attachQuotedMedia(tweetsById) {
    tweetsById.forEach(function (tweet) {
      if (!tweet.quoteId || tweet.quoteId === tweet.id) return;
      var quoted = tweetsById.get(tweet.quoteId);
      if (!quoted || !quoted.media.length) return;

      var existingKeys = new Set(tweet.media.map(function (media) {
        return media.key;
      }));
      quoted.media.forEach(function (media) {
        var copy = Object.assign({}, media, {
          key: "q:" + media.key,
          fromQuote: true,
          quoteAuthor: quoted.author,
          quoteTweetId: quoted.id
        });
        if (!existingKeys.has(copy.key)) {
          existingKeys.add(copy.key);
          tweet.media.push(copy);
        }
      });
      tweet.quotedTweet = {
        id: quoted.id,
        author: quoted.author
      };
    });
  }

  function harvest(root) {
    if (!root || typeof root !== "object") return [];
    var tweetsById = new Map();
    var seen = new WeakSet();
    var stack = [root];
    var steps = 0;

    while (stack.length && steps < MAX_NODES) {
      steps += 1;
      var node = stack.pop();
      if (!node || typeof node !== "object") continue;
      if (seen.has(node)) continue;
      seen.add(node);

      if (!Array.isArray(node)) {
        try {
          var parsed = parseTweetNode(node);
          if (parsed && tweetsById.size < MAX_TWEETS) {
            var previous = tweetsById.get(parsed.id);
            if (previous) mergeTweets(previous, parsed);
            else tweetsById.set(parsed.id, parsed);
          }
        } catch (error) {
          /* A malformed node must not break capture. */
        }
      }

      if (Array.isArray(node)) {
        for (var index = 0; index < node.length; index += 1) {
          if (node[index] && typeof node[index] === "object") stack.push(node[index]);
        }
      } else {
        var keys;
        try {
          keys = Object.keys(node);
        } catch (error) {
          keys = [];
        }
        for (var keyIndex = 0; keyIndex < keys.length; keyIndex += 1) {
          var value;
          try {
            value = node[keys[keyIndex]];
          } catch (error) {
            continue;
          }
          if (value && typeof value === "object") stack.push(value);
        }
      }
    }

    attachQuotedMedia(tweetsById);
    return Array.from(tweetsById.values());
  }

  return {
    harvest: harvest,
    parseTweetNode: parseTweetNode,
    normalizeMedia: normalizeMedia,
    normalizeVariants: normalizeVariants,
    quoteIdOf: quoteIdOf
  };
});
