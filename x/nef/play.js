const params = new URLSearchParams(window.location.search);
const requestedData = params.get("data") || params.get("json");
const titleNode = document.getElementById("title");
const errorNode = document.getElementById("error");
const audio = document.getElementById("audio");
const sentencesNode = document.getElementById("sentences");
let sentences = [];
let activeIndex = -1;
let jsonAudioUrl = null;
let screenWakeLock = null;
let activeScrollFrame = 0;
let manualScrollUntil = 0;
let manualResumeTimer = 0;

function suspendAutoScroll() {
  manualScrollUntil = performance.now() + 3000;
  cancelAnimationFrame(activeScrollFrame);
  activeScrollFrame = 0;
  clearTimeout(manualResumeTimer);
  manualResumeTimer = setTimeout(() => {
    if (!audio.paused && activeIndex >= 0) {
      const activeNode = sentencesNode.children[activeIndex];
      if (activeNode) scrollSentenceToCenter(activeNode);
    }
  }, 3000);
}

window.addEventListener("wheel", suspendAutoScroll, { passive: true });
window.addEventListener("touchstart", suspendAutoScroll, { passive: true });
window.addEventListener("touchmove", suspendAutoScroll, { passive: true });
window.addEventListener("keydown", (event) => {
  if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"].includes(event.key)) suspendAutoScroll();
});
window.addEventListener("pointerdown", (event) => {
  if (event.clientX >= window.innerWidth - 18) suspendAutoScroll();
});

function scrollSentenceToCenter(node) {
  if (performance.now() < manualScrollUntil) return;
  cancelAnimationFrame(activeScrollFrame);
  const targetY = window.scrollY + node.getBoundingClientRect().top - (window.innerHeight - node.getBoundingClientRect().height) / 2;
  const startY = window.scrollY;
  const distance = targetY - startY;
  if (distance <= 2) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.scrollTo(0, targetY);
    return;
  }
  const duration = 6000;
  const startedAt = performance.now();
  function step(now) {
    const progress = Math.min((now - startedAt) / duration, 1);
    const eased = progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 3) / 2;
    window.scrollTo(0, startY + distance * eased);
    if (progress < 1) activeScrollFrame = requestAnimationFrame(step);
  }
  activeScrollFrame = requestAnimationFrame(step);
}


async function setScreenAwake(awake) {
  if (!("wakeLock" in navigator)) return;
  try {
    if (awake && document.visibilityState === "visible" && !screenWakeLock) {
      const lock = await navigator.wakeLock.request("screen");
      screenWakeLock = lock;
      lock.addEventListener("release", () => {
        if (screenWakeLock === lock) screenWakeLock = null;
      }, { once: true });
    } else if (!awake && screenWakeLock) {
      const lock = screenWakeLock;
      screenWakeLock = null;
      await lock.release();
    }
  } catch (error) {
    console.warn("Screen wake lock could not be changed:", error);
  }
}

function timestampToSeconds(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const match = value.match(/^(?:(\d+):)?([0-5]?\d):([0-5]\d)(?:\.(\d{1,3}))?$/);
  if (!match) return null;
  return Number(match[1] || 0) * 3600 + Number(match[2]) * 60 + Number(match[3]) + Number((match[4] || "").padEnd(3, "0")) / 1000;
}

function showError(message) {
  errorNode.textContent = message;
  errorNode.hidden = false;
}

function setActive(index) {
  if (index === activeIndex) return;
  activeIndex = index;
  for (const [i, node] of [...sentencesNode.children].entries()) {
    const isActive = i === index;
    node.classList.toggle("active", isActive);
    node.setAttribute("aria-current", isActive ? "true" : "false");
    if (isActive) scrollSentenceToCenter(node);
  }
}

function syncHighlight() {
  const time = audio.currentTime;
  let index = sentences.findIndex((sentence) => time >= sentence.start && time < sentence.end);
  if (index < 0) {
    for (let i = sentences.length - 1; i >= 0; i--) {
      if (time >= sentences[i].start) {
        index = i;
        break;
      }
    }
  }
  setActive(index);
}

function render(data, baseUrl) {
  if (!data || !Array.isArray(data.articleSentences) || !data.articleSentences.length) {
    throw new Error("This JSON needs a non-empty articleSentences list.");
  }
  const parsed = data.articleSentences.map((item) => {
    const start = timestampToSeconds(item?.start);
    const end = timestampToSeconds(item?.end);
    if (typeof item?.de !== "string" || start === null || end === null || end <= start) {
      throw new Error("Each sentence needs German text and valid start/end timestamps.");
    }
    return { de: item.de, start, end };
  }).sort((a, b) => a.start - b.start);

  sentences = parsed;
  activeIndex = -1;
  sentencesNode.replaceChildren();
  for (const sentence of sentences) {
    const line = document.createElement("p");
    line.className = "sentence";
    line.textContent = sentence.de;
    sentencesNode.append(line);
  }
  titleNode.textContent = typeof data.title === "string" ? data.title : "Segment loaded";
  errorNode.hidden = true;

  if (typeof data.audio === "string" && data.audio.trim() && baseUrl) {
    const target = new URL(data.audio, baseUrl);
    if (target.origin !== window.location.origin) throw new Error("The audio file must be on this site.");
    jsonAudioUrl = target.href;
    audio.src = jsonAudioUrl;
  } else {
    jsonAudioUrl = null;
    audio.removeAttribute("src");
  }
  syncHighlight();
}

async function loadUrl(url) {
  const target = new URL(url, window.location.href);
  if (target.origin !== window.location.origin || !target.pathname.toLowerCase().endsWith(".json")) {
    throw new Error("The segment JSON must be hosted on this site.");
  }
  const response = await fetch(target, { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not load segment JSON (HTTP ${response.status}).`);
  render(await response.json(), target.href);
}

audio.addEventListener("timeupdate", () => syncHighlight());
audio.addEventListener("seeked", () => syncHighlight());
audio.addEventListener("play", () => { void setScreenAwake(true); });
audio.addEventListener("pause", () => { void setScreenAwake(false); });
audio.addEventListener("ended", () => { void setScreenAwake(false); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !audio.paused) void setScreenAwake(true);
  else if (document.visibilityState !== "visible") void setScreenAwake(false);
});
window.addEventListener("pagehide", () => { void setScreenAwake(false); });

if (requestedData) {
  loadUrl(requestedData).catch((error) => showError(error.message || "Could not load the segment JSON."));
}
