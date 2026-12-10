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
const sentenceVocabularyNode = document.getElementById("sentenceVocabulary");
const englishSentenceNode = document.getElementById("englishSentence");
const translationRevealArea = document.getElementById("translationRevealArea");
const errorNode = document.getElementById("error");
const previousButton = document.getElementById("previousButton");
const nextButton = document.getElementById("nextButton");
const chooseDataFileButton = document.getElementById("chooseDataFile");
const dataFileInput = document.getElementById("dataFile");
let sentences = [];
let sentenceIndex = 0;
let positionStorageKey = null;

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

function renderSentence() {
  const sentence = sentences[sentenceIndex];
  positionNode.textContent = `${sentenceIndex + 1} / ${sentences.length}`;
  sentenceNode.textContent = sentence.de;
  englishSentenceNode.textContent = sentence.en;
  renderSentenceVocabulary(sentence.words);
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

loadData();
