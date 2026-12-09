(function () {
  var app = document.getElementById('app');
  var IMG = 'https://image.tmdb.org/t/p/';
  var PAGE = 60;
  var movies = [], series = [], live = [], hls = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function poster(m) {
    var src = m.p ? IMG + 'w342' + m.p : (m.th ? encodeURI(m.th) : '');
    return src ? '<img loading="lazy" src="' + esc(src) + '" alt="' + esc(m.t) + '">' : esc(m.t);
  }
  function mcard(m, i) {
    return '<a class="card" href="#/movie/' + i + '"><div class="poster">' + poster(m) + '</div><div class="t">' + esc(m.t) + '</div><div class="s">' + esc([m.y, m.v].filter(Boolean).join(' · ')) + '</div></a>';
  }
  function scard(s, i) {
    return '<a class="card" href="#/series/' + i + '"><div class="poster">' + esc(s.t) + '</div><div class="t">' + esc(s.t) + '</div><div class="s">' + esc(s.v || '') + ' · ' + s.s.length + ' season' + (s.s.length > 1 ? 's' : '') + '</div></a>';
  }
  function row(title, html, link) {
    return '<h2>' + (link ? '<a href="' + link + '">' + esc(title) + ' ›</a>' : esc(title)) + '</h2><div class="row">' + html + '</div>';
  }
  function stop() { if (hls) { hls.destroy(); hls = null; } }

  function home() {
    var idx = movies.map(function (m, i) { return i; });
    var latest = idx.filter(function (i) { return movies[i].p; }).sort(function (a, b) { return (movies[b].y || 0) - (movies[a].y || 0) || movies[b].r - movies[a].r; }).slice(0, 24);
    var top = idx.filter(function (i) { return movies[i].p && movies[i].r >= 7 && movies[i].v; }).sort(function (a, b) { return movies[b].r - movies[a].r; }).slice(0, 24);
    var h = '<div class="page">' + row('Latest movies', latest.map(function (i) { return mcard(movies[i], i); }).join(''), '#/movies');
    h += row('Top rated', top.map(function (i) { return mcard(movies[i], i); }).join(''), '#/movies');
    ['VJ Junior', 'VJ Emmy', 'VJ Muba', 'VJ Ice P', 'VJ Ulio', 'VJ Kevo'].forEach(function (v) {
      var l = idx.filter(function (i) { return movies[i].v === v && movies[i].p; }).slice(0, 24);
      if (l.length) h += row(v + ' translated', l.map(function (i) { return mcard(movies[i], i); }).join(''), '#/movies?vj=' + encodeURIComponent(v));
    });
    var sl = series.slice(0, 24).map(function (s, i) { return scard(s, i); }).join('');
    h += row('Series', sl, '#/series') + '</div>';
    app.innerHTML = h;
  }

  function listing(kind, params) {
    var isM = kind === 'movies', data = isM ? movies : series;
    var vj = params.get('vj') || '', genre = params.get('genre') || '', q = (params.get('q') || '').toLowerCase();
    var vjs = {}, genres = {};
    data.forEach(function (m) { if (m.v) vjs[m.v] = 1; (m.g || []).forEach(function (g) { genres[g] = 1; }); });
    function opts(o, cur, all) { return '<option value="">' + all + '</option>' + Object.keys(o).sort().map(function (k) { return '<option' + (k === cur ? ' selected' : '') + '>' + esc(k) + '</option>'; }).join(''); }
    var list = [];
    data.forEach(function (m, i) {
      if (vj && m.v !== vj) return;
      if (genre && (m.g || []).indexOf(genre) < 0) return;
      if (q && m.t.toLowerCase().indexOf(q) < 0) return;
      list.push(i);
    });
    var shown = 0;
    app.innerHTML = '<div class="page"><h1>' + (q ? 'Search: ' + esc(q) : isM ? 'Movies' : 'Series') + '</h1><div class="filters">' +
      '<select id="fvj" aria-label="VJ">' + opts(vjs, vj, 'All VJs') + '</select>' +
      (isM ? '<select id="fg" aria-label="Genre">' + opts(genres, genre, 'All genres') + '</select>' : '') +
      '</div><div class="grid" id="g"></div><div class="more" id="more"></div></div>';
    function go() {
      var p = new URLSearchParams();
      var a = document.getElementById('fvj').value, b = document.getElementById('fg');
      if (a) p.set('vj', a); if (b && b.value) p.set('genre', b.value); if (q) p.set('q', q);
      location.hash = '#/' + kind + (p.toString() ? '?' + p : '');
    }
    document.getElementById('fvj').onchange = go;
    if (isM) document.getElementById('fg').onchange = go;
    var g = document.getElementById('g'), more = document.getElementById('more');
    function next() {
      var chunk = list.slice(shown, shown + PAGE);
      g.insertAdjacentHTML('beforeend', chunk.map(function (i) { return isM ? mcard(data[i], i) : scard(data[i], i); }).join(''));
      shown += chunk.length;
      more.innerHTML = shown < list.length ? '<button id="mb">Show more (' + (list.length - shown) + ' left)</button>' : (list.length ? '' : '<div class="empty">Nothing found.</div>');
      var mb = document.getElementById('mb'); if (mb) mb.onclick = next;
    }
    next();
  }

  function videoHtml(poster) { return '<div class="player"><video id="v" controls playsinline preload="metadata"' + (poster ? ' poster="' + esc(poster) + '"' : '') + '></video></div>'; }
  function play(url, note) {
    var v = document.getElementById('v'), n = document.getElementById('note');
    v.src = url; v.play().catch(function () {});
    v.onerror = function () { n.innerHTML = 'This video could not be played here. <a class="btn alt" target="_blank" rel="noopener" href="' + esc(url) + '">Open / download the file</a>'; };
    n.textContent = note || '';
  }

  function movie(i) {
    var m = movies[i]; if (!m) return notFound();
    app.innerHTML = '<div class="page">' + videoHtml(m.b ? IMG + 'w780' + m.b : '') + '<div class="info"><h1>' + esc(m.t) + '</h1><div class="meta">' +
      [m.y, m.rt, m.r ? '★ ' + m.r + ' / 10' : '', m.v ? 'Translated by ' + m.v : ''].filter(Boolean).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') +
      '</div><p>' + esc(m.o) + '</p><div class="meta">' + (m.g || []).map(esc).join(' · ') + '</div><div class="note" id="note"></div>' +
      '<a class="btn alt" target="_blank" rel="noopener" href="' + esc(m.u) + '">Download</a></div></div>';
    play(m.u);
  }

  function show(i) {
    var s = series[i]; if (!s) return notFound();
    var cur = { s: 0 };
    app.innerHTML = '<div class="page">' + videoHtml('') + '<div class="info"><h1>' + esc(s.t) + '</h1><div class="meta"><span>' + esc(s.v || '') + '</span></div>' +
      '<div class="eps" id="seasons"></div><div class="eps" id="eps"></div><div class="note" id="note"></div></div></div>';
    function eps() {
      document.getElementById('seasons').innerHTML = s.s.length > 1 ? s.s.map(function (x, k) { return '<button class="alt' + (k === cur.s ? ' on' : '') + '" data-s="' + k + '">' + esc(x[0]) + '</button>'; }).join('') : '';
      document.getElementById('eps').innerHTML = s.s[cur.s][1].map(function (u, k) { return '<button class="alt" data-e="' + k + '">Episode ' + (k + 1) + '</button>'; }).join('');
    }
    function pick(k) { play(s.s[cur.s][1][k], s.s[cur.s][0] + ' · Episode ' + (k + 1)); }
    document.getElementById('seasons').onclick = function (e) { var b = e.target.closest('[data-s]'); if (b) { cur.s = +b.dataset.s; eps(); } };
    document.getElementById('eps').onclick = function (e) { var b = e.target.closest('[data-e]'); if (b) pick(+b.dataset.e); };
    eps(); pick(0);
  }

  function liveTv(id) {
    var c = live.filter(function (x) { return x.id === id; })[0];
    var h = '<div class="page"><h1>Live TV</h1>';
    if (c) h += videoHtml('') + '<div class="info"><h2>' + esc(c.n) + '</h2><div class="note" id="note"></div></div>';
    h += '<h2>Channels</h2><div class="channels">' + live.map(function (x) { return '<a class="chan" href="#/live/' + x.id + '"><img loading="lazy" src="' + esc(x.l) + '" alt="">' + esc(x.n) + '</a>'; }).join('') + '</div></div>';
    app.innerHTML = h;
    if (!c) return;
    var v = document.getElementById('v');
    if (window.Hls && Hls.isSupported()) { hls = new Hls(); hls.loadSource(c.u); hls.attachMedia(v); hls.on(Hls.Events.ERROR, function (e, d) { if (d.fatal) document.getElementById('note').textContent = 'This channel is not available right now.'; }); }
    else v.src = c.u;
    v.play().catch(function () {});
  }

  function notFound() { app.innerHTML = '<div class="page"><div class="empty">Page not found. <a class="btn" href="#/">Go home</a></div></div>'; }

  function route() {
    stop();
    var hash = location.hash.slice(1) || '/', qi = hash.indexOf('?');
    var path = qi < 0 ? hash : hash.slice(0, qi), params = new URLSearchParams(qi < 0 ? '' : hash.slice(qi + 1));
    var seg = path.split('/').filter(Boolean);
    document.querySelectorAll('.bar nav a, .tabs a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#/' + (seg[0] || '')); });
    window.scrollTo(0, 0);
    if (!seg.length) home();
    else if (seg[0] === 'movies') listing('movies', params);
    else if (seg[0] === 'series' && seg[1] == null) listing('series', params);
    else if (seg[0] === 'series') show(+seg[1]);
    else if (seg[0] === 'movie') movie(+seg[1]);
    else if (seg[0] === 'live') liveTv(seg[1]);
    else notFound();
  }

  document.getElementById('searchForm').onsubmit = function (e) {
    e.preventDefault();
    var q = document.getElementById('q').value.trim();
    location.hash = q ? '#/movies?q=' + encodeURIComponent(q) : '#/movies';
  };
  document.body.insertAdjacentHTML('beforeend', '<nav class="tabs"><a href="#/">Home</a><a href="#/movies">Movies</a><a href="#/series">Series</a><a href="#/live">Live TV</a></nav>');
  window.addEventListener('hashchange', route);

  app.innerHTML = '<div class="page"><div class="empty">Loading…</div></div>';
  Promise.all(['movies', 'series', 'live'].map(function (n) { return fetch('data/' + n + '.json').then(function (r) { return r.json(); }); }))
    .then(function (d) { movies = d[0]; series = d[1]; live = d[2]; route(); })
    .catch(function () { app.innerHTML = '<div class="page"><div class="empty">Could not load the catalog. Open the site through a web address (not by double-clicking index.html).</div></div>'; });
})();
