const queryParams = new URLSearchParams(window.location.search);
const requestedDataPath = queryParams.get("data") || queryParams.get("json") || "json/vocab-quiz-data.json";
const quizDataUrl = new URL(requestedDataPath, document.currentScript.src);
if (quizDataUrl.origin !== window.location.origin || !quizDataUrl.pathname.toLowerCase().endsWith(".json")) {
  throw new Error("The data parameter must point to a same-origin JSON file");
}
quizDataUrl.searchParams.set("v", "20261205-5");
const positionNode = document.getElementById("position");
const articleInfoNode = document.getElementById("articleInfo");
const sentenceNode = document.getElementById("sentence");
const englishSentenceNode = document.getElementById("englishSentence");
const wordsNode = document.getElementById("words");
const errorNode = document.getElementById("error");
const previousButton = document.getElementById("previousButton");
const nextButton = document.getElementById("nextButton");
const chooseDataFileButton = document.getElementById("chooseDataFile");
const dataFileInput = document.getElementById("dataFile");
let sentences = [];
let entries = [];
let sentenceIndex = 0;

function renderSentence() {
  const sentence = sentences[sentenceIndex];
  positionNode.textContent = `${sentenceIndex + 1} / ${sentences.length}`;
  sentenceNode.textContent = sentence.de;
  englishSentenceNode.textContent = sentence.en;
  wordsNode.replaceChildren();
  const related = entries.filter((entry) => entry.sentences.includes(sentenceIndex));
  if (!related.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No vocabulary entries for this sentence.";
    wordsNode.append(empty);
  } else {
    for (const entry of related) {
      const card = document.createElement("li");
      card.className = "word-card";
      const word = document.createElement("strong");
      word.className = "word";
      word.textContent = entry.word;
      const ipa = document.createElement("span");
      ipa.className = "ipa";
      ipa.textContent = entry.ipa;
      const meaning = document.createElement("span");
      meaning.className = "meaning";
      meaning.textContent = entry.meaning;
      card.append(word, ipa, meaning);
      wordsNode.append(card);
    }
  }
  previousButton.disabled = sentenceIndex === 0;
  nextButton.disabled = sentenceIndex === sentences.length - 1;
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
  if (!Array.isArray(data.articleSentences) || !data.articleSentences.length || !data.articleSentences.every((sentence) => sentence && typeof sentence.de === "string" && typeof sentence.en === "string") || !Array.isArray(data.entries) || typeof data.title !== "string") {
    throw new Error("Unexpected quiz data format");
  }
  articleInfoNode.textContent = data.title;
  sentences = data.articleSentences;
  entries = data.entries;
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
    wordsNode.replaceChildren();
    previousButton.disabled = true;
    nextButton.disabled = true;
  }
}

loadData();
