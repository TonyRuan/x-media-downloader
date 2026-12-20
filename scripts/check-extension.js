"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const manifestPath = path.join(ROOT, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const errors = [];

function requirePath(relativePath, label) {
  const file = path.join(ROOT, relativePath);
  if (!fs.existsSync(file)) errors.push(`${label} is missing: ${relativePath}`);
  return file;
}

if (manifest.manifest_version !== 3) errors.push("manifest_version must be 3");
if (!manifest.name || !manifest.version) errors.push("name/version are required");
if (!manifest.background || !manifest.background.service_worker) {
  errors.push("background.service_worker is required");
} else {
  requirePath(manifest.background.service_worker, "Service worker");
}
if (!manifest.action || !manifest.action.default_popup) {
  errors.push("action.default_popup is required");
} else {
  requirePath(manifest.action.default_popup, "Popup");
}

for (const size of ["16", "32", "48", "128"]) {
  const icon = manifest.icons && manifest.icons[size];
  if (!icon) {
    errors.push(`icons.${size} is missing`);
    continue;
  }
  const file = requirePath(icon, `Icon ${size}`);
  if (fs.existsSync(file)) {
    const header = fs.readFileSync(file).subarray(0, 24);
    const signature = header.subarray(0, 8).toString("hex");
    if (signature !== "89504e470d0a1a0a") errors.push(`${icon} is not a PNG`);
    if (header.readUInt32BE(16) !== Number(size)) {
      errors.push(`${icon} has the wrong width`);
    }
    if (header.readUInt32BE(20) !== Number(size)) {
      errors.push(`${icon} has the wrong height`);
    }
  }
}

const scripts = manifest.content_scripts || [];
if (scripts.length !== 2) errors.push("Expected a MAIN-world script and an isolated content script");
for (const entry of scripts) {
  for (const js of entry.js || []) requirePath(js, "Content script");
  for (const css of entry.css || []) requirePath(css, "Content style");
}
if (!scripts.some((entry) => entry.world === "MAIN")) {
  errors.push("The GraphQL interceptor must run in the MAIN world");
}

const requiredPermissions = ["downloads", "offscreen", "storage"];
for (const permission of requiredPermissions) {
  if (!(manifest.permissions || []).includes(permission)) {
    errors.push(`Missing permission: ${permission}`);
  }
}

requirePath("offscreen.html", "Offscreen document");
requirePath("lib/gif-converter.js", "GIF converter");
requirePath("lib/gifenc.esm.js", "GIF encoder");
requirePath("lib/gifenc-LICENSE.md", "GIF encoder license");

const scriptFiles = [
  "background.js",
  "content/inject.js",
  "content/content.js",
  "lib/model.js",
  "lib/x-parser.js",
  "lib/syndication.js",
  "popup/popup.js"
];
for (const scriptFile of scriptFiles) {
  requirePath(scriptFile, "Script");
  try {
    new vm.Script(fs.readFileSync(path.join(ROOT, scriptFile), "utf8"), {
      filename: scriptFile
    });
  } catch (error) {
    errors.push(`${scriptFile} has a syntax error: ${error.message}`);
  }
}

const esmScriptFiles = [
  "offscreen.js",
  "lib/gif-converter.js",
  "lib/gifenc.esm.js"
];
esmScriptFiles.forEach(function (scriptFile, index) {
  const file = requirePath(scriptFile, "ES module");
  if (!fs.existsSync(file)) return;
  const temporary = path.join(
    os.tmpdir(),
    `xmd-esm-check-${process.pid}-${index}.mjs`
  );
  fs.writeFileSync(temporary, fs.readFileSync(file));
  try {
    execFileSync(process.execPath, ["--check", temporary], { stdio: "pipe" });
  } catch (error) {
    const detail = error.stderr ? error.stderr.toString() : error.message;
    errors.push(`${scriptFile} has a syntax error: ${detail.trim()}`);
  } finally {
    try { fs.unlinkSync(temporary); } catch (error) { /* ignore */ }
  }
});

if (errors.length) {
  console.error("Extension check failed:\n- " + errors.join("\n- "));
  process.exit(1);
}

console.log("Extension check passed.");
console.log(`Name: ${manifest.name}`);
console.log(`Version: ${manifest.version}`);
console.log(`Content scripts: ${scripts.length}`);
console.log(`Icons: ${Object.keys(manifest.icons).join(", ")}`);
