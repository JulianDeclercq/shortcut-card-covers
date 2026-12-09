// ==UserScript==
// @name         Shortcut card covers
// @namespace    shortcut-card-covers
// @version      0.1.0
// @description  Shows the first image of a story's description on its board card, right under the title.
// @author       Julian Declercq
// @license      MIT
// @homepageURL  https://github.com/JulianDeclercq/shortcut-card-covers
// @supportURL   https://github.com/JulianDeclercq/shortcut-card-covers/issues
// @downloadURL  https://raw.githubusercontent.com/JulianDeclercq/shortcut-card-covers/main/shortcut-card-covers.user.js
// @updateURL    https://raw.githubusercontent.com/JulianDeclercq/shortcut-card-covers/main/shortcut-card-covers.user.js
// @match        https://app.shortcut.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.__scCardCovers) { return; }
  window.__scCardCovers = true;

  /* Settings */
  const TTL_MS = 2 * 60 * 1000; /* how long a story's cover is trusted before it is looked up again */
  const MAX_HEIGHT = 160;       /* tallest a cover may get on a card, in px */
  const PARALLEL = 4;           /* story lookups running at the same time */
  const STYLE_ID = 'sc-card-covers';

  /* id -> { at, state: 'loading' | 'done', cover: { url, w, h } | null } */
  const stories = new Map();
  const queue = [];
  let active = 0;
  let tenantSlug = null;
  let tenantPromise = null;
  let scanTimer = null;
  let openStoryId = null;

  /* Shortcut's own API wants the workspace and organization ids as headers. */
  function getTenant() {
    const slug = location.pathname.split('/')[1];
    if (tenantPromise && tenantSlug === slug) { return tenantPromise; }
    tenantSlug = slug;
    tenantPromise = fetch('/backend/api/private/user/slug-info/' + encodeURIComponent(slug))
      .then(function (res) {
        if (!res.ok) { throw new Error('slug-info HTTP ' + res.status); }
        return res.json();
      })
      .then(function (info) {
        return { 'tenant-workspace2': info.id, 'tenant-organization2': info.organization2.id };
      })
      .catch(function (err) {
        tenantPromise = null;
        throw err;
      });
    return tenantPromise;
  }

  /* First image in the description (Markdown or HTML), else the first attached image file. */
  function firstImageUrl(story) {
    const text = story.description || '';
    const md = text.match(/!\[[^\]]*\]\(\s*<?([^)\s>]+)/);
    const html = text.match(/<img[^>]+src=['\x22]([^'\x22]+)/i);
    let url = null;
    if (md && html) { url = md.index < html.index ? md[1] : html[1]; }
    else if (md) { url = md[1]; }
    else if (html) { url = html[1]; }
    if (!url) {
      const file = (story.files || []).find(function (f) {
        return /^image\//.test(f.content_type || '') && f.url;
      });
      url = file ? file.url : null;
    }
    return url && /^https?:\/\//i.test(url) ? url : null;
  }

  /* Loads the image once to learn its size; resolves null if it is not a usable image. */
  function probe(url) {
    return new Promise(function (resolve) {
      const img = new Image();
      img.onload = function () {
        resolve(img.naturalWidth && img.naturalHeight ? { w: img.naturalWidth, h: img.naturalHeight } : null);
      };
      img.onerror = function () { resolve(null); };
      img.src = url;
    });
  }

  async function load(id) {
    const entry = stories.get(id);
    try {
      const headers = await getTenant();
      const res = await fetch('/backend/api/private/stories/' + id, { headers: headers });
      if (!res.ok) { throw new Error('story ' + id + ' HTTP ' + res.status); }
      const url = firstImageUrl(await res.json());
      const size = url ? await probe(url) : null;
      entry.cover = size ? { url: url, w: size.w, h: size.h } : null;
    } catch (err) {
      /* keep whatever cover was there before */
      console.warn('[card covers]', err);
    }
    entry.at = Date.now();
    entry.state = 'done';
    render();
  }

  function pump() {
    while (active < PARALLEL && queue.length) {
      const id = queue.shift();
      active += 1;
      load(id).finally(function () { active -= 1; pump(); });
    }
  }

  function cssUrl(url) {
    return url.replace(/[\\'\n\r]/g, function (c) { return '\\' + c.charCodeAt(0).toString(16) + ' '; });
  }

  /* Covers are drawn with CSS only, so Shortcut's own card markup is never touched. */
  function render() {
    let css = '';
    stories.forEach(function (entry, id) {
      if (!entry.cover) { return; }
      const box = `a[data-public-id='${id}'] .title-and-icon-container`;
      const maxH = Math.min(MAX_HEIGHT, entry.cover.h);
      css += `${box}{flex-wrap:wrap}`;
      css += `${box}::after{content:'';flex:0 0 100%;aspect-ratio:${entry.cover.w}/${entry.cover.h};`;
      css += `max-height:${maxH}px;margin-top:8px;border-radius:6px;`;
      css += `background:rgba(127,127,127,.12) url('${cssUrl(entry.cover.url)}') center/contain no-repeat}\n`;
    });
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      document.head.appendChild(style);
    }
    if (style.textContent !== css) { style.textContent = css; }
  }

  function scan() {
    /* A story that was just open may have been edited: look it up again. */
    const open = location.pathname.match(/\/story\/(\d+)/);
    const nowOpen = open ? open[1] : null;
    if (openStoryId && openStoryId !== nowOpen && stories.has(openStoryId)) {
      stories.get(openStoryId).at = 0;
    }
    openStoryId = nowOpen;

    const ids = new Set();
    document.querySelectorAll('a[data-story-card][data-public-id]').forEach(function (card) {
      ids.add(card.dataset.publicId);
    });
    ids.forEach(function (id) {
      if (!/^\d+$/.test(id)) { return; }
      const entry = stories.get(id);
      if (entry && (entry.state === 'loading' || Date.now() - entry.at < TTL_MS)) { return; }
      stories.set(id, { at: 0, state: 'loading', cover: entry ? entry.cover : null });
      queue.push(id);
    });
    pump();
  }

  function scheduleScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 400);
  }

  new MutationObserver(scheduleScan).observe(document.body, { childList: true, subtree: true });
  setInterval(scan, 30 * 1000);
  scan();
})();
