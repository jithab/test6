const queryParams = new URLSearchParams(window.location.search);
const requestedDataPath = queryParams.get("data") || queryParams.get("json") || "json/vocab-quiz-data.json";
const quizDataUrl = new URL(requestedDataPath, document.currentScript.src);
if (quizDataUrl.origin !== window.location.origin || !quizDataUrl.pathname.toLowerCase().endsWith(".json")) {
  throw new Error("The data parameter must point to a same-origin JSON file");
}
quizDataUrl.searchParams.set("v", "20261210-2");
const articleTitleNode = document.getElementById("articleTitle");
const articleInfoNode = document.getElementById("articleInfo");
const positionNode = document.getElementById("position");
const sentenceNode = document.getElementById("sentence");
const sentenceVocabularyBox = document.getElementById("sentenceVocabularyBox");
const sentenceVocabularyNode = document.getElementById("sentenceVocabulary");
const englishSentenceNode = document.getElementById("englishSentence");
const translationRevealArea = document.getElementById("translationRevealArea");
const errorNode = document.getElementById("error");
const previousButton = document.getElementById("previousButton");
const nextButton = document.getElementById("nextButton");
const chooseDataFileButton = document.getElementById("chooseDataFile");
const dataFileInput = document.getElementById("dataFile");
const playSentenceAudioButton = document.getElementById("playSentenceAudio");
const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
const sentenceAudioContext = AudioContextConstructor ? new AudioContextConstructor() : null;
let sentences = [];
let sentenceIndex = 0;
let positionStorageKey = null;
let sentenceAudioUrl = null;
let sentenceAudioBuffer = null;
let currentSentenceSource = null;
let audioLoadRequest = 0;

function timestampToSeconds(timestamp) {
  if (typeof timestamp === "number" && Number.isFinite(timestamp)) return timestamp;
  if (typeof timestamp !== "string") return null;
  const match = timestamp.match(/^(?:(\d+):)?([0-5]?\d):([0-5]\d)(?:\.(\d{1,3}))?$/);
  if (!match) return null;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const milliseconds = Number((match[4] || "").padEnd(3, "0"));
  return hours * 3600 + minutes * 60 + seconds + milliseconds / 1000;
}

function stopSentenceAudio() {
  if (currentSentenceSource) {
    const source = currentSentenceSource;
    currentSentenceSource = null;
    source.onended = null;
    try {
      source.stop();
    } catch (error) {
      // The source may have ended before the stop request.
    }
  }
  playSentenceAudioButton.textContent = "▶ Play sentence";
}

function updateSentenceAudio(sentence) {
  stopSentenceAudio();
  const hasAudio = Boolean(sentenceAudioUrl);
  const start = timestampToSeconds(sentence.start);
  const end = timestampToSeconds(sentence.end);
  const hasSegment = start !== null && end !== null && end > start;
  playSentenceAudioButton.hidden = !hasAudio || !hasSegment;
  const startsWithinAudio = !sentenceAudioBuffer || start < sentenceAudioBuffer.duration;
  playSentenceAudioButton.disabled = !hasAudio || !hasSegment || !startsWithinAudio || !sentenceAudioBuffer || !sentenceAudioContext;
  playSentenceAudioButton.title = sentenceAudioContext ? "Play this sentence from its timestamp in the audio" : "Audio playback is not supported in this browser";
}

async function loadSentenceAudio(url) {
  const requestId = ++audioLoadRequest;
  sentenceAudioUrl = url;
  sentenceAudioBuffer = null;
  if (sentences.length) updateSentenceAudio(sentences[sentenceIndex]);
  if (!sentenceAudioContext) return;
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = await sentenceAudioContext.decodeAudioData(await response.arrayBuffer());
    if (requestId !== audioLoadRequest) return;
    sentenceAudioBuffer = buffer;
    if (sentences.length) updateSentenceAudio(sentences[sentenceIndex]);
  } catch (error) {
    if (requestId !== audioLoadRequest) return;
    console.error("Sentence audio load failed:", url, error);
    playSentenceAudioButton.disabled = true;
    playSentenceAudioButton.title = "Could not load the sentence audio file";
  }
}

function saveSentenceIndex() {
  if (!positionStorageKey) return;
  try {
    localStorage.setItem(positionStorageKey, String(sentenceIndex));
  } catch (error) {
    console.warn("Sentence reader position could not be saved:", error);
  }
}

function toggleReveal(area, label) {
  const concealed = area.classList.toggle("concealed");
  area.setAttribute("aria-expanded", String(!concealed));
  area.setAttribute("aria-label", `${concealed ? "Show" : "Hide"} ${label}`);
}

function enableReveal(area, label) {
  area.addEventListener("click", () => toggleReveal(area, label));
  area.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleReveal(area, label);
    }
  });
}

enableReveal(articleInfoNode, "article title");
enableReveal(translationRevealArea, "English translation");
enableReveal(sentenceVocabularyBox, "Vocabulary explained");

function renderSentence() {
  const sentence = sentences[sentenceIndex];
  positionNode.textContent = `${sentenceIndex + 1} / ${sentences.length}`;
  sentenceNode.textContent = sentence.de;
  englishSentenceNode.textContent = sentence.en;
  renderSentenceVocabulary(sentence.words);
  updateSentenceAudio(sentence);
  saveSentenceIndex();
  previousButton.disabled = sentenceIndex === 0;
  nextButton.disabled = sentenceIndex === sentences.length - 1;
}

function renderSentenceVocabulary(words) {
  sentenceVocabularyNode.replaceChildren();
  const sentenceWords = Array.isArray(words) ? words : [];
  sentenceVocabularyNode.hidden = sentenceWords.length === 0;

  for (const entry of sentenceWords) {
    const row = document.createElement("p");
    row.className = "vocabulary-entry";

    const word = document.createElement("span");
    word.className = "vocabulary-word";
    word.textContent = entry.word || "";
    row.append(word);

    if (entry.ipa) {
      const ipa = document.createElement("span");
      ipa.className = "vocabulary-ipa";
      ipa.textContent = entry.ipa;
      row.append(ipa);
    }

    if (entry.meaning) {
      const meaning = document.createElement("span");
      meaning.className = "vocabulary-meaning";
      meaning.textContent = entry.meaning;
      row.append(meaning);
    }

    sentenceVocabularyNode.append(row);
  }
}

playSentenceAudioButton.addEventListener("click", async () => {
  if (currentSentenceSource) {
    stopSentenceAudio();
    return;
  }
  const sentence = sentences[sentenceIndex];
  const start = timestampToSeconds(sentence.start);
  const end = timestampToSeconds(sentence.end);
  if (start === null || end === null || end <= start || !sentenceAudioBuffer || !sentenceAudioContext) return;

  const playableEnd = Math.min(end, sentenceAudioBuffer.duration);
  if (start >= playableEnd) return;
  try {
    await sentenceAudioContext.resume();
    const source = sentenceAudioContext.createBufferSource();
    source.buffer = sentenceAudioBuffer;
    source.connect(sentenceAudioContext.destination);
    currentSentenceSource = source;
    source.onended = () => {
      if (currentSentenceSource === source) {
        currentSentenceSource = null;
        playSentenceAudioButton.textContent = "▶ Play sentence";
      }
    };
    playSentenceAudioButton.textContent = "■ Stop sentence";
    source.start(0, start, playableEnd - start);
  } catch (error) {
    stopSentenceAudio();
    console.error("Sentence audio could not be played:", error);
  }
});

function openChatGPTWithSentence(sentence) {
  const prompt = `Show the german text in bold and then next line english meaning. After that show each word in bold, IPA and meaning one at a line.\n\n${sentence}`;
  const url = new URL("https://chatgpt.com/");
  url.searchParams.set("q", prompt);
  window.open(url.toString(), "_blank", "noopener,noreferrer");
}

sentenceNode.addEventListener("click", () => openChatGPTWithSentence(sentenceNode.textContent));
sentenceNode.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    openChatGPTWithSentence(sentenceNode.textContent);
  }
});

previousButton.addEventListener("click", () => {
  if (sentenceIndex > 0) {
    sentenceIndex--;
    renderSentence();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});
nextButton.addEventListener("click", () => {
  if (sentenceIndex < sentences.length - 1) {
    sentenceIndex++;
    renderSentence();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft" && sentenceIndex > 0) previousButton.click();
  if (event.key === "ArrowRight" && sentenceIndex < sentences.length - 1) nextButton.click();
});

function applyData(data) {
  if (!Array.isArray(data.articleSentences) || !data.articleSentences.length || !data.articleSentences.every((sentence) => sentence && typeof sentence.de === "string" && typeof sentence.en === "string") || typeof data.title !== "string") {
    throw new Error("Unexpected quiz data format");
  }
  articleTitleNode.textContent = data.title;
  stopSentenceAudio();
  audioLoadRequest++;
  sentenceAudioUrl = null;
  sentenceAudioBuffer = null;
  if (typeof data.audio === "string" && data.audio) {
    const audioUrl = new URL(data.audio, quizDataUrl);
    if (audioUrl.origin !== window.location.origin) {
      throw new Error("Audio must be hosted on the same origin as the sentence reader");
    }
    sentenceAudioUrl = audioUrl.href;
    void loadSentenceAudio(sentenceAudioUrl);
  }
  sentences = data.articleSentences;
  positionStorageKey = `sentence-reader-position:${data.title}`;
  try {
    const savedIndex = Number.parseInt(localStorage.getItem(positionStorageKey), 10);
    sentenceIndex = Number.isInteger(savedIndex) && savedIndex >= 0 && savedIndex < sentences.length ? savedIndex : 0;
  } catch (error) {
    sentenceIndex = 0;
    console.warn("Sentence reader position could not be restored:", error);
  }
  errorNode.hidden = true;
  chooseDataFileButton.hidden = true;
  renderSentence();
}

chooseDataFileButton.addEventListener("click", () => dataFileInput.click());
dataFileInput.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    applyData(JSON.parse(await file.text()));
  } catch (error) {
    errorNode.textContent = "Could not read that file. Choose an article JSON file from the json folder.";
    errorNode.hidden = false;
    chooseDataFileButton.hidden = false;
  }
});

async function loadData() {
  try {
    const response = await fetch(quizDataUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    applyData(await response.json());
  } catch (error) {
    console.error("Sentence data load failed:", quizDataUrl?.href || requestedDataPath, error);
    errorNode.textContent = "Choose the article JSON data file to load the sentence reader.";
    errorNode.hidden = false;
    chooseDataFileButton.hidden = false;
    sentenceNode.textContent = "";
    englishSentenceNode.textContent = "";
    previousButton.disabled = true;
    nextButton.disabled = true;
  }
}
(function () {
  const stage = document.querySelector('main');
  const nextBtn = document.getElementById('nextButton');
  const prevBtn = document.getElementById('previousButton');

  const MIN_DISTANCE = 50;    // px of horizontal travel required
  const MAX_OFF_AXIS = 60;    // px of vertical travel allowed
  const MAX_TIME = 800;       // ms — longer swipes get ignored (probably a drag/select)

  let startX = 0, startY = 0, startT = 0, tracking = false;

  stage.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;              // ignore pinch
    if (e.target.closest('.sentence-vocabulary')) return; // let the row scroll

    const t = e.touches[0];
    startX = t.clientX;
    startY = t.clientY;
    startT = Date.now();
    tracking = true;
  }, { passive: true });

  stage.addEventListener('touchend', (e) => {
    if (!tracking) return;
    tracking = false;

    const t = e.changedTouches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;
    const dt = Date.now() - startT;

    if (dt > MAX_TIME) return;
    if (Math.abs(dx) < MIN_DISTANCE) return;
    if (Math.abs(dy) > MAX_OFF_AXIS) return;
    if (Math.abs(dx) < Math.abs(dy) * 1.5) return;   // must be clearly horizontal

    if (dx < 0) nextBtn.click();   // swipe left → next
    else prevBtn.click();          // swipe right → previous
  }, { passive: true });

  stage.addEventListener('touchcancel', () => { tracking = false; }, { passive: true });
})();

loadData();
