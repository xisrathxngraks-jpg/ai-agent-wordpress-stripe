{
  // Counts visits and passes on where a visitor came from. No cookies, nothing is
  // stored in the browser, and nothing that identifies a person is sent.
  const clean = (text) => text.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  let from = "";
  try {
    from = new URL(document.referrer).hostname.replace(/^www\./, "");
  } catch { /* Typed in, or the browser does not say. */ }
  const entry = from !== location.hostname;
  const source = clean(new URLSearchParams(location.search).get("src") ?? "") || (entry && clean(from)) || "direct";
  const variant = document.documentElement.dataset.ab ?? "";

  const track = (name, detail = "") => {
    if (location.origin !== "{{ORIGIN}}" || navigator.webdriver) return;
    navigator.sendBeacon("{{SHOP_URL}}/event", JSON.stringify({ name, page: location.pathname, source, variant, entry, detail }));
  };

  for (const link of document.querySelectorAll("a[href]")) {
    const { buy, free } = link.dataset;
    const url = new URL(link.href, location.href);
    const inside = url.origin === location.origin && url.pathname.endsWith("/") && url.pathname !== location.pathname;
    if (buy) url.searchParams.set("client_reference_id", variant ? `${source}__${variant}` : source);
    else if (inside && source !== "direct") url.searchParams.set("src", source);
    link.href = url.href;
    if (buy) link.addEventListener("click", () => track("InitiateCheckout", buy));
    if (free) link.addEventListener("click", () => track("FreeDownload", free));
  }

  track("PageView");
  if (document.querySelector("[data-lead]")) track("Lead");
}
