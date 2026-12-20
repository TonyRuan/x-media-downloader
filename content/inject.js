/**
 * Page-world bridge: observes X's GraphQL traffic and posts compact tweet media
 * records to the isolated content script. It never downloads anything itself.
 */
(function () {
  "use strict";

  if (window.__xmdInjectedV1) return;
  window.__xmdInjectedV1 = true;
  var Parser = window.XMDParser;
  if (!Parser || typeof Parser.harvest !== "function") return;

  var queue = [];
  var parseScheduled = false;
  var MAX_QUEUE = 8;
  var MAX_RESPONSE_CHARS = 18 * 1024 * 1024;

  function toUrl(value) {
    try {
      if (!value) return null;
      var raw = typeof value === "string" || value instanceof URL
        ? String(value)
        : value.url;
      return new URL(raw, window.location.href);
    } catch (error) {
      return null;
    }
  }

  function isTweetGraphQL(url) {
    if (!url) return false;
    return /\/graphql\/[^/]+\//.test(url.pathname) ||
      /\/i\/api\/graphql\//.test(url.pathname);
  }

  function looksLikeMediaJson(text) {
    if (!text || text.length > MAX_RESPONSE_CHARS) return false;
    return text.indexOf('"media_url_https"') !== -1 ||
      text.indexOf('"media_entities2"') !== -1 ||
      text.indexOf('"video_info"') !== -1 ||
      text.indexOf('"extended_entities"') !== -1;
  }

  function enqueue(entry) {
    if (!entry) return;
    queue.push(entry);
    if (queue.length > MAX_QUEUE) queue.shift();
    scheduleParse();
  }

  function inspectText(text) {
    if (!looksLikeMediaJson(text)) return;
    enqueue({ text: text });
  }

  function scheduleParse() {
    if (parseScheduled) return;
    parseScheduled = true;
    var run = function () {
      parseScheduled = false;
      try {
        parseNext();
      } catch (error) {
        /* keep the page alive even if a response is malformed */
      }
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(run, { timeout: 800 });
    } else {
      window.setTimeout(run, 0);
    }
  }

  function parseNext() {
    if (parseScheduled) return;
    var entry = queue.shift();
    if (!entry) return;
    var payload = null;
    try {
      payload = entry.text ? JSON.parse(entry.text) : entry.json;
    } catch (error) {
      payload = null;
    }
    if (payload) {
      try {
        var tweets = Parser.harvest(payload);
        if (tweets && tweets.length) {
          window.postMessage({
            source: "xmd-media-bridge",
            version: 1,
            tweets: tweets
          }, window.location.origin);
        }
      } catch (error) {
        /* Ignore parser failures and continue with the next response. */
      }
    }
    if (queue.length) scheduleParse();
  }

  var nativeFetch = window.fetch;
  if (typeof nativeFetch === "function") {
    window.fetch = function () {
      var args = arguments;
      var promise = nativeFetch.apply(this, args);
      try {
        var url = toUrl(args[0]);
        if (isTweetGraphQL(url)) {
          promise.then(function (response) {
            if (!response || !response.ok || !response.clone) return;
            var contentType = "";
            try {
              contentType = String(response.headers.get("content-type") || "").toLowerCase();
            } catch (error) {
              contentType = "";
            }
            if (contentType && contentType.indexOf("json") === -1 &&
              contentType.indexOf("text") === -1) return;
            response.clone().text().then(inspectText).catch(function () {});
          }).catch(function () {});
        }
      } catch (error) {
        /* Keep the original request behavior intact. */
      }
      return promise;
    };
  }

  var xhrOpen = XMLHttpRequest.prototype.open;
  var xhrSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url) {
    try {
      var parsed = toUrl(url);
      this.__xmdWatched = isTweetGraphQL(parsed);
    } catch (error) {
      this.__xmdWatched = false;
    }
    return xhrOpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function () {
    if (this.__xmdWatched && !this.__xmdListenerAttached) {
      this.__xmdListenerAttached = true;
      this.addEventListener("load", function () {
        if (this.status !== 200) return;
        var responseType = String(this.responseType || "").toLowerCase();
        try {
          if (responseType === "" || responseType === "text") {
            inspectText(this.responseText);
          } else if (responseType === "json") {
            var json = this.response;
            if (json && typeof json === "object") {
              var text = JSON.stringify(json);
              if (looksLikeMediaJson(text)) enqueue({ json: json });
            }
          }
        } catch (error) {
          /* Ignore unreadable response bodies. */
        }
      });
    }
    return xhrSend.apply(this, arguments);
  };
})();
