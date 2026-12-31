const articlesUrl = new URL("json/articles.json?v=20261205-5", document.currentScript.src);
const articleList = document.getElementById("articleList");
const errorNode = document.getElementById("error");

async function loadArticles() {
  try {
    const response = await fetch(articlesUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.articles)) throw new Error("Unexpected article catalog format");
    for (const article of data.articles) {
      if (typeof article.title !== "string" || typeof article.data !== "string") continue;
      const item = document.createElement("li");
      const title = document.createElement("span");
      title.className = "article-title";
      title.textContent = article.title;
      const actions = document.createElement("div");
      actions.className = "article-actions";
      for (const [label, page] of [["Read", "sentence-reader.html"], ["Quiz", "vocab-quiz.html"], ["Play", "play.html"]]) {
        const link = document.createElement("a");
        const target = new URL(page, window.location.href);
        target.searchParams.set("data", article.data);
        link.href = target.href;
        link.textContent = label;
        actions.append(link);
      }
      item.append(title, actions);
      articleList.append(item);
    }
    if (!articleList.children.length) throw new Error("No articles are listed");
  } catch (error) {
    errorNode.textContent = "Could not load json/articles.json. Check that the article catalog is served with this page.";
    errorNode.hidden = false;
    console.error("Article list load failed:", articlesUrl.href, error);
  }
}

loadArticles();
