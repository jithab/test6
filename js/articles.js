const articles = [
  { name: "The New York Times", url: "https://www.nytimes.com/international/" },
  { name: "The Guardian", url: "https://www.theguardian.com/international/" },
  { name: "Al Jazeera", url: "https://www.aljazeera.com/" },
  { name: "Aeon Essays", url: "https://aeon.co/essays" },
  { name: "The Conversation", url: "https://theconversation.com/global" },
  { name: "El País", url: "https://english.elpais.com/" },
  { name: "Indian Express", url: "https://indianexpress.com/" },
  { name: "The Times of Israel", url: "https://www.timesofisrael.com/" },
  { name: "Nur eine Frage", url: "/x/nef/" },
];

const list = document.getElementById("list");
if (list) {
  for (const article of articles) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = article.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = article.name;
    item.append(link);
    list.append(item);
  }
}
