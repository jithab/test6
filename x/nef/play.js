const params = new URLSearchParams(window.location.search);
const requestedData = params.get("data") || params.get("json");
const titleNode = document.getElementById("title");
const errorNode = document.getElementById("error");
const audio = document.getElementById("audio");
const wakeLockNote = document.getElementById("wakeLockNote");
const sentencesNode = document.getElementById("sentences");
let sentences = [];
let activeIndex = -1;
let jsonAudioUrl = null;
let screenWakeLock = null;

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

async function keepScreenAwake() {
  if (!("wakeLock" in navigator) || !window.isSecureContext) {
    wakeLockNote.textContent = "This connection cannot keep the screen awake. Open the page over HTTPS to enable it.";
    wakeLockNote.hidden = false;
    return;
  }
  if (document.visibilityState !== "visible") return;
  try {
    screenWakeLock = await navigator.wakeLock.request("screen");
    wakeLockNote.hidden = true;
    screenWakeLock.addEventListener("release", () => { screenWakeLock = null; }, { once: true });
  } catch (error) {
    wakeLockNote.textContent = "Could not keep the screen awake. Keep this page open and check your browser's power settings.";
    wakeLockNote.hidden = false;
    console.warn("Could not keep the screen awake:", error);
  }
}

async function allowScreenToSleep() {
  if (!screenWakeLock) return;
  const lock = screenWakeLock;
  screenWakeLock = null;
  try { await lock.release(); } catch (error) { /* The browser may have released it already. */ }
}

function setActive(index) {
  if (index === activeIndex) return;
  activeIndex = index;
  for (const [i, node] of [...sentencesNode.children].entries()) {
    const isActive = i === index;
    node.classList.toggle("active", isActive);
    node.setAttribute("aria-current", isActive ? "true" : "false");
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
audio.addEventListener("play", () => { syncHighlight(); void keepScreenAwake(); });
audio.addEventListener("pause", () => { void allowScreenToSleep(); });
audio.addEventListener("ended", () => { syncHighlight(); void allowScreenToSleep(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !audio.paused && !audio.ended) void keepScreenAwake();
});

if (requestedData) {
  loadUrl(requestedData).catch((error) => showError(error.message || "Could not load the segment JSON."));
}
