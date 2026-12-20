"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const XMD = require("../lib/model.js");

test("parses X and Twitter post URLs", () => {
  assert.deepEqual(XMD.parseTweetInput("https://x.com/NASA/status/12345?s=20"), {
    id: "12345",
    handle: "NASA",
    url: "https://x.com/NASA/status/12345"
  });
  assert.equal(XMD.parseTweetInput("x.com/jack/status/20/photo/1").id, "20");
  assert.equal(XMD.parseTweetInput("https://twitter.com/i/web/status/99").handle, "");
  assert.equal(XMD.parseTweetInput("https://mobile.twitter.com/user/status/77").handle, "user");
  assert.equal(XMD.parseTweetInput("123456789").id, "123456789");
  assert.equal(XMD.parseTweetInput("https://example.com/user/status/123"), null);
  assert.equal(XMD.parseTweetInput("https://x.com/user"), null);
});

test("builds original and thumbnail image URLs", () => {
  const url = "https://pbs.twimg.com/media/ABC.jpg?format=jpg&name=small";
  assert.equal(
    XMD.imageOriginalUrl(url),
    "https://pbs.twimg.com/media/ABC.jpg?format=jpg&name=orig"
  );
  assert.equal(
    XMD.imageThumbUrl(url, "medium"),
    "https://pbs.twimg.com/media/ABC.jpg?format=jpg&name=medium"
  );
  assert.equal(XMD.imageOriginalUrl("https://example.com/a.jpg"), "");
});

test("normalizes MP4 renditions and drops HLS", () => {
  const variants = XMD.normalizeMp4Variants([
    { content_type: "application/x-mpegURL", url: "https://video.twimg.com/a.m3u8" },
    {
      content_type: "video/mp4",
      url: "https://video.twimg.com/amplify_video/1/vid/avc1/640x360/low.mp4?tag=1",
      bitrate: 832000
    },
    {
      content_type: "video/mp4",
      url: "https://video.twimg.com/amplify_video/1/vid/avc1/1920x1080/high.mp4?tag=1",
      bitrate: 5000000
    },
    {
      content_type: "video/mp4",
      url: "https://evil.example/video.mp4"
    }
  ]);
  assert.equal(variants.length, 2);
  assert.equal(variants[0].label, "1080p");
  assert.equal(variants[0].bitrate, 5000000);
  assert.equal(variants[1].height, 360);
});

test("selects the requested quality cap", () => {
  const media = {
    variants: [
      { url: "1080", height: 1080, width: 1920, bitrate: 5000 },
      { url: "720", height: 720, width: 1280, bitrate: 2500 },
      { url: "480", height: 480, width: 854, bitrate: 900 }
    ]
  };
  assert.equal(XMD.selectVariant(media, "best").url, "1080");
  assert.equal(XMD.selectVariant(media, "720").url, "720");
  assert.equal(XMD.selectVariant(media, "900").url, "720");
  assert.equal(XMD.selectVariant(media, "360").url, "1080");
  assert.equal(XMD.selectVariant({ variants: [] }, "720"), null);
});

test("uses the short side for vertical video quality", () => {
  const vertical = {
    variants: [
      { url: "vertical-1080", width: 1080, height: 1920, bitrate: 5000 },
      { url: "vertical-720", width: 720, height: 1280, bitrate: 2500 },
      { url: "vertical-480", width: 480, height: 854, bitrate: 900 }
    ]
  };
  assert.equal(XMD.variantShortSide(vertical.variants[0]), 1080);
  assert.equal(XMD.selectVariant(vertical, "best").url, "vertical-1080");
  assert.equal(XMD.selectVariant(vertical, "720").url, "vertical-720");
  assert.equal(XMD.selectVariant(vertical, "1080").url, "vertical-1080");
});

test("creates safe, descriptive filenames", () => {
  const tweet = { id: "12345", author: { screenName: "NASA" } };
  const photo = { kind: "photo", url: "https://pbs.twimg.com/media/a.jpg" };
  assert.equal(XMD.buildFilename(tweet, photo, 1, "best"), "NASA_12345_01_photo.jpg");

  const quotedVideo = {
    kind: "video",
    fromQuote: true,
    quoteAuthor: { screenName: "other_user" },
    variants: [{ url: "https://video.twimg.com/v/1/1280x720/a.mp4", height: 720, bitrate: 1 }]
  };
  assert.equal(
    XMD.buildFilename(tweet, quotedVideo, 2, "best"),
    "NASA_12345_02_quote-other_user_720p.mp4"
  );

  const gif = {
    kind: "gif",
    variants: [{ url: "https://video.twimg.com/v/1/480x270/a.mp4", height: 480, bitrate: 1 }]
  };
  assert.equal(XMD.buildFilename(tweet, gif, 3, "best"), "NASA_12345_03_gif.mp4");
});

test("normalizes unsafe folder settings", () => {
  const settings = XMD.normalizeSettings({
    folder: ' bad/name:*? ',
    subfolder: false,
    quality: "nonsense",
    showButtons: false,
    hoverButton: false,
    gifAsGif: false
  });
  assert.equal(settings.folder, "bad name");
  assert.equal(settings.subfolder, false);
  assert.equal(settings.quality, "best");
  assert.equal(settings.showButtons, false);
  assert.equal(settings.hoverButton, false);
  assert.equal(settings.gifAsGif, false);
  assert.equal(XMD.folderForSettings(settings), "");
  assert.equal(XMD.normalizeSettings({}).hoverButton, true);
  assert.equal(XMD.normalizeSettings({}).gifAsGif, true);
});

test("matches a hovered DOM photo or video thumbnail to its media item", () => {
  const media = [{
    id: "photo1",
    kind: "photo",
    url: "https://pbs.twimg.com/media/photo1.jpg?name=small",
    thumbnail: "https://pbs.twimg.com/media/photo1.jpg?name=small"
  }, {
    id: "video1",
    kind: "video",
    url: "",
    thumbnail: "https://pbs.twimg.com/amplify_video_thumb/video1/img/poster.jpg",
    variants: []
  }, {
    id: "gif1",
    kind: "gif",
    url: "",
    thumbnail: "https://pbs.twimg.com/tweet_video_thumb/gif1.jpg",
    variants: []
  }];

  assert.equal(
    XMD.pbsMediaIdFromUrl("https://pbs.twimg.com/media/photo1.jpg?name=small"),
    "photo1"
  );
  assert.equal(
    XMD.pbsMediaIdFromUrl("https://pbs.twimg.com/amplify_video_thumb/video1/img/poster.jpg"),
    "video1"
  );
  assert.equal(
    XMD.pbsMediaIdFromUrl("https://pbs.twimg.com/tweet_video_thumb/gif1.jpg"),
    "gif1"
  );
  assert.equal(
    XMD.findMediaByDomUrl(media, "https://pbs.twimg.com/media/photo1.jpg?name=small", "photo").id,
    "photo1"
  );
  assert.equal(
    XMD.findMediaByDomUrl(
      media,
      "https://pbs.twimg.com/amplify_video_thumb/video1/img/poster.jpg?name=small",
      "video"
    ).id,
    "video1"
  );
  assert.equal(
    XMD.findMediaByDomUrl(media, "https://pbs.twimg.com/media/unknown.jpg", "video"),
    null
  );
  assert.equal(
    XMD.findMediaByDomUrl(media, "https://pbs.twimg.com/media/unknown.jpg", "photo").id,
    "photo1"
  );
  assert.equal(
    XMD.findMediaByDomUrl([media[1]], "", "video").id,
    "video1"
  );
});
