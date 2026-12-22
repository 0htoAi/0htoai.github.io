const languages = new Map([
  ["cpp", "C++"], ["c++", "C++"], ["c", "C"], ["python", "Python"], ["py", "Python"],
  ["java", "Java"], ["js", "JavaScript"], ["javascript", "JavaScript"], ["text", "纯文本"],
]);

export function codeLanguage(code) {
  const name = code.dataset.lang || code.className.match(/\blanguage-(\S+)/)?.[1];
  return name ? languages.get(name.toLowerCase()) || name : "纯文本";
}

export async function copyCode(code) {
  const doc = code.ownerDocument;
  try {
    // Keep indentation, blank lines and the final newline from the code itself.
    await doc.defaultView.navigator.clipboard.writeText(code.textContent);
    return "已复制";
  } catch {
    const selection = doc.getSelection();
    if (!selection) return "请手动复制";
    selection.selectAllChildren(code);
    return "已选中，请复制";
  }
}

export function enhanceArticle(doc) {
  const toc = doc.querySelector(".article-toc details");
  if (toc && doc.defaultView.matchMedia("(min-width: 1320px)").matches) toc.open = true;

  for (const code of doc.querySelectorAll(".prose pre > code")) {
    const bar = doc.createElement("div");
    bar.className = "code-tools";
    bar.textContent = codeLanguage(code);
    const button = doc.createElement("button");
    button.type = "button";
    button.textContent = "复制代码";
    button.setAttribute("aria-live", "polite");
    let reset;
    button.addEventListener("click", async () => {
      clearTimeout(reset);
      button.textContent = await copyCode(code);
      reset = setTimeout(() => { button.textContent = "复制代码"; }, 2400);
    });
    bar.append(button);
    code.parentElement.before(bar);
  }
}

if (typeof document !== "undefined") enhanceArticle(document);
