(() => {
  const container = document.getElementById("search");
  const status = document.getElementById("search-status");
  if (!container) return;
  const available = typeof window.PagefindUI === "function";
  if (available) {
    const search = new window.PagefindUI({
      element: "#search", bundlePath: container.dataset.bundlePath,
      showImages: false, showSubResults: true,
    });
    const query = new URL(location.href).searchParams.get("q");
    if (query) search.triggerSearch(query);
    container.addEventListener("input", (event) => {
      if (!event.target.matches('input[type="text"], input[type="search"]')) return;
      const url = new URL(location.href);
      if (event.target.value) url.searchParams.set("q", event.target.value);
      else url.searchParams.delete("q");
      history.replaceState(null, "", url);
    });
  } else {
    status.textContent = container.dataset.previewVersion
      ? "搜索正在准备，请稍候。" : "搜索未能加载，请刷新页面重试。";
  }

  if (!container.dataset.previewVersion) return;
  let currentVersion;
  async function checkVersion() {
    try {
      const response = await fetch(container.dataset.previewVersion, { cache: "no-store" });
      if (!response.ok) return;
      const { version } = await response.json();
      if (!available || (currentVersion && version !== currentVersion)) location.reload();
      currentVersion = version;
    } catch { /* A stopped local preview will be available again after restart. */ }
  }
  void checkVersion();
  setInterval(checkVersion, 1200);
})();
