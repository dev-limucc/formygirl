// Server-sent events: who is looking right now, letters that drop the second he sends them,
// and hugs both people hold at the same time.
export function createLive({ onTogether } = {}) {
  const clients = new Set(); // { res, role, view }  role = who it is, view = which page they look at
  const gone = {}; // role -> timer, so a reload doesn't blink "she left"
  const hug = { her: null, admin: null }; // role -> expiry timer while someone holds a hug
  let together = false;
  const other = (role) => (role === 'her' ? 'admin' : 'her');
  const isLive = (role) => [...clients].some((c) => c.role === role);
  const write = (c, event, data) => { try { c.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch {} };
  // the preview page (his cookie on her page) sees her events too, but never counts as her
  const send = (view, event, data = {}) => { for (const c of clients) if (c.view === view) write(c, event, data); };

  function hugging(role, on) {
    const was = !!hug[role];
    clearTimeout(hug[role]);
    hug[role] = on ? setTimeout(() => hugging(role, false), 9000) : null; // the page renews it every 3 s
    hug[role]?.unref?.();
    if (was !== !!on) send(other(role), 'hug', { on: !!on });
    const both = !!(hug.her && hug.admin);
    if (both !== together) {
      together = both;
      send('her', 'together', { on: both }); send('admin', 'together', { on: both });
      if (both) onTogether?.();
    }
  }

  const ping = setInterval(() => { for (const c of clients) { try { c.res.write(': hi\n\n'); } catch {} } }, 25000);
  ping.unref();

  return {
    isLive, send, hugging,
    attach(req, res, role, view) {
      const c = { res, role, view };
      const wasLive = isLive(role) || gone[role];
      clearTimeout(gone[role]); gone[role] = null;
      clients.add(c);
      write(c, 'hello', { here: isLive(other(role)), hug: !!hug[other(role)] });
      if (!wasLive) send(other(role), 'presence', { on: true });
      req.on('close', () => {
        clients.delete(c);
        if (isLive(role)) return;
        hugging(role, false);
        clearTimeout(gone[role]);
        gone[role] = setTimeout(() => { gone[role] = null; if (!isLive(role)) send(other(role), 'presence', { on: false }); }, 4000);
        gone[role].unref();
      });
    },
    close() { clearInterval(ping); for (const c of clients) c.res.end(); },
  };
}
