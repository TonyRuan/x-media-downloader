/* global chrome */
import { convertVideoUrlToGif } from "./lib/gif-converter.js";

const BLOB_URL_TTL = 5 * 60 * 1000;

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || message.target !== "xmd-offscreen" || message.type !== "CONVERT_GIF") {
    return false;
  }

  convert(message).then(function (result) {
    sendResponse(result);
  }).catch(function (error) {
    sendResponse({
      ok: false,
      code: error && error.code ? error.code : "GIF_CONVERT_FAILED",
      error: error && error.message ? error.message : "GIF conversion failed."
    });
  });
  return true;
});

async function convert(message) {
  const result = await convertVideoUrlToGif(message.url, {
    maxSide: Number(message.maxSide) || 480,
    fps: Number(message.fps) || 10,
    maxDuration: Number(message.maxDuration) || 30,
    maxFrames: Number(message.maxFrames) || 300
  });

  const blob = new Blob([result.bytes], { type: "image/gif" });
  const objectUrl = URL.createObjectURL(blob);

  // Keep the URL alive while Chrome starts reading the download. The offscreen
  // document stays open, so the background worker can use this blob URL.
  setTimeout(function () {
    URL.revokeObjectURL(objectUrl);
  }, BLOB_URL_TTL);

  return {
    ok: true,
    url: objectUrl,
    size: blob.size,
    width: result.width,
    height: result.height,
    frames: result.frameCount,
    duration: result.duration,
    truncated: result.truncated
  };
}
