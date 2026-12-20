"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createBackgroundHarness() {
  const storageSession = new Map();
  const storageSync = new Map();
  const downloads = [];
  const offscreenCalls = [];
  let downloadSequence = 0;
  let fetchImpl = () => Promise.reject(new Error("fetch not mocked"));
  let offscreenResponse = {
    ok: true,
    url: "blob:chrome-extension://test-extension/generated-gif",
    width: 480,
    height: 270,
    frames: 50,
    truncated: false
  };
  let onMessage = null;

  const sandbox = {
    console: {
      log: console.log.bind(console),
      warn() {},
      error: console.error.bind(console)
    },
    URL,
    URLSearchParams,
    AbortController,
    Map,
    Set,
    Promise,
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Error,
    RegExp,
    BigInt,
    setTimeout(fn, ms) {
      const timer = setTimeout(fn, ms);
      if (timer && timer.unref) timer.unref();
      return timer;
    },
    clearTimeout,
    fetch: (...args) => fetchImpl(...args),
    chrome: {
      storage: {
        session: {
          get(key) {
            return Promise.resolve(storageSession.has(key)
              ? { [key]: storageSession.get(key) }
              : {});
          },
          set(values) {
            Object.keys(values).forEach((key) => storageSession.set(key, values[key]));
            return Promise.resolve();
          }
        },
        sync: {
          get(key) {
            return Promise.resolve(storageSync.has(key)
              ? { [key]: storageSync.get(key) }
              : {});
          },
          set(values) {
            Object.keys(values).forEach((key) => storageSync.set(key, values[key]));
            return Promise.resolve();
          }
        }
      },
      downloads: {
        download(options) {
          downloads.push(options);
          downloadSequence += 1;
          return Promise.resolve(downloadSequence);
        }
      },
      runtime: {
        id: "test-extension",
        onInstalled: { addListener() {} },
        onMessage: {
          addListener(fn) {
            onMessage = fn;
          }
        },
        getURL(relativePath) {
          return "chrome-extension://test-extension/" + relativePath;
        },
        getContexts() {
          return Promise.resolve([]);
        },
        sendMessage(message) {
          if (message && message.type === "CONVERT_GIF") {
            return Promise.resolve(offscreenResponse);
          }
          return Promise.resolve();
        }
      },
      offscreen: {
        createDocument(options) {
          offscreenCalls.push(options);
          return Promise.resolve();
        }
      },
      contextMenus: {
        removeAll(callback) {
          if (callback) callback();
        },
        create() {},
        onClicked: { addListener() {} }
      },
      commands: {
        onCommand: { addListener() {} }
      },
      action: {
        setBadgeBackgroundColor() {},
        setBadgeTextColor() {},
        setBadgeText() {}
      },
      tabs: {
        query() {
          return Promise.resolve([]);
        }
      }
    }
  };

  const context = vm.createContext(sandbox);
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  const importScripts = (...files) => {
    for (const file of files) {
      const code = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
      vm.runInContext(code, context, { filename: file });
    }
  };
  context.importScripts = importScripts;
  importScripts("lib/model.js", "lib/syndication.js");
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "..", "background.js"), "utf8"),
    context,
    { filename: "background.js" }
  );

  return {
    context,
    sandbox,
    storageSession,
    storageSync,
    downloads,
    offscreenCalls,
    get onMessage() {
      return onMessage;
    },
    setFetch(fn) {
      fetchImpl = fn;
    },
    setOffscreenResponse(response) {
      offscreenResponse = response;
    }
  };
}

const sampleTweet = {
  id: "1234567890",
  url: "https://x.com/NASA/status/1234567890",
  author: { name: "NASA", screenName: "NASA" },
  text: "Sample post",
  createdAt: "2026-12-02T12:00:00.000Z",
  media: [{
    key: "photo:p1",
    id: "p1",
    kind: "photo",
    url: "https://pbs.twimg.com/media/p1.jpg?format=jpg&name=small",
    thumbnail: "https://pbs.twimg.com/media/p1.jpg?format=jpg&name=small"
  }, {
    key: "video:v1",
    id: "v1",
    kind: "video",
    url: "",
    thumbnail: "https://pbs.twimg.com/amplify_video_thumb/v1/img/p.jpg",
    variants: [{
      url: "https://video.twimg.com/amplify_video/v1/vid/avc1/854x480/a.mp4",
      width: 854,
      height: 480,
      bitrate: 900000,
      label: "480p",
      contentType: "video/mp4"
    }, {
      url: "https://video.twimg.com/amplify_video/v1/vid/avc1/1280x720/a.mp4",
      width: 1280,
      height: 720,
      bitrate: 2500000,
      label: "720p",
      contentType: "video/mp4"
    }]
  }]
};

test("background caches tweets and downloads selected media with settings", async () => {
  const harness = createBackgroundHarness();
  await harness.context.ready;

  const cached = await harness.context.handleMessage({
    type: "CACHE_TWEETS",
    tweets: [sampleTweet]
  }, {});
  assert.equal(cached.ok, true);
  assert.equal(cached.count, 1);

  const lookup = await harness.context.handleMessage({
    type: "GET_TWEET",
    id: sampleTweet.id
  }, {});
  assert.equal(lookup.ok, true);
  assert.equal(lookup.tweet.media.length, 2);
  assert.equal(lookup.tweet.media[1].variants[0].label, "720p");

  const saved = await harness.context.handleMessage({
    type: "SAVE_SETTINGS",
    settings: {
      folder: "My/X",
      subfolder: true,
      quality: "720",
      showButtons: true,
      hoverButton: false
    }
  }, {});
  assert.equal(saved.ok, true);
  assert.equal(saved.settings.folder, "My X");
  assert.equal(saved.settings.hoverButton, false);

  const result = await harness.context.handleMessage({
    type: "DOWNLOAD_TWEET_MEDIA",
    tweetId: sampleTweet.id,
    tweet: lookup.tweet,
    keys: lookup.tweet.media.map((media) => media.key)
  }, {});
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(harness.downloads.length, 2);
  assert.equal(
    harness.downloads[0].filename,
    "My X/NASA_1234567890_01_photo.jpg"
  );
  assert.match(harness.downloads[0].url, /name=orig/);
  assert.equal(
    harness.downloads[1].filename,
    "My X/NASA_1234567890_02_720p.mp4"
  );
  assert.match(harness.downloads[1].url, /1280x720/);

  const capped = await harness.context.handleMessage({
    type: "DOWNLOAD_TWEET_MEDIA",
    tweetId: sampleTweet.id,
    tweet: lookup.tweet,
    keys: [lookup.tweet.media[1].key],
    quality: "540"
  }, {});
  assert.equal(capped.ok, true);
  assert.match(harness.downloads[2].url, /854x480/);
  assert.match(harness.downloads[2].filename, /480p\.mp4$/);
});

test("background merges the same media cached under a different key shape", async () => {
  const harness = createBackgroundHarness();
  await harness.context.ready;

  await harness.context.handleMessage({
    type: "CACHE_TWEETS",
    tweets: [{
      id: "2130037478379663637",
      author: { name: "NASA", screenName: "NASA" },
      media: [{
        id: "2130035762536050688",
        kind: "photo",
        url: "https://pbs.twimg.com/media/HY9oPZjW8AA6ZJJ.jpg?format=jpg&name=large"
      }, {
        id: "2130034353698713600",
        kind: "photo",
        url: "https://pbs.twimg.com/media/HY9m9ZOXMAAfqak.jpg?format=jpg&name=large"
      }]
    }]
  }, {});

  // Second response has no media id, so the fallback key is the URL. It must
  // still merge with the entry cached under the id-based key.
  await harness.context.handleMessage({
    type: "CACHE_TWEETS",
    tweets: [{
      id: "2130037478379663637",
      author: { name: "NASA", screenName: "NASA" },
      media: [{
        kind: "photo",
        url: "https://pbs.twimg.com/media/HY9oPZjW8AA6ZJJ.jpg?format=jpg&name=small",
        width: 2000,
        height: 1500,
        altText: "A Roman image of the Carina Nebula Complex"
      }]
    }]
  }, {});

  const lookup = await harness.context.handleMessage({
    type: "GET_TWEET",
    id: "2130037478379663637"
  }, {});
  assert.equal(lookup.ok, true);
  assert.equal(lookup.tweet.media.length, 2);
  assert.equal(lookup.tweet.media[0].id, "2130035762536050688");
  assert.equal(lookup.tweet.media[0].width, 2000);
  assert.equal(lookup.tweet.media[0].altText, "A Roman image of the Carina Nebula Complex");
  assert.equal(
    lookup.tweet.media[1].url,
    "https://pbs.twimg.com/media/HY9m9ZOXMAAfqak.jpg?format=jpg&name=large"
  );
});

const sampleGifTweet = {
  id: "555000111",
  author: { name: "NASA", screenName: "NASA" },
  media: [{
    key: "gif:g1",
    id: "g1",
    kind: "gif",
    thumbnail: "https://pbs.twimg.com/tweet_video_thumb/g1.jpg",
    variants: [{
      url: "https://video.twimg.com/tweet_video/g1.mp4",
      width: 480,
      height: 270,
      bitrate: 0,
      label: "480p",
      contentType: "video/mp4"
    }]
  }]
};

test("background converts animated GIF media to a real GIF", async () => {
  const harness = createBackgroundHarness();
  await harness.context.ready;
  await harness.context.handleMessage({
    type: "CACHE_TWEETS",
    tweets: [sampleGifTweet]
  }, {});
  const result = await harness.context.handleMessage({
    type: "DOWNLOAD_TWEET_MEDIA",
    tweetId: sampleGifTweet.id,
    quality: "best"
  }, {});
  assert.equal(result.ok, true);
  assert.equal(result.count, 1);
  assert.deepEqual(Array.from(result.warnings), []);
  assert.equal(harness.offscreenCalls.length, 1);
  assert.deepEqual(
    Array.from(harness.offscreenCalls[0].reasons),
    ["BLOBS", "DOM_PARSER"]
  );
  assert.match(harness.downloads[0].url, /^blob:chrome-extension:/);
  assert.match(harness.downloads[0].filename, /_gif\.gif$/);
});

test("background falls back to MP4 when GIF conversion fails", async () => {
  const harness = createBackgroundHarness();
  await harness.context.ready;
  harness.setOffscreenResponse({
    ok: false,
    code: "GIF_CONVERT_FAILED",
    error: "conversion failed"
  });
  await harness.context.handleMessage({
    type: "CACHE_TWEETS",
    tweets: [sampleGifTweet]
  }, {});
  const result = await harness.context.handleMessage({
    type: "DOWNLOAD_TWEET_MEDIA",
    tweetId: sampleGifTweet.id,
    quality: "best"
  }, {});
  assert.equal(result.ok, true);
  assert.equal(result.count, 1);
  assert.match(harness.downloads[0].url, /^https:\/\/video\.twimg\.com\//);
  assert.match(harness.downloads[0].filename, /_gif\.mp4$/);
  assert.match(result.warnings[0], /GIF/);
});

test("background rejects untrusted media URLs", async () => {
  const harness = createBackgroundHarness();
  await harness.context.ready;
  const cached = await harness.context.handleMessage({
    type: "CACHE_TWEETS",
    tweets: [{
      id: "999",
      author: { screenName: "test" },
      media: [{
        kind: "photo",
        id: "bad",
        url: "https://evil.example/image.jpg"
      }]
    }]
  }, {});
  assert.equal(cached.count, 0);
  assert.equal(harness.context.tweetCache.has("999"), false);
});

test("background falls back to X syndication and quality overrides", async () => {
  const harness = createBackgroundHarness();
  await harness.context.ready;
  harness.setFetch(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      __typename: "Tweet",
      id_str: "777",
      text: "Public fallback",
      user: { name: "Public", screen_name: "public_user" },
      mediaDetails: [{
        type: "video",
        id_str: "vid",
        media_url_https: "https://pbs.twimg.com/amplify_video_thumb/vid/img/p.jpg",
        video_info: {
          variants: [{
            content_type: "video/mp4",
            bitrate: 5000000,
            url: "https://video.twimg.com/amplify_video/vid/vid/avc1/1920x1080/a.mp4"
          }, {
            content_type: "video/mp4",
            bitrate: 2500000,
            url: "https://video.twimg.com/amplify_video/vid/vid/avc1/1280x720/a.mp4"
          }]
        }
      }]
    })
  }));

  const resolved = await harness.context.handleMessage({
    type: "RESOLVE_TWEET",
    input: { id: "777", handle: "public_user" }
  }, {});
  assert.equal(resolved.ok, true);
  assert.equal(resolved.tweet.author.screenName, "public_user");
  assert.equal(resolved.tweet.media.length, 1);

  const result = await harness.context.handleMessage({
    type: "DOWNLOAD_TWEET_MEDIA",
    tweetId: "777",
    tweet: resolved.tweet,
    keys: [resolved.tweet.media[0].key],
    quality: "1080"
  }, {});
  assert.equal(result.ok, true);
  assert.equal(harness.downloads.length, 1);
  assert.match(harness.downloads[0].url, /1920x1080/);
  assert.match(harness.downloads[0].filename, /1080p\.mp4$/);
});

test("message listener returns a response shape", async () => {
  const harness = createBackgroundHarness();
  await harness.context.ready;
  assert.equal(typeof harness.onMessage, "function");
  const response = await new Promise((resolve) => {
    const async = harness.onMessage(
      { type: "GET_TWEET", id: "missing" },
      {},
      resolve
    );
    assert.equal(async, true);
  });
  assert.equal(response.ok, true);
  assert.equal(response.tweet, null);
});
