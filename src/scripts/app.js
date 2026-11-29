(function () {
  "use strict";

  // ---- Configuration -------------------------------------------------------
  // Point apiEndpoint at your backend. It receives POST { url, type } and should
  // answer with JSON: { title, thumbnail, items: [{ label, url, filename }] }
  // or, on failure, { error, message } (message is shown to the visitor).
  // The client only checks the link shape; /p/ links can be photo or video, so the
  // backend must verify the post has the requested media type.
  // While apiEndpoint is empty the page runs in demo mode (no real download).
  // Each item may set play:true. A play item opens in the same tab (watch it in the browser,
  // like "Server 2"); every other item downloads. Suggested response:
  //   items: [ { label: "Download (Server 1)", url: "...", filename: "reel.mp4" },
  //            { label: "Download (Server 2)", url: "...", play: true } ]
  // Item urls must point at an endpoint that answers with Content-Disposition: attachment
  // (see backend/main.py /api/dl) - that header is what makes the browser download the file
  // natively instead of opening it. The "download" attribute alone is ignored cross-origin.
  // Same-origin setup: "/api/resolve". Separate API host: "https://api.yoursite.com/api/resolve".
  var CONFIG = {
    apiEndpoint: "/api/resolve",
    autoSubmitDefault: true
  };

  // Each pattern is anchored (the link must start the text or follow a space/punctuation)
  // and captures the link in group 1.
  var IG = "(?:^|[^\\w.@-])((?:https?:\\/\\/)?(?:www\\.|m\\.)?(?:instagram\\.com|instagr\\.am)\\/";
  var PATTERNS = {
    reel:    new RegExp(IG + "(?:(?:[\\w.]+\\/)?reels?\\/[\\w-]+|share\\/(?:(?:reel|r|p|v)\\/)?[\\w-]+)[^\\s]*)", "i"),
    video:   new RegExp(IG + "(?:(?:[\\w.]+\\/)?(?:reels?|tv|p)\\/[\\w-]+|share\\/(?:(?:reel|r|p|v)\\/)?[\\w-]+)[^\\s]*)", "i"),
    audio:   new RegExp(IG + "(?:(?:[\\w.]+\\/)?(?:reels?|tv|p)\\/[\\w-]+|share\\/(?:(?:reel|r|p|v)\\/)?[\\w-]+)[^\\s]*)", "i"),
    photo:   new RegExp(IG + "(?:(?:[\\w.]+\\/)?p\\/[\\w-]+|share\\/(?:(?:reel|r|p|v)\\/)?[\\w-]+)[^\\s]*)", "i"),
    story:   new RegExp(IG + "stories\\/[\\w.]+\\/\\d+[^\\s]*)", "i"),
    facebook: /(?:^|[^\w.@-])((?:https?:\/\/)?(?:(?:www\.|m\.|web\.)?facebook\.com\/(?:[^\s]*\/videos\/|watch\/?\?|reel\/|share\/[vr]\/)|fb\.watch\/)[^\s]*)/i
  };

  // Where to send people who paste a link that belongs on another tool page.
  var PAGES = {
    reel: ["Reels Downloader", "index.html"],
    story: ["Story Downloader", "stories.html"],
    facebook: ["Facebook Downloader", "facebook.html"],
    photo: ["Photo Downloader", "photo.html"],
    video: ["Video Downloader", "video.html"]
  };
  var HINT_ORDER = ["story", "reel", "facebook", "photo", "video"];

  var form = document.getElementById("dl-form");
  if (!form) return;

  var input = document.getElementById("link-input");
  var submitBtn = document.getElementById("submit-btn");
  var pasteBtn = document.getElementById("paste-btn");
  var auto = document.getElementById("auto-submit");
  var stateBox = document.getElementById("state");
  var kind = form.getAttribute("data-kind") || "video";
  var type = form.getAttribute("data-type") || "video";
  var pattern = PATTERNS[kind] || PATTERNS.video;

  // ---- Auto-submit preference ---------------------------------------------
  var stored = null;
  try { stored = window.localStorage.getItem("rs-auto"); } catch (e) { /* storage unavailable */ }
  auto.checked = stored === null ? CONFIG.autoSubmitDefault : stored === "1";
  auto.addEventListener("change", function () {
    try { window.localStorage.setItem("rs-auto", auto.checked ? "1" : "0"); } catch (e) { /* ignore */ }
  });

  // ---- Helpers --------------------------------------------------------------
  function extractLink(text) {
    var m = (text || "").match(pattern);
    if (!m) return null;
    var link = m[1].replace(/[),.;]+$/, "");
    return /^https?:\/\//i.test(link) ? link : "https://" + link;
  }

  function clearState() { stateBox.innerHTML = ""; }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  // ---- Top progress bar + button loading state ------------------------------
  // Styles are injected from here so every page gets them without editing the HTML.
  var css = document.createElement("style");
  css.textContent =
    "#top-progress{position:fixed;top:0;left:0;height:3px;width:0;opacity:0;z-index:9999;pointer-events:none;" +
    "background:linear-gradient(90deg,#0f766e,#14b8a6,#f59e0b,#e11d48,#7c3aed);transition:width .25s ease,opacity .3s ease}" +
    ".btn .spinner{display:inline-block;width:14px;height:14px;border-width:2px;margin-right:.5rem;vertical-align:-2px;" +
    "border-color:rgba(255,255,255,.35);border-top-color:#fff}" +
    "@media (prefers-reduced-motion:reduce){#top-progress{transition:none}}";
  document.head.appendChild(css);

  var bar = el("div");
  bar.id = "top-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);

  var barTimer = null, barPct = 0, hideTimer = null;
  function setBar(p) { bar.style.width = p + "%"; }
  // The bar is a "request in progress" indicator: it eases toward 90% and jumps to 100% when done.
  function progressStart() {
    clearInterval(barTimer); clearTimeout(hideTimer);
    barPct = 8;
    bar.style.opacity = "1";
    setBar(barPct);
    barTimer = setInterval(function () { barPct += (90 - barPct) * 0.08; setBar(barPct); }, 200);
  }
  function progressDone() {
    clearInterval(barTimer);
    setBar(100);
    hideTimer = setTimeout(function () { bar.style.opacity = "0"; hideTimer = setTimeout(function () { setBar(0); }, 300); }, 250);
  }

  var submitLabel = submitBtn.textContent;
  function buttonLoading(on) {
    submitBtn.disabled = on;
    submitBtn.textContent = "";
    if (on) {
      submitBtn.appendChild(el("span", "spinner"));
      submitBtn.appendChild(document.createTextNode("Loading..."));
    } else {
      submitBtn.textContent = submitLabel;
    }
  }

  function showLoading() {
    clearState();
    var box = el("div", "card state-loading");
    box.appendChild(el("span", "spinner"));
    box.appendChild(el("span", "", "Fetching your file…"));
    stateBox.appendChild(box);
  }

  function showError(title, message, hint) {
    clearState();
    var box = el("div", "card state-error");
    box.appendChild(el("h3", "", title));
    box.appendChild(el("p", "", message));
    if (hint) {
      var p2 = el("p", "");
      p2.appendChild(document.createTextNode("Try the "));
      var a = el("a", "", hint[0]);
      a.href = hint[1];
      p2.appendChild(a);
      p2.appendChild(document.createTextNode(" instead."));
      box.appendChild(p2);
    }
    var retry = el("button", "btn ghost", "Try again");
    retry.type = "button";
    retry.addEventListener("click", function () {
      clearState();
      input.value = "";
      input.classList.remove("invalid");
      input.focus();
    });
    box.appendChild(retry);
    stateBox.appendChild(box);
  }

  function showInfo(message) {
    clearState();
    var box = el("div", "card state-info");
    box.appendChild(el("p", "", message));
    stateBox.appendChild(box);
  }

  function showResult(data, sourceLink) {
    clearState();
    var box = el("div", "card result");
    if (data.thumbnail) {
      var thumb = el("div", "thumb");
      var img = el("img");
      img.src = data.thumbnail;
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      img.addEventListener("error", function () { thumb.style.display = "none"; });
      thumb.appendChild(img);
      if (type !== "photo") thumb.appendChild(el("span", "play"));
      box.appendChild(thumb);
    }
    var info = el("div", "info");
    info.appendChild(el("strong", "", data.title || "Your file is ready"));
    var links = el("div", "links");
    (data.items || []).forEach(function (item, i) {
      var play = item.play === true;
      var label = item.label || (play ? "Download (Server 2)" : (i === 0 ? "Download (Server 1)" : "Download"));
      var a = el("a", "btn", label);
      a.href = item.url;
      if (play) {
        // Opens and plays in this same tab. No download attribute, no new tab.
        a.target = "_self";
      } else {
        // Server answers with Content-Disposition: attachment, so the browser saves the file.
        a.rel = "noopener";
        a.setAttribute("download", item.filename || "");
        a.addEventListener("click", function () {
          // The browser handles the download itself; just give visible feedback.
          a.classList.add("busy");
          a.textContent = "Downloading…";
          setTimeout(function () { a.classList.remove("busy"); a.textContent = label; }, 4000);
        });
      }
      links.appendChild(a);
    });
    info.appendChild(links);

    var again = el("button", "again", "Download again");
    again.type = "button";
    again.addEventListener("click", function () {
      // Re-resolve: the signed links expire after a few minutes.
      if (sourceLink) { input.value = sourceLink; run(sourceLink); }
    });
    info.appendChild(again);

    box.appendChild(info);
    stateBox.appendChild(box);
  }

  // ---- Request (real API, or a fake one for previewing the UI locally) -------
  // Preview without a backend, on localhost or a file:// page only:
  //   ?demo=1      pretend success after ~1.5 s
  //   ?demo=error  pretend failure after ~6.5 s
  var demo = null;
  if (/^(localhost|127\.0\.0\.1|)$/.test(location.hostname)) {
    var m = location.search.match(/[?&]demo=(\w+)/);
    demo = m ? m[1] : null;
  }

  function request(link) {
    if (demo) {
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          if (demo === "error") { reject(new Error("Demo error")); return; }
          resolve({
            title: "Demo reel",
            items: [
              { label: "Download (Server 1)", url: "#", filename: "reel.mp4" },
              { label: "Download (Server 2)", url: "#", play: true }
            ]
          });
        }, demo === "error" ? 6500 : 1500);
      });
    }
    return fetch(CONFIG.apiEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: link, type: type })
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok || !data || data.error || !data.items || !data.items.length) {
          // The backend should confirm the post really contains the requested media
          // (video / photo / audio) and may answer { error, message }.
          var err = new Error("Request failed");
          err.userMessage = data && data.message;
          throw err;
        }
        return data;
      });
    });
  }

  // ---- Main flow -------------------------------------------------------------
  function run(rawText) {
    var link = extractLink(rawText);
    if (!link) {
      input.classList.add("invalid");
      var other = null;
      for (var i = 0; i < HINT_ORDER.length; i++) {
        var k = HINT_ORDER[i];
        if (k !== kind && PATTERNS[k].test(rawText || "")) { other = PAGES[k]; break; }
      }
      if (other) {
        showError("Wrong type of link", "This link can't be used with this tool.", other);
      } else {
        showError("Couldn't download this link", "That doesn't look like a valid link for this tool. Check it and try again.");
      }
      return;
    }
    input.classList.remove("invalid");
    input.value = link;

    if (!CONFIG.apiEndpoint) {
      showInfo("Demo mode: the link looks valid. Set CONFIG.apiEndpoint in assets/app.js to connect your backend and enable real downloads.");
      return;
    }

    showLoading();
    buttonLoading(true);
    progressStart();

    request(link)
      .then(function (data) {
        showResult(data, link);
        input.value = ""; // ready for the next link
      })
      .catch(function (err) {
        showError("Couldn't download this link", (err && err.userMessage) || "The post may be private, removed, or temporarily unavailable.");
      })
      .then(function () { buttonLoading(false); progressDone(); });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!input.value.trim()) {
      input.classList.add("invalid");
      showError("Nothing to download yet", "Paste a link into the box first.");
      return;
    }
    run(input.value);
  });

  input.addEventListener("input", function () {
    input.classList.remove("invalid");
  });

  input.addEventListener("paste", function () {
    if (!auto.checked) return;
    setTimeout(function () { run(input.value); }, 0);
  });

  pasteBtn.addEventListener("click", function () {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      showError("Paste not available", "Your browser blocked clipboard access. Paste the link into the box manually.");
      return;
    }
    navigator.clipboard.readText().then(function (text) {
      input.value = text;
      run(text);
    }).catch(function () {
      showError("Paste not available", "Clipboard access was denied. Paste the link into the box manually.");
    });
  });
})();
