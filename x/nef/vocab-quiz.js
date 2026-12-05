let allEntries = [];
let articleSentences = [];
const queryParams = new URLSearchParams(window.location.search);
const requestedDataPath = queryParams.get("data") || queryParams.get("json") || "vocab-quiz-data.json";
let quizDataUrl;
function resolveQuizDataUrl() {
  const url = new URL(requestedDataPath, window.location.href);
  if (url.origin !== window.location.origin || !url.pathname.toLowerCase().endsWith(".json")) {
    throw new Error("The data parameter must point to a same-origin JSON file");
  }
  url.searchParams.set("v", "20261205-3");
  return url;
}

let remaining = [];
let current = null;
let previousWord = null;
let locked = false;
let timer = null;
let correct = 0;
let wrong = 0;

const $ = (id) => document.getElementById(id);
const card = $("quizCard");
const done = $("doneCard");
const wordNode = $("word");
const scoreNode = $("score");
const articleInfoNode = $("articleInfo");
const articleModal = $("articleModal");
const dragHandle = $("quizDragHandle");
let dragPointerId = null;
let dragStartY = 0;
let dragStartBottom = 0;
const articleBody = $("articleBody");
const articleWordNode = $("articleWord");
const articleWordMeaningNode = $("articleWordMeaning");
const articleWordIpaNode = $("articleWordIpa");
const originalDocumentTitle = document.title;
const optionsNode = $("options");

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function startQuiz() {
  clearTimeout(timer);
  remaining = shuffle(allEntries);
  previousWord = null;
  correct = 0;
  wrong = 0;
  done.hidden = true;
  card.hidden = false;
  showCurrent();
}

function showCurrent() {
  clearTimeout(timer);
  locked = false;
  if (!remaining.length) return finishQuiz();
  const eligible = remaining.filter((item) => item !== previousWord);
  const pool = eligible.length ? eligible : remaining;
  current = pool[Math.floor(Math.random() * pool.length)];
  wordNode.textContent = current.word;
  updateScore();
  optionsNode.hidden = false;
  optionsNode.replaceChildren();

  const decoys = allEntries.filter((item) => item.group === current.group && item.word !== current.word && item.meaning !== current.meaning);
  const decoy = decoys[Math.floor(Math.random() * decoys.length)];
  const choices = shuffle([
    { meaning: current.meaning, isCorrect: true },
    { meaning: decoy.meaning, isCorrect: false },
  ]);
  for (const choice of choices) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice";
    button.textContent = choice.meaning;
    button.addEventListener("click", (event) => {
      if (event.detail !== 0) {
        const bounds = button.getBoundingClientRect();
        const tappedLeftSide = event.clientX < bounds.left + bounds.width / 2;
        card.classList.toggle("align-right", tappedLeftSide);
        card.classList.toggle("align-left", !tappedLeftSide);
      }
      choose(button, choice.isCorrect);
    });
    optionsNode.append(button);
  }
}

function choose(button, isCorrect) {
  if (locked) return;
  locked = true;
  const buttons = [...optionsNode.querySelectorAll("button")];
  buttons.forEach((b) => {
    b.disabled = true;
    if (b.textContent === current.meaning) b.classList.add("correct");
  });
  if (isCorrect) {
    correct++;
    remaining = remaining.filter((item) => item !== current);
    updateScore();
    timer = setTimeout(() => advance("answered"), 1000);
  } else {
    wrong++;
    updateScore();
    button.classList.add("wrong");
    timer = setTimeout(() => advance("answered"), 3000);
  }
}

function updateScore() {
  scoreNode.textContent = `Score: ${correct}. Remaining: ${remaining.length}`;
}

function openArticle() {
  if (!current) return;
  articleWordNode.textContent = current.word;
  articleWordMeaningNode.textContent = current.meaning;
  articleWordIpaNode.textContent = current.ipa;
  document.title = `${current.word} · German Word Quiz`;
  articleBody.replaceChildren();
  const list = document.createElement("ul");
  list.className = "related-sentences";
  for (const sentenceIndex of current.sentences) {
    const item = document.createElement("li");
    const sentence = document.createElement("span");
    sentence.className = "relevant-sentence";
    sentence.dataset.sentenceIndex = String(sentenceIndex);
    sentence.textContent = articleSentences[sentenceIndex];
    sentence.setAttribute("role", "link");
    sentence.tabIndex = 0;
    sentence.setAttribute("aria-label", "Open this sentence in ChatGPT");
    item.append(sentence);
    list.append(item);
  }
  articleBody.append(list);
  articleModal.hidden = false;
  $("closeArticleButton").focus();
}

function openChatGPTWithSentence(sentence) {
  const prompt = `Show the german text in bold and then next line english meaning. After that show each word in bold, IPA and meaning one at a line.\n\n${sentence}`;
  const url = new URL("https://chatgpt.com/");
  url.searchParams.set("q", prompt);
  window.open(url.toString(), "_blank", "noopener,noreferrer");
}

function closeArticle() {
  articleModal.hidden = true;
  document.title = originalDocumentTitle;
  wordNode.focus();
}

function advance() {
  clearTimeout(timer);
  previousWord = current;
  showCurrent();
}

function finishQuiz() {
  card.hidden = true;
  done.hidden = false;
  $("result").textContent = `Correct: ${correct} · Incorrect: ${wrong}`;
}

$("restartButton").addEventListener("click", startQuiz);
wordNode.addEventListener("click", openArticle);
wordNode.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    openArticle();
  }
});
$("closeArticleButton").addEventListener("click", closeArticle);
articleModal.addEventListener("click", (event) => {
  if (event.target === articleModal) closeArticle();
});
articleBody.addEventListener("click", (event) => {
  const highlight = event.target.closest(".relevant-sentence[data-sentence-index]");
  if (highlight) openChatGPTWithSentence(highlight.textContent);
});
articleBody.addEventListener("keydown", (event) => {
  const highlight = event.target.closest(".relevant-sentence[data-sentence-index]");
  if (highlight && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    openChatGPTWithSentence(highlight.textContent);
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !articleModal.hidden) closeArticle();
});
function applyQuizData(data) {
  if (!Array.isArray(data.entries) || !Array.isArray(data.articleSentences) || typeof data.title !== "string") {
    throw new Error("Quiz data has an unexpected format");
  }
  articleInfoNode.textContent = data.title;
  allEntries = data.entries;
  articleSentences = data.articleSentences;
  $("restartButton").hidden = false;
  $("chooseDataFile").hidden = true;
  startQuiz();
}

function showDataFilePicker() {
  card.hidden = true;
  done.hidden = false;
  $("doneTitle").textContent = "Quiz data not loaded";
  $("result").textContent = "Choose vocab-quiz-data.json to start the quiz.";
  $("restartButton").hidden = true;
  $("chooseDataFile").hidden = false;
}

$("chooseDataFile").addEventListener("click", () => $("dataFile").click());
$("dataFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    applyQuizData(JSON.parse(await file.text()));
  } catch (error) {
    $("doneTitle").textContent = "Could not read quiz data";
    $("result").textContent = "Choose the vocab-quiz-data.json file from this folder.";
    $("chooseDataFile").hidden = false;
  }
});

dragHandle.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  event.preventDefault();
  dragPointerId = event.pointerId;
  dragStartY = event.clientY;
  dragStartBottom = Number.parseFloat(window.getComputedStyle(card).bottom) || 0;
  dragHandle.setPointerCapture(event.pointerId);
  card.classList.add("dragging");
});

dragHandle.addEventListener("pointermove", (event) => {
  if (event.pointerId !== dragPointerId) return;
  const maxBottom = Math.max(0, window.innerHeight - card.offsetHeight);
  const nextBottom = Math.min(maxBottom, Math.max(0, dragStartBottom + dragStartY - event.clientY));
  card.style.bottom = `${nextBottom}px`;
});

function finishCardDrag(event) {
  if (event.pointerId !== dragPointerId) return;
  dragPointerId = null;
  card.classList.remove("dragging");
}

dragHandle.addEventListener("pointerup", finishCardDrag);
dragHandle.addEventListener("pointercancel", finishCardDrag);

async function loadQuizData() {
  try {
    quizDataUrl = resolveQuizDataUrl();
    const response = await fetch(quizDataUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    applyQuizData(await response.json());
  } catch (error) {
    console.error("Quiz data load failed:", quizDataUrl?.href || requestedDataPath, error);
    showDataFilePicker();
  }
}
loadQuizData();
