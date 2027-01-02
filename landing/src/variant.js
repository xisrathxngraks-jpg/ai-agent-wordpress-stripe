{
  // Every hour shows one version to everybody. The versions swap from one day to
  // the next, so after 14 days both have had every hour of every weekday once.
  // Nothing is stored on the visitor's device.
  const hour = Math.floor(Date.now() / 3600000);
  const letter = (hour + Math.floor(hour / 24)) % 2 ? "b" : "a";
  document.documentElement.dataset.ab = `{{EXPERIMENT}}-${letter}`;
  if (letter === "b") {
    document.head.append(Object.assign(document.createElement("style"), {
      textContent: '[data-ab="a"]{display:none}[data-ab="b"]{display:contents}',
    }));
  }
}
