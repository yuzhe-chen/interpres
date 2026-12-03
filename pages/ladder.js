/* The backend ladder: other roads to the Apps Script web app, for networks that block script.google.com.
 *
 * The page calls the web app directly first. When that fails (a network error, or a filter's block page instead of
 * JSON), the same request goes through these rungs in order, starting with the last one that worked; after one such
 * failure the page uses the ladder first for 12 hours. The relays are the planner's (saxon-planner/planner/relay and
 * formrelay): they forward only to their own list of web apps, Profe ("p") and Interpres ("i") among them, make both of
 * the web app's requests (the call and the ?result=<id> collect) and return the finished reply.
 *
 *   1. Google Translate's proxy (translate.goog) in front of the Vercel and Netlify relays: GET only, so the request
 *      rides in the address (base64url, up to about 12 KB) and the answer comes back on a Firebase RTDB channel.
 *   2. The Forms relay: the request goes in as a Google Form answer, the answer comes back on the channel.
 *   3. The relays' own addresses, as plain POSTs.
 *
 * A channel is /r/<32 random hex>, made by this page for one call; replies are written in chunks of up to 3,900
 * characters (p0, p1, ...). Written without a double slash in any string, as the rest of the Apps Script tooling is.
 */
(function () {
  var F = window.fetch.bind(window);
  var S = 'https:' + '/' + '/';
  var FDB = S + 'saxonplanner-default-rtdb.firebaseio.com';
  var TG = ['reedbank--eta-vercel-app', 'kelpbed-netlify-app'];
  var FORM = { u: S + 'docs.google.com/forms/d/e/1FAIpQLScnxyKZFnSGrgAjRUihgrTkSAfCHVEMdd5PoK6Wz_CFeSPm_g/formResponse', e: '1951068254' };
  var HTTP = [S + 'reedbank-eta.vercel.app', S + 'kelpbed.netlify.app', S + 'tidepool.ambicant.workers.dev'];
  var RUNGS = TG.map(function (h) { return '@tg:' + h; }).concat(['@form']).concat(HTTP);
  var KEY = 'lt-ladder';
  var sticky = false, pref = 0;
  try {
    var saved = (localStorage.getItem(KEY) || '').split('|');
    sticky = Date.now() - (+saved[0] || 0) < 432e5;
    pref = Math.max(0, Math.min(+saved[1] || 0, RUNGS.length - 1));
  } catch (e) { /* storage blocked: no memory between pages */ }

  function reply(o) {
    if (!o || typeof o.status !== 'number') throw new Error('no reply');
    return o;
  }

  function channel(submit, ms) {
    return new Promise(function (resolve, reject) {
      var b = new Uint8Array(16); crypto.getRandomValues(b);
      var c = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      var parts = {}, done = false, es = null;
      var timer = setTimeout(function () { end(reject, new Error('channel timeout')); }, ms);
      function end(f, v) { if (done) return; done = true; clearTimeout(timer); try { es.close(); } catch (e) { /* closed */ } f(v); }
      function take(path, d) {
        if (!d) return;
        if (path === '/') { for (var q in d) parts[q] = d[q]; } else parts[path.slice(1)] = d;
        var n = 0, have = 0;
        for (var k in parts) if (parts[k] && typeof parts[k].d === 'string') { have += 1; n = parts[k].n; }
        if (!n || have < n) return;
        var text = '';
        for (var i = 0; i < n; i += 1) { if (!parts['p' + i]) return; text += parts['p' + i].d; }
        try { end(resolve, reply(JSON.parse(text))); } catch (e) { end(reject, e); }
      }
      function on(event) { try { var m = JSON.parse(event.data); if (m) take(m.path, m.data); } catch (e) { /* keep-alive */ } }
      try { es = new EventSource(FDB + '/r/' + c + '.json'); } catch (e) { end(reject, e); return; }
      es.addEventListener('put', on);
      es.addEventListener('patch', on);
      Promise.resolve(submit(c)).catch(function (e) { end(reject, e); });
    });
  }

  function viaTranslate(kind, body, host) {
    var b64 = '';
    try { b64 = btoa(unescape(encodeURIComponent(body))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); } catch (e) { return Promise.reject(e); }
    if (b64.length > 12000) return Promise.reject(new Error('too big for translate'));
    return channel(function (c) {
      return F(S + host + '.translate.goog/q?c=' + c + '&t=' + kind + '&b=' + b64 + '&_x_tr_sl=auto&_x_tr_tl=en', { mode: 'no-cors', credentials: 'omit' });
    }, 20000);
  }

  function viaForm(kind, body) {
    return channel(function (c) {
      return F(FORM.u, { method: 'POST', mode: 'no-cors', body: new URLSearchParams([['entry.' + FORM.e, JSON.stringify({ c: c, k: kind, b: body })]]) });
    }, 60000);
  }

  function viaRelay(kind, body, base) {
    return F(base + '/' + kind, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body })
      .then(function (r) { return r.json(); }).then(reply);
  }

  function ladder(kind, body) {
    var order = RUNGS.slice(pref).concat(RUNGS.slice(0, pref)), i = 0;
    function next(err) {
      if (i >= order.length) return Promise.reject(err || new Error('The server could not be reached.'));
      var rung = order[i++];
      var attempt = rung === '@form' ? viaForm(kind, body)
        : rung.slice(0, 4) === '@tg:' ? viaTranslate(kind, body, rung.slice(4))
          : viaRelay(kind, body, rung);
      return attempt.then(function (o) {
        pref = RUNGS.indexOf(rung); sticky = true;
        try { localStorage.setItem(KEY, Date.now() + '|' + pref); } catch (e) { /* storage blocked */ }
        return o;
      }, next);
    }
    return next();
  }

  /* direct(): the page's own call to the web app, resolving to the reply object ({ status, headers, body | base64 }) */
  window.__learningLadder = {
    send: function (kind, body, direct) {
      if (sticky) return ladder(kind, body).catch(function () { return direct(); });
      return direct().catch(function (e) {
        if (e && e.name === 'AbortError') throw e;
        return ladder(kind, body);
      });
    },
  };
})();
