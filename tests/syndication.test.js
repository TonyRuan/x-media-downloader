"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const syndication = require("../lib/syndication.js");

test("generates X's syndication token", () => {
  assert.equal(syndication.syndicationToken("20"), "6dq1a2xwd93");
  assert.equal(
    syndication.syndicationToken("2039387543544758736"),
    "4xyxapa7xh"
  );
  const url = new URL(syndication.buildSyndicationUrl("20"));
  assert.equal(url.pathname, "/tweet-result");
  assert.equal(url.searchParams.get("id"), "20");
  assert.equal(url.searchParams.get("token"), "6dq1a2xwd93");
});

test("normalizes photos, MP4 video and quoted media", () => {
  const data = {
    __typename: "Tweet",
    id_str: "12345",
    text: "Hello world",
    created_at: "2026-12-02T12:00:00.000Z",
    user: { name: "NASA", screen_name: "NASA" },
    mediaDetails: [{
      type: "photo",
      id_str: "photo-1",
      media_url_https: "https://pbs.twimg.com/media/photo1.jpg",
      original_info: { width: 1200, height: 800 }
    }, {
      type: "video",
      id_str: "video-1",
      media_url_https: "https://pbs.twimg.com/amplify_video_thumb/video1/img/poster.jpg",
      original_info: { width: 1920, height: 1080 },
      video_info: {
        duration_millis: 120000,
        variants: [{
          content_type: "video/mp4",
          bitrate: 5000000,
          url: "https://video.twimg.com/amplify_video/video1/vid/avc1/1920x1080/a.mp4"
        }, {
          content_type: "application/x-mpegURL",
          url: "https://video.twimg.com/amplify_video/video1/pl/a.m3u8"
        }]
      }
    }],
    quoted_tweet: {
      id_str: "67890",
      text: "Quoted",
      user: { name: "Other", screen_name: "other" },
      mediaDetails: [{
        type: "photo",
        id_str: "quoted-photo",
        media_url_https: "https://pbs.twimg.com/media/quoted.jpg"
      }]
    }
  };

  const tweet = syndication.normalizeSyndication(data, { id: "12345" });
  assert.equal(tweet.id, "12345");
  assert.equal(tweet.author.screenName, "NASA");
  assert.equal(tweet.media.length, 3);
  assert.equal(tweet.media[0].kind, "photo");
  assert.equal(tweet.media[1].kind, "video");
  assert.equal(tweet.media[1].variants.length, 1);
  assert.equal(tweet.media[1].variants[0].label, "1080p");
  assert.equal(tweet.media[2].fromQuote, true);
  assert.equal(tweet.media[2].quoteAuthor.screenName, "other");
  assert.equal(tweet.quotedTweet.id, "67890");
});

test("rejects tombstones", () => {
  assert.throws(
    () => syndication.normalizeSyndication({ __typename: "TweetTombstone" }, { id: "1" }),
    (error) => error.code === "NOT_FOUND"
  );
});
