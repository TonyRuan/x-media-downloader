/**
 * Normalizes X's public syndication tweet response.
 * Used as a fallback when a tweet was not captured from the page's GraphQL traffic.
 */
(function (root, factory) {
  "use strict";
  var api = factory(
    typeof module === "object" && module.exports ? require("./model.js") : root.XMD
  );
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.XMDSyndication = api;
})(typeof globalThis !== "undefined" ? globalThis : self, function (XMD) {
  "use strict";

  var SYNDICATION_ENDPOINT = "https://cdn.syndication.twimg.com/tweet-result";

  function syndicationToken(id) {
    return ((Number(id) / 1e15) * Math.PI)
      .toString(36)
      .replace(/(0+|\.)/g, "");
  }

  function buildSyndicationUrl(id, lang) {
    var url = new URL(SYNDICATION_ENDPOINT);
    url.searchParams.set("id", String(id));
    url.searchParams.set("token", syndicationToken(id));
    url.searchParams.set("lang", lang || "en");
    return url.href;
  }

  function mediaId(raw) {
    return String(raw.id_str || raw.media_key || raw.id || raw.url || raw.media_url_https || "");
  }

  function mediaDimensions(raw) {
    var info = raw.original_info || {};
    return {
      width: Number(info.width || raw.width) || 0,
      height: Number(info.height || raw.height) || 0
    };
  }

  function normalizeMedia(raw) {
    if (!raw || typeof raw !== "object") return null;
    if (raw.ext_media_availability && raw.ext_media_availability.status === "Unavailable") {
      return null;
    }
    var type = String(raw.type || "").toLowerCase();
    if (type === "image") type = "photo";
    if (!type && (raw.video_info || raw.videoInfo || raw.variants)) type = "video";

    if (type === "photo" || (!type && (raw.media_url_https || raw.url) && !raw.video_info)) {
      var photoUrl = String(raw.media_url_https || raw.url || "");
      if (!XMD.isPbsUrl(photoUrl)) return null;
      var dims = mediaDimensions(raw);
      return {
        key: "photo:" + (mediaId(raw) || photoUrl),
        id: mediaId(raw),
        kind: "photo",
        url: photoUrl,
        thumbnail: photoUrl,
        width: dims.width,
        height: dims.height,
        altText: String(raw.ext_alt_text || raw.alt_text || "").slice(0, 1000)
      };
    }

    if (type !== "video" && type !== "animated_gif" && type !== "gif") return null;
    var info = raw.video_info || raw.videoInfo || {};
    var variants = XMD.normalizeMp4Variants(info.variants || raw.variants || []);
    if (!variants.length) return null;
    var thumbnail = String(raw.media_url_https || raw.thumbnail_url || info.poster || "");
    var videoDims = mediaDimensions(raw);
    return {
      key: (type === "video" ? "video:" : "gif:") + (mediaId(raw) || variants[0].url),
      id: mediaId(raw),
      kind: type === "video" ? "video" : "gif",
      url: "",
      thumbnail: XMD.isPbsUrl(thumbnail) ? thumbnail : "",
      width: videoDims.width,
      height: videoDims.height,
      durationMs: Number(info.duration_millis || raw.duration_millis) || 0,
      altText: String(raw.ext_alt_text || raw.alt_text || "").slice(0, 1000),
      variants: variants
    };
  }

  function appendMedia(target, seenUrls, raw, fromQuote, quoteAuthor) {
    var media = normalizeMedia(raw);
    if (!media) return;
    var identity = fromQuote ? "q:" + media.key : media.key;
    var urlIdentity = media.url || media.thumbnail;
    if (target.some(function (item) {
      return item.key === identity || (urlIdentity && (item.url === urlIdentity));
    })) return;
    if (urlIdentity && seenUrls[urlIdentity]) return;
    if (urlIdentity) seenUrls[urlIdentity] = true;
    media.key = identity;
    if (fromQuote) {
      media.fromQuote = true;
      media.quoteAuthor = quoteAuthor || null;
    }
    target.push(media);
  }

  function collectMedia(data, fromQuote, quoteAuthor) {
    var output = [];
    var seenUrls = Object.create(null);
    var list = Array.isArray(data.mediaDetails) ? data.mediaDetails : [];
    list.forEach(function (raw) {
      appendMedia(output, seenUrls, raw, fromQuote, quoteAuthor);
    });

    if (Array.isArray(data.photos)) {
      data.photos.forEach(function (photo) {
        appendMedia(output, seenUrls, {
          type: "photo",
          media_url_https: photo.url || photo.media_url_https,
          width: photo.width,
          height: photo.height
        }, fromQuote, quoteAuthor);
      });
    }

    if (data.video && typeof data.video === "object") {
      appendMedia(output, seenUrls, data.video, fromQuote, quoteAuthor);
    }

    var entities = data.entities && Array.isArray(data.entities.media) ? data.entities.media : [];
    entities.forEach(function (raw) {
      appendMedia(output, seenUrls, raw, fromQuote, quoteAuthor);
    });
    return output;
  }

  function normalizeSyndication(data, options) {
    options = options || {};
    if (!data || typeof data !== "object") {
      var invalid = new Error("Unexpected response from X.");
      invalid.code = "BAD_RESPONSE";
      throw invalid;
    }
    if (data.__typename === "TweetTombstone") {
      var tombstone = new Error("This post is unavailable.");
      tombstone.code = "NOT_FOUND";
      throw tombstone;
    }
    if (data.tweet && typeof data.tweet === "object") data = data.tweet;

    var id = String(data.id_str || data.id || options.id || "");
    if (!XMD.isTweetId(id)) {
      var badId = new Error("Could not read this post id.");
      badId.code = "BAD_RESPONSE";
      throw badId;
    }

    var user = data.user || {};
    var handle = String(user.screen_name || options.handle || "");
    if (!/^[A-Za-z0-9_]{1,30}$/.test(handle)) handle = "";
    var author = {
      name: String(user.name || "").slice(0, 120),
      screenName: handle
    };

    var tweet = {
      id: id,
      url: XMD.tweetUrl(id, handle),
      author: author,
      text: String(data.text || data.full_text || "").slice(0, 2000),
      createdAt: data.created_at || XMD.dateFromTweetId(id),
      quoteId: "",
      media: collectMedia(data, false, null),
      source: "syndication"
    };

    var quoted = data.quoted_tweet;
    if (quoted && typeof quoted === "object") {
      var quoteId = String(quoted.id_str || quoted.id || "");
      var quoteUser = quoted.user || {};
      var quoteHandle = String(quoteUser.screen_name || "");
      if (!/^[A-Za-z0-9_]{1,30}$/.test(quoteHandle)) quoteHandle = "";
      var quoteAuthor = {
        name: String(quoteUser.name || "").slice(0, 120),
        screenName: quoteHandle
      };
      var quoteMedia = collectMedia(quoted, true, quoteAuthor);
      if (quoteMedia.length) {
        tweet.quoteId = XMD.isTweetId(quoteId) ? quoteId : "";
        tweet.media = tweet.media.concat(quoteMedia);
        tweet.quotedTweet = {
          id: quoteId,
          author: quoteAuthor
        };
      }
    }

    return tweet;
  }

  return {
    SYNDICATION_ENDPOINT: SYNDICATION_ENDPOINT,
    syndicationToken: syndicationToken,
    buildSyndicationUrl: buildSyndicationUrl,
    normalizeSyndication: normalizeSyndication
  };
});
