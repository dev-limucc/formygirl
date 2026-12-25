// One open line to the server while the page is on screen: letters, hugs and "he's here" arrive at once.
export function connect(view, handlers) {
  let es = null, retry = 0;
  const close = () => { clearTimeout(retry); es?.close(); es = null; };
  const open = () => {
    if (es || document.hidden) return;
    es = new EventSource(`/api/live?view=${view}`);
    for (const [name, fn] of Object.entries(handlers)) es.addEventListener(name, (e) => fn(JSON.parse(e.data)));
    // EventSource reconnects by itself, except after an error page (a deploy, a tunnel hiccup)
    es.onerror = () => { if (es?.readyState === 2) { close(); retry = setTimeout(open, 5000); } };
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? close() : open()));
  addEventListener('pagehide', close);
  addEventListener('pageshow', open);
  open();
}
