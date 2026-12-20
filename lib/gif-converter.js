import { GIFEncoder, quantize, applyPalette } from "./gifenc.esm.js";

/**
 * X's "GIF" media is actually an MP4. This module decodes that MP4 in a hidden
 * extension document and re-encodes sampled frames as a real animated GIF.
 */

const DEFAULTS = Object.freeze({
  maxSide: 480,
  fps: 10,
  maxDuration: 30,
  maxFrames: 300,
  maxInputBytes: 120 * 1024 * 1024,
  maxOutputBytes: 60 * 1024 * 1024,
  metadataTimeoutMs: 20000,
  seekTimeoutMs: 8000
});

function gifError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function waitForVideo(video, timeoutMs) {
  return new Promise((resolve, reject) => {
    let timer = 0;

    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("error", onError);
    };
    const onReady = () => {
      if (!video.videoWidth || !video.videoHeight) {
        cleanup();
        reject(gifError("VIDEO_DECODE", "The video has no readable frame size."));
        return;
      }
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(gifError("VIDEO_DECODE", "The browser could not decode this video."));
    };

    video.addEventListener("loadeddata", onReady);
    video.addEventListener("error", onError);
    timer = setTimeout(() => {
      cleanup();
      reject(gifError("VIDEO_TIMEOUT", "Timed out while loading the video."));
    }, timeoutMs);

    if (video.readyState >= 2 && video.videoWidth) {
      onReady();
    }
  });
}

function seekVideo(video, time, timeoutMs) {
  return new Promise((resolve, reject) => {
    if (Math.abs(video.currentTime - time) < 0.002 && video.readyState >= 2) {
      resolve();
      return;
    }

    let timer = 0;
    const cleanup = () => {
      clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(gifError("VIDEO_DECODE", "The browser could not seek this video."));
    };

    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    timer = setTimeout(() => {
      cleanup();
      reject(gifError("VIDEO_TIMEOUT", "Timed out while reading a video frame."));
    }, timeoutMs);

    try {
      video.currentTime = Math.max(0, time);
    } catch (error) {
      cleanup();
      reject(gifError("VIDEO_SEEK", "Could not seek this video."));
    }
  });
}

export async function convertVideoBlobToGif(blob, options = {}) {
  const settings = Object.assign({}, DEFAULTS, options);
  if (!(blob instanceof Blob) || !blob.size) {
    throw gifError("VIDEO_FETCH", "The video file is empty.");
  }
  if (blob.size > settings.maxInputBytes) {
    throw gifError("VIDEO_TOO_LARGE", "The source video is too large to convert.");
  }

  const objectUrl = URL.createObjectURL(blob);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.style.cssText =
    "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none";
  document.body.appendChild(video);

  try {
    video.src = objectUrl;
    await waitForVideo(video, settings.metadataTimeoutMs);
    video.pause();

    const sourceDuration = Number(video.duration);
    if (!Number.isFinite(sourceDuration) || sourceDuration <= 0) {
      throw gifError("VIDEO_DURATION", "The video has no readable duration.");
    }

    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;
    const duration = Math.min(sourceDuration, settings.maxDuration);
    const scale = Math.min(
      1,
      settings.maxSide / sourceWidth,
      settings.maxSide / sourceHeight
    );
    const width = Math.max(2, Math.round(sourceWidth * scale));
    const height = Math.max(2, Math.round(sourceHeight * scale));
    const fps = Math.max(1, Math.min(Number(settings.fps) || DEFAULTS.fps, 30));
    const frameCount = Math.max(
      1,
      Math.min(Math.ceil(duration * fps), settings.maxFrames)
    );

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw gifError("CANVAS", "Could not create an image canvas.");

    const gif = GIFEncoder({ initialCapacity: 1024 * 1024 });
    const delay = Math.max(10, Math.round(1000 / fps));

    for (let index = 0; index < frameCount; index += 1) {
      const time = Math.min(
        index / fps,
        Math.max(0, sourceDuration - 0.001)
      );
      await seekVideo(video, time, settings.seekTimeoutMs);
      context.drawImage(video, 0, 0, width, height);
      const image = context.getImageData(0, 0, width, height);
      const palette = quantize(image.data, 256);
      const indexed = applyPalette(image.data, palette);
      gif.writeFrame(indexed, width, height, {
        palette,
        delay,
        repeat: 0
      });
    }

    gif.finish();
    const bytes = gif.bytes();
    if (bytes.length > settings.maxOutputBytes) {
      throw gifError("GIF_TOO_LARGE", "The generated GIF is too large.");
    }

    return {
      bytes,
      width,
      height,
      frameCount,
      duration,
      sourceDuration,
      truncated: sourceDuration > settings.maxDuration + 0.05
    };
  } finally {
    try {
      video.pause();
      video.removeAttribute("src");
      video.load();
      video.remove();
    } catch (error) {
      /* best effort cleanup */
    }
    URL.revokeObjectURL(objectUrl);
  }
}

export async function convertVideoUrlToGif(url, options = {}) {
  const settings = Object.assign({}, DEFAULTS, options);
  const response = await fetch(url, {
    method: "GET",
    credentials: "omit",
    cache: "force-cache"
  }).catch(() => {
    throw gifError("VIDEO_FETCH", "Could not download the source video.");
  });

  if (!response.ok) {
    throw gifError("VIDEO_FETCH", "X returned HTTP " + response.status + " for the video.");
  }

  const length = Number(response.headers.get("content-length")) || 0;
  if (length > settings.maxInputBytes) {
    throw gifError("VIDEO_TOO_LARGE", "The source video is too large to convert.");
  }

  const blob = await response.blob();
  return convertVideoBlobToGif(blob, settings);
}

export { DEFAULTS as GIF_CONVERSION_DEFAULTS };
