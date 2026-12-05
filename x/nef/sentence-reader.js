const quizDataUrl = new URL("vocab-quiz-data.json?v=20261205-2", document.currentScript.src);
const positionNode = document.getElementById("position");
const articleInfoNode = document.getElementById("articleInfo");
const sentenceNode = document.getElementById("sentence");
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
  sentenceNode.textContent = sentence;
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
  if (!Array.isArray(data.articleSentences) || !Array.isArray(data.entries) || !data.articleSentences.length || typeof data.title !== "string") {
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
    errorNode.textContent = "Could not read that file. Choose vocab-quiz-data.json.";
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
    wordsNode.replaceChildren();
    previousButton.disabled = true;
    nextButton.disabled = true;
  }
}

loadData();
