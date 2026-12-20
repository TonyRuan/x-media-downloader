"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const parser = require("../lib/x-parser.js");

function user(handle, name) {
  return {
    core: { screen_name: handle, name },
    rest_id: "42"
  };
}

test("extracts legacy GraphQL media, text and author", () => {
  const root = {
    data: {
      threaded_conversation_with_injections_v2: {
        instructions: [{
          type: "TimelineAddEntries",
          entries: [{
            content: {
              itemContent: {
                tweet_results: {
                  result: {
                    __typename: "Tweet",
                    rest_id: "100",
                    core: { user_results: { result: user("NASA", "NASA") } },
                    legacy: {
                      full_text: "A post with media",
                      created_at: "Wed Dec 02 12:00:00 +0000 2026",
                      extended_entities: {
                        media: [{
                          id_str: "photo-1",
                          type: "photo",
                          media_url_https: "https://pbs.twimg.com/media/photo1.jpg",
                          original_info: { width: 1200, height: 800 }
                        }, {
                          id_str: "video-1",
                          type: "video",
                          media_url_https: "https://pbs.twimg.com/amplify_video_thumb/video1/img/poster.jpg",
                          video_info: {
                            duration_millis: 65000,
                            variants: [{
                              content_type: "video/mp4",
                              bitrate: 2176000,
                              url: "https://video.twimg.com/amplify_video/video1/vid/avc1/1280x720/a.mp4?tag=12"
                            }, {
                              content_type: "application/x-mpegURL",
                              url: "https://video.twimg.com/amplify_video/video1/pl/a.m3u8"
                            }]
                          }
                        }]
                      }
                    }
                  }
                }
              }
            }
          }]
        }]
      }
    }
  };

  const tweets = parser.harvest(root);
  assert.equal(tweets.length, 1);
  const tweet = tweets[0];
  assert.equal(tweet.id, "100");
  assert.equal(tweet.author.screenName, "NASA");
  assert.equal(tweet.text, "A post with media");
  assert.equal(tweet.media.length, 2);
  assert.equal(tweet.media[0].kind, "photo");
  assert.equal(tweet.media[1].kind, "video");
  assert.equal(tweet.media[1].variants.length, 1);
  assert.equal(tweet.media[1].variants[0].label, "720p");
  assert.equal(tweet.media[1].durationMs, 65000);
});

test("supports the newer media_entities2 shape", () => {
  const root = {
    data: {
      tweet_result_by_rest_id: {
        result: {
          __typename: "Tweet",
          rest_id: "200",
          core: { user_results: { result: user("elonmusk", "Elon Musk") } },
          details: {
            full_text: "New shape",
            created_at_ms: 1786631370000
          },
          media_entities2: [{
            id_str: "new-photo",
            type: "photo",
            media_url_https: "https://pbs.twimg.com/media/new.jpg",
            original_info: { width: 1000, height: 1000 }
          }]
        }
      }
    }
  };
  const tweets = parser.harvest(root);
  assert.equal(tweets.length, 1);
  assert.equal(tweets[0].id, "200");
  assert.equal(tweets[0].author.screenName, "elonmusk");
  assert.equal(tweets[0].text, "New shape");
  assert.equal(tweets[0].media[0].width, 1000);
});

test("attaches quoted media and marks its origin", () => {
  const quoted = {
    __typename: "Tweet",
    rest_id: "300",
    core: { user_results: { result: user("quoted_user", "Quoted") } },
    details: { full_text: "Quoted post" },
    media_entities2: [{
      id_str: "quoted-photo",
      type: "photo",
      media_url_https: "https://pbs.twimg.com/media/quoted.jpg",
      original_info: { width: 600, height: 600 }
    }]
  };
  const root = {
    data: {
      result: {
        __typename: "Tweet",
        rest_id: "301",
        core: { user_results: { result: user("author", "Author") } },
        details: { full_text: "Parent post" },
        media_entities2: [{
          id_str: "parent-photo",
          type: "photo",
          media_url_https: "https://pbs.twimg.com/media/parent.jpg",
          original_info: { width: 700, height: 700 }
        }],
        quoted_tweet_results: {
          rest_id: "300",
          result: quoted
        }
      }
    }
  };
  const tweets = parser.harvest(root);
  const parent = tweets.find((tweet) => tweet.id === "301");
  assert.equal(parent.media.length, 2);
  const quoteMedia = parent.media.find((media) => media.fromQuote);
  assert.equal(quoteMedia.kind, "photo");
  assert.equal(quoteMedia.quoteAuthor.screenName, "quoted_user");
  assert.equal(quoteMedia.key, "q:photo:quoted-photo");
  assert.equal(parent.quotedTweet.id, "300");
});

test("supports a post whose only media is in the quoted post", () => {
  const root = {
    data: {
      result: {
        __typename: "Tweet",
        rest_id: "302",
        core: { user_results: { result: user("commenter", "Commenter") } },
        details: { full_text: "Look at this" },
        media_entities2: [],
        quoted_tweet_results: {
          rest_id: "303",
          result: {
            __typename: "Tweet",
            rest_id: "303",
            core: { user_results: { result: user("source", "Source") } },
            details: { full_text: "Original" },
            media_entities2: [{
              id_str: "quote-only-video",
              type: "video",
              media_url_https: "https://pbs.twimg.com/amplify_video_thumb/3/img/p.jpg",
              video_info: {
                variants: [{
                  content_type: "video/mp4",
                  url: "https://video.twimg.com/amplify_video/3/vid/avc1/640x360/a.mp4"
                }]
              }
            }]
          }
        }
      }
    }
  };
  const tweets = parser.harvest(root);
  const parent = tweets.find((tweet) => tweet.id === "302");
  assert.ok(parent);
  assert.equal(parent.media.length, 1);
  assert.equal(parent.media[0].fromQuote, true);
  assert.equal(parent.media[0].quoteAuthor.screenName, "source");
});

test("deduplicates the same media from entities and extended_entities", () => {
  const photo = {
    id_str: "same-photo",
    type: "photo",
    media_url_https: "https://pbs.twimg.com/media/same.jpg",
    original_info: { width: 500, height: 500 }
  };
  const root = {
    rest_id: "400",
    core: { user_results: { result: user("author", "Author") } },
    legacy: {
      full_text: "Dedup",
      entities: { media: [photo] },
      extended_entities: { media: [photo] }
    }
  };
  const tweets = parser.harvest(root);
  assert.equal(tweets[0].media.length, 1);
});

test("merges the same photo when one shape provides an id and the other relies on its URL", () => {
  const root = {
    data: {
      tweet_result_by_rest_id: {
        result: {
          __typename: "Tweet",
          rest_id: "401",
          core: { user_results: { result: user("NASA", "NASA") } },
          details: { full_text: "Same photo, two shapes" },
          media_entities2: [{
            id_str: "2130035762536050688",
            type: "photo",
            media_url_https: "https://pbs.twimg.com/media/HY9oPZjW8AA6ZJJ.jpg",
            original_info: { width: 1200, height: 800 }
          }],
          legacy: {
            full_text: "Same photo, two shapes",
            extended_entities: {
              media: [{
                type: "photo",
                media_url_https: "https://pbs.twimg.com/media/HY9oPZjW8AA6ZJJ.jpg?name=large",
                original_info: { width: 1200, height: 800 }
              }]
            }
          }
        }
      }
    }
  };
  const tweets = parser.harvest(root);
  assert.equal(tweets.length, 1);
  assert.equal(tweets[0].media.length, 1);
  assert.equal(tweets[0].media[0].id, "2130035762536050688");
  assert.equal(
    tweets[0].media[0].url.split("?")[0],
    "https://pbs.twimg.com/media/HY9oPZjW8AA6ZJJ.jpg"
  );
});

test("ignores videos without an MP4 rendition", () => {
  const root = {
    rest_id: "500",
    core: { user_results: { result: user("author", "Author") } },
    legacy: {
      full_text: "HLS only",
      extended_entities: {
        media: [{
          id_str: "hls-video",
          type: "video",
          media_url_https: "https://pbs.twimg.com/amplify_video_thumb/1/img/p.jpg",
          video_info: {
            variants: [{
              content_type: "application/x-mpegURL",
              url: "https://video.twimg.com/a.m3u8"
            }]
          }
        }]
      }
    }
  };
  assert.deepEqual(parser.harvest(root), []);
});
