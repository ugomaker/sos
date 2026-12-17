/* ============================================================
   SOS Urgence — app.js
   ============================================================ */

// ============================================================
// VARIABLES GLOBALES
// ============================================================
let isSoignant = false;
let previousScreen = null;
let beatCount = 0;
let metroTimer = null;
let metroOn = false;
let autoSwipeTimer = null;
let carouselIdx = 0;
let audioCtx = null;
let mapDone = false;
let defiMap = null;
let daeIdx = 0;
let daeAutoTimer = null;
let geodaeData = null;
const BPM = 110;
const BEAT_MS = Math.round(60000 / BPM);
const INSUF_DURATION = 1600;
const DAE_SLIDES = 6;

// ============================================================
// NAVIGATION
// ============================================================
var plsTimerInterval = null;
var plsAudioCtx = null;

function startPlsTimer() {
  if (plsTimerInterval) clearInterval(plsTimerInterval);
  plsTimerInterval = setInterval(function() {
    try {
      plsAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
      for (var i = 0; i < 3; i++) {
        (function(delay) {
          var osc = plsAudioCtx.createOscillator();
          var gain = plsAudioCtx.createGain();
          osc.connect(gain); gain.connect(plsAudioCtx.destination);
          osc.frequency.value = 880;
          osc.type = 'sine';
          gain.gain.setValueAtTime(0.5, plsAudioCtx.currentTime + delay);
          gain.gain.exponentialRampToValueAtTime(0.001, plsAudioCtx.currentTime + delay + 0.3);
          osc.start(plsAudioCtx.currentTime + delay);
          osc.stop(plsAudioCtx.currentTime + delay + 0.3);
        })(i * 0.4);
      }
    } catch(e) {}
    if (navigator.vibrate) navigator.vibrate([300, 100, 300, 100, 300]);
    var rem = document.getElementById('pls-reminder');
    if (rem) rem.style.display = 'block';
  }, 120000);
}

function stopPlsTimer() {
  if (plsTimerInterval) { clearInterval(plsTimerInterval); plsTimerInterval = null; }
  clearPlsReminder();
}

function clearPlsReminder() {
  var rem = document.getElementById('pls-reminder');
  if (rem) rem.style.display = 'none';
}

function go(id) {
  var current = document.querySelector('.screen.active');
  if (current) previousScreen = current.id;
  document.querySelectorAll('.screen').forEach(function(s) { s.classList.remove('active'); });
  document.getElementById(id).classList.add('active');
  window.scrollTo(0, 0);
  var bar = document.getElementById('bottom-bar');
  if (bar) bar.style.display = (id === 's-welcome') ? 'flex' : 'none';
  if (id === 's-pls') { startPlsTimer(); } else { stopPlsTimer(); }
  if (id === 's-hemorragie' && window.hemoReset) window.hemoReset();
  if (id === 's-welcome' && window.profilReset) window.profilReset();
  attachHandlers();
}
function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

// ============================================================
// DISPATCHER
// ============================================================
function attachHandlers() {
  if (attachHandlers._done) return;
  attachHandlers._done = true;
  document.addEventListener('click', function(e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    e.preventDefault();
    var action = el.getAttribute('data-action');
    var target = el.getAttribute('data-target');
    var idx    = el.getAttribute('data-idx');
      switch(action) {
        case 'go':                  go(target); break;
        case 'respireNon':          respireNon(); break;
        case 'startCardiac':        cardiacReturnTo = (document.querySelector('.screen.active') || {}).id || 's-respire'; startCardiac(); break;
        case 'startCardiacMenu':    cardiacReturnTo = 's-menu'; startCardiac(); break;
        case 'retourDepuisCardiac': retourDepuisCardiac(); break;
        case 'goBack': if (previousScreen) go(previousScreen); break;
        case 'activerSoignant':     activerSoignant(); break;
        case 'openDae':             openDae(); break;
        case 'closeDae':            closeDae(); break;
        case 'openModal':           openModal(target); break;
        case 'closeModal':          closeModal(target); break;
        case 'carouselLeft':        carouselMoveManual(-1); break;
        case 'carouselRight':       carouselMoveManual(1); break;
        case 'carouselGo':          carouselGo(parseInt(idx)); break;
        case 'daeLeft':             daeMoveManual(-1); break;
        case 'daeRight':            daeMoveManual(1); break;
        case 'daeGo':               daeGo(parseInt(idx)); break;
      }
  });
}
attachHandlers();

// ============================================================
// MODE SOIGNANT
// ============================================================
function activerSoignant() {
  isSoignant = !isSoignant;
  document.body.classList.toggle('mode-soignant', isSoignant);
  document.querySelectorAll('.btn-soignant').forEach(function(btn) {
    btn.classList.toggle('active', isSoignant);
    var box = btn.querySelector('.check-box');
    if (box) box.textContent = isSoignant ? '\u2713' : '';
  });
  if (window.renderCarousel) window.renderCarousel();
}

var cardiacReturnTo = 's-respire';
function respireNon() { cardiacReturnTo = 's-respire'; startCardiac(); }

function retourDepuisCardiac() {
  stopMetro(); stopAutoSwipe(); stopChrono();
  go(cardiacReturnTo || 's-respire');
  cardiacReturnTo = 's-respire';
}

// ============================================================
// CAROUSEL
// ============================================================
function currentProfil() {
  var c = document.body.classList;
  if (c.contains('mode-nourrisson')) return 'nourrisson';
  if (c.contains('mode-enfant')) return 'enfant';
  if (c.contains('mode-enceinte')) return 'enceinte';
  return 'adulte';
}
function visibleSlides() {
  var prof = currentProfil();
  return Array.prototype.filter.call(document.querySelectorAll('#carouselTrack > .carousel-slide'), function(sl) {
    var p = (sl.getAttribute('data-p') || 'adulte enceinte nourrisson enfant').split(' ');
    if (p.indexOf(prof) === -1) return false;
    if (sl.getAttribute('data-soignant') === '1' && !isSoignant) return false;
    return true;
  });
}
function slideCount() { return visibleSlides().length || 1; }
window.renderCarousel = function() {
  var vis = visibleSlides();
  document.querySelectorAll('#carouselTrack > .carousel-slide').forEach(function(sl) {
    sl.style.display = vis.indexOf(sl) === -1 ? 'none' : '';
  });
  var dots = document.getElementById('carouselDots');
  if (dots) {
    dots.innerHTML = '';
    vis.forEach(function(_, i) {
      var d = document.createElement('div');
      d.className = 'cdot' + (i === 0 ? ' active' : '');
      d.setAttribute('data-action', 'carouselGo');
      d.setAttribute('data-idx', String(i));
      dots.appendChild(d);
    });
  }
  carouselGo(0);
};
function carouselGo(idx) {
  carouselIdx = (idx + slideCount()) % slideCount();
  var track = document.getElementById('carouselTrack');
  if (track) track.style.transform = 'translateX(-' + (carouselIdx * 100) + '%)';
  document.querySelectorAll('.cdot').forEach(function(d, i) { d.classList.toggle('active', i === carouselIdx); });
}
function carouselMove(dir) { carouselGo(carouselIdx + dir); }
function carouselMoveManual(dir) { carouselMove(dir); startAutoSwipe(); }
function startAutoSwipe() { stopAutoSwipe(); autoSwipeTimer = setInterval(function() { carouselMove(1); }, 5000); }
function stopAutoSwipe() { clearInterval(autoSwipeTimer); }
(function() {
  var sx = 0;
  var el = document.getElementById('carousel');
  if (!el) return;
  el.addEventListener('touchstart', function(e) { sx = e.touches[0].clientX; }, {passive:true});
  el.addEventListener('touchend', function(e) { var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) carouselMoveManual(dx < 0 ? 1 : -1); }, {passive:true});
})();

// ============================================================
// SON & FLASH
// ============================================================
function playClick(freq, gain, duration) {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  var o = audioCtx.createOscillator(); var g = audioCtx.createGain();
  o.connect(g); g.connect(audioCtx.destination);
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  o.start(); o.stop(audioCtx.currentTime + duration);
}
function flashEl(id, cls, duration) {
  var el = document.getElementById(id);
  if (el) { el.classList.add(cls); setTimeout(function() { el.classList.remove(cls); }, duration); }
}
function flashDae() {
  var daeScr = document.getElementById('dae-screen');
  var daeCar = document.getElementById('daeCarousel');
  if (daeScr && daeScr.classList.contains('open')) {
    daeScr.classList.add('beat-flash'); if (daeCar) daeCar.classList.add('beat-flash');
    setTimeout(function() { daeScr.classList.remove('beat-flash'); if (daeCar) daeCar.classList.remove('beat-flash'); }, 130);
  }
  var modalNoyade = document.getElementById('modal-noyade');
  if (modalNoyade && modalNoyade.style.display !== 'none') {
    var inner = modalNoyade.querySelector('.modal-inner');
    if (inner) { inner.classList.add('beat-flash'); setTimeout(function() { inner.classList.remove('beat-flash'); }, 130); }
  }
  var map = document.getElementById('defi-map2');
  if (map) { map.classList.add('beat-flash'); setTimeout(function() { map.classList.remove('beat-flash'); }, 130); }
}

// ============================================================
// METRONOME
// ============================================================
function isChild() { var c = document.body.classList; return c.contains('mode-nourrisson') || c.contains('mode-enfant'); }
function cycleBeats() { return (isSoignant && isChild()) ? 15 : 30; }
var initialBreathTimer = null;
function startInitialBreaths(n) {
  var i = 0;
  (function next() {
    if (i >= n) { initialBreathTimer = null; beatCount = 0; startMetro(); return; }
    i++;
    playClick(440, 0.5, 0.6);
    flashEl('s-cardiac', 'insuf-flash', 500); flashEl('carousel', 'insuf-flash', 500);
    initialBreathTimer = setTimeout(next, INSUF_DURATION);
  })();
}
function beat() {
  if (!isSoignant) {
    playClick(880, 0.55, 0.08);
    flashEl('s-cardiac', 'beat-flash', 130); flashEl('carousel', 'beat-flash', 130); flashDae();
  } else {
    beatCount++;
    var N = cycleBeats();
    if (beatCount <= N) {
      playClick(880, 0.6, 0.08);
      flashEl('s-cardiac', 'beat-flash', 130); flashEl('carousel', 'beat-flash', 130); flashDae();
      if (beatCount === N) { clearInterval(metroTimer); metroOn = false; setTimeout(function() { insufflation(1); }, 250); }
    }
  }
}
function insufflation(n) {
  playClick(440, 0.5, 0.6);
  flashEl('s-cardiac', 'insuf-flash', 500); flashEl('carousel', 'insuf-flash', 500);
  if (n < 2) { setTimeout(function() { insufflation(n + 1); }, INSUF_DURATION); }
  else { setTimeout(function() { beatCount = 0; metroOn = true; beat(); metroTimer = setInterval(beat, BEAT_MS); }, INSUF_DURATION); }
}
function startMetro() { if (metroOn) return; metroOn = true; beat(); metroTimer = setInterval(beat, BEAT_MS); }
function stopMetro() {
  metroOn = false; clearInterval(metroTimer);
  if (initialBreathTimer) { clearTimeout(initialBreathTimer); initialBreathTimer = null; }
  var s = document.getElementById('s-cardiac'); var c = document.getElementById('carousel');
  if (s) s.classList.remove('beat-flash', 'insuf-flash');
  if (c) c.classList.remove('beat-flash', 'insuf-flash');
}

// ============================================================
// CHRONOMETRE + ADRESSE GPS
// ============================================================
let chronoTimer = null;
let chronoSeconds = 0;

function startChrono() {
  chronoSeconds = 0;
  updateChronoDisplay();
  clearInterval(chronoTimer);
  chronoTimer = setInterval(function() {
    chronoSeconds++;
    updateChronoDisplay();
  }, 1000);
  fetchAddress();
}

function stopChrono() {
  clearInterval(chronoTimer);
  chronoSeconds = 0;
  var d = document.getElementById('chrono-display');
  if (d) { d.textContent = '00:00'; d.classList.remove('chrono-alert'); }
  var a = document.getElementById('chrono-addr');
  if (a) a.textContent = '';
}

function updateChronoDisplay() {
  var d = document.getElementById('chrono-display');
  if (!d) return;
  var m = Math.floor(chronoSeconds / 60);
  var s = chronoSeconds % 60;
  d.textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}

function fetchAddress() {
  var addr = document.getElementById('chrono-addr');
  if (!addr) return;
  if (!navigator.geolocation) { addr.textContent = 'Position non disponible'; return; }
  navigator.geolocation.getCurrentPosition(function(p) {
    var lat = p.coords.latitude, lng = p.coords.longitude;
    fetch('https://nominatim.openstreetmap.org/reverse?format=json&lat=' + lat + '&lon=' + lng + '&zoom=18&addressdetails=1')
      .then(function(r) { return r.json(); })
      .then(function(data) {
        var a = data.address;
        var parts = [];
        if (a.house_number) parts.push(a.house_number);
        if (a.road) parts.push(a.road);
        if (a.city || a.town || a.village) parts.push(a.city || a.town || a.village);
        addr.textContent = parts.join(', ') || data.display_name;
      }).catch(function() { addr.textContent = lat.toFixed(5) + ', ' + lng.toFixed(5); });
  }, function() { addr.textContent = 'Activez la géolocalisation'; });
}

// ============================================================
// ECRAN CARDIAQUE
// ============================================================
function startCardiac() {
  go('s-cardiac'); if (window.renderCarousel) window.renderCarousel();
  if (isSoignant && isChild()) { setTimeout(function() { startInitialBreaths(5); }, 200); } else { setTimeout(startMetro, 200); }
  startAutoSwipe();
  if (!mapDone) { mapDone = true; setTimeout(initMap, 300); }
  startChrono();
  attachHandlers();
}

// ============================================================
// CARTE — BASE NATIONALE DAE
// ============================================================

// Calcul distance Haversine en km
function haversine(lat1, lng1, lat2, lng2) {
  var R = 6371;
  var dLat = (lat2 - lat1) * Math.PI / 180;
  var dLng = (lng2 - lng1) * Math.PI / 180;
  var a = Math.sin(dLat/2) * Math.sin(dLat/2)
        + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180)
        * Math.sin(dLng/2) * Math.sin(dLng/2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

function initMap() {
  var st = document.getElementById('map-status2');
  if (!navigator.geolocation) { st.textContent = 'Géolocalisation non disponible.'; buildMap(45.764, 4.835); return; }
  navigator.geolocation.getCurrentPosition(
    function(p) {
      st.textContent = '';
      buildMap(p.coords.latitude, p.coords.longitude);
      loadDefis(p.coords.latitude, p.coords.longitude);
    },
    function(err) {
      st.textContent = 'Activez la géolocalisation (' + err.message + ').';
      buildMap(48.857, 2.347);
    },
    { timeout: 15000, enableHighAccuracy: true, maximumAge: 0 }
  );
}

function buildMap(lat, lng) {
  defiMap = L.map('defi-map2', { zoomControl: true }).setView([lat, lng], 15);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=cb1_4f6e_1_988071f6ff6a817f95a27132', {
    attribution: '\u00a9 OSM \u00a9 CARTO', maxZoom: 19
  }).addTo(defiMap);
  L.circleMarker([lat, lng], { color: '#CC1A1A', weight: 3, fillColor: '#CC1A1A', fillOpacity: 1, radius: 8 })
    .addTo(defiMap).bindPopup('Vous êtes ici').openPopup();
  setTimeout(function() { defiMap.invalidateSize(); }, 300);
}

function loadDefis(lat, lng) {
  var st = document.getElementById('map-status2');
  st.textContent = 'Recherche des DAE...';

  var daeIcon = L.divIcon({
    html: '<div style="background:#F6E05E;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:900;color:#1a1a1a;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4);">DAE</div>',
    iconSize: [34, 34], iconAnchor: [17, 17], className: ''
  });

  function afficherDae(data) {
    var count = 0;
    var RAYON_KM = 1.5;
    data.forEach(function(d) {
      var dlat = d[0], dlng = d[1];
      if (haversine(lat, lng, dlat, dlng) <= RAYON_KM) {
        count++;
        var addr     = d[2] || '';
        var exploit  = d[3] || '';
        var indoor   = d[4] === 'I' ? 'Intérieur' : (d[4] === 'E' ? 'Extérieur' : '');
        var location = d[5] || '';
        var days     = d[6] || '';
        var hours    = d[7] || '';
        var popup = '<strong>' + (exploit || 'Défibrillateur') + '</strong>';
        if (addr)     popup += '<br>📍 ' + addr;
        if (indoor)   popup += '<br>' + indoor;
        if (location) popup += '<br>' + location;
        if (days || hours) popup += '<br>' + [days, hours].filter(Boolean).join(' — ');
        L.marker([dlat, dlng], { icon: daeIcon }).addTo(defiMap).bindPopup(popup);
      }
    });
    st.textContent = count ? count + ' DAE à proximité (base nationale)' : 'Aucun DAE trouvé dans 1,5 km.';
  }

  // Si données déjà chargées en mémoire
  if (geodaeData) { afficherDae(geodaeData); return; }

  // Sinon charger le fichier
  fetch('geodae.json')
    .then(function(r) { return r.json(); })
    .then(function(data) {
      geodaeData = data;
      afficherDae(data);
    })
    .catch(function() {
      // Fallback Overpass si geodae.json indisponible
      st.textContent = 'Chargement base locale échoué, recherche en ligne...';
      var q = '[out:json][timeout:20];(node["emergency"="defibrillator"](around:1500,' + lat + ',' + lng + '););out center;';
      fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q))
        .then(function(r) { return r.json(); })
        .then(function(data) {
          var defis = 0;
          data.elements.forEach(function(n) {
            if (!n.lat || !n.lon) return;
            defis++;
            var tags = n.tags || {};
            var popup = '<strong>' + (tags.name || tags.operator || 'Défibrillateur') + '</strong>';
            if (tags.opening_hours) popup += '<br>' + tags.opening_hours;
            L.marker([n.lat, n.lon], { icon: daeIcon }).addTo(defiMap).bindPopup(popup);
          });
          st.textContent = defis ? defis + ' DAE à proximité' : 'Aucun DAE trouvé dans 1,5 km.';
        }).catch(function() { st.textContent = 'Réseau indisponible.'; });
    });
}

// ============================================================
// ECRAN DAE
// ============================================================
function openDae() {
  document.getElementById('dae-screen').classList.add('open');
  daeIdx = 0; daeGo(0);
  daeAutoTimer = setInterval(function() { daeMove(1); }, 4000);
}
function closeDae() { document.getElementById('dae-screen').classList.remove('open', 'beat-flash'); clearInterval(daeAutoTimer); }
function daeMove(dir) { daeGo(daeIdx + dir); }
function daeMoveManual(dir) { daeMove(dir); clearInterval(daeAutoTimer); daeAutoTimer = setInterval(function() { daeMove(1); }, 4000); }
function daeVisible() {
  return Array.prototype.filter.call(document.querySelectorAll('#daeTrack > .dae-slide'), function(s) { return s.style.display !== 'none'; });
}
window.renderDae = function() {
  var vis = daeVisible(), n = vis.length || 1;
  vis.forEach(function(s, i) {
    var num = s.querySelector('.dae-slide-num');
    if (num) num.textContent = '\u00c9tape ' + (i + 1) + ' sur ' + n;
  });
  var dots = document.getElementById('daeDots');
  if (dots) {
    dots.innerHTML = '';
    for (var i = 0; i < n; i++) {
      var d = document.createElement('div');
      d.className = 'dae-dot' + (i === 0 ? ' active' : '');
      d.setAttribute('data-action', 'daeGo');
      d.setAttribute('data-idx', String(i));
      dots.appendChild(d);
    }
  }
  daeGo(0);
};
function daeGo(idx) {
  var n = daeVisible().length || DAE_SLIDES;
  daeIdx = (idx + n) % n;
  var track = document.getElementById('daeTrack');
  if (track) track.style.transform = 'translateX(-' + (daeIdx * 100) + '%)';
  document.querySelectorAll('.dae-dot').forEach(function(d, i) { d.classList.toggle('active', i === daeIdx); });
}
(function() {
  var sx = 0; var el = document.getElementById('daeCarousel');
  if (!el) return;
  el.addEventListener('touchstart', function(e) { sx = e.touches[0].clientX; }, {passive:true});
  el.addEventListener('touchend', function(e) { var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) daeMoveManual(dx < 0 ? 1 : -1); }, {passive:true});
})();

attachHandlers();

// ============================================================
// MODE NUIT
// ============================================================
function toggleNuit() {
  var isNuit = document.body.classList.toggle('mode-nuit');
  document.getElementById('btn-night').textContent = isNuit ? 'Mode jour' : 'Mode nuit';
  localStorage.setItem('modeNuit', isNuit ? '1' : '0');
}
(function() {
  if (localStorage.getItem('modeNuit') === '1') {
    document.body.classList.add('mode-nuit');
    var btn = document.getElementById('btn-night');
    if (btn) btn.textContent = 'Mode jour';
  }
})();

// ============================================================
// PROFIL : NOURRISSON / ENFANT / FEMME ENCEINTE (cases en haut de chaque écran)
// Les trois cases sont exclusives (une seule victime).
// ============================================================
(function() {
  var KINDS = ['nourrisson', 'enfant', 'enceinte'];
  function refresh() {
    document.querySelectorAll('.profil-chip').forEach(function(c) {
      var k = c.getAttribute('data-profil');
      var on = document.body.classList.contains('mode-' + k);
      c.classList.toggle('active', on);
      var box = c.querySelector('.check-box');
      if (box) box.textContent = on ? '\u2713' : '';
    });
    var enc = document.body.classList.contains('mode-enceinte');
    var prof = currentProfil();
    document.querySelectorAll('[data-v]').forEach(function(e) {
      var v = e.getAttribute('data-v');
      var show = v.charAt(0) === '!' ? v.slice(1) !== prof : v === prof;
      e.style.display = show ? (e.getAttribute('data-show') || 'block') : 'none';
    });
    document.querySelectorAll('.pls-img-adulte').forEach(function(i) { i.style.display = enc ? 'none' : 'block'; });
    document.querySelectorAll('.pls-img-enceinte').forEach(function(i) { i.style.display = enc ? 'block' : 'none'; });
    if (window.renderCarousel) window.renderCarousel();
    if (window.renderDae) window.renderDae();
  }
  function toggle(kind) {
    var wasOn = document.body.classList.contains('mode-' + kind);
    KINDS.forEach(function(k) { document.body.classList.remove('mode-' + k); });
    if (!wasOn) document.body.classList.add('mode-' + kind);
    refresh();
  }
  function makeChip(kind, label) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'profil-chip' + (kind === 'enceinte' ? ' enceinte' : '');
    b.setAttribute('data-profil', kind);
    b.innerHTML = '<span class="check-box"></span>' + label;
    b.addEventListener('click', function() { toggle(kind); });
    return b;
  }
  document.querySelectorAll('.screen').forEach(function(s) {
    if (s.id === 's-welcome') return;
    var bar = document.createElement('div');
    bar.className = 'profil-bar';
    var left = document.createElement('div');
    left.className = 'profil-left';
    left.appendChild(makeChip('nourrisson', 'Nourrisson &lt; 1 an'));
    left.appendChild(makeChip('enfant', 'Enfant &gt; 1 an'));
    bar.appendChild(left);
    bar.appendChild(makeChip('enceinte', 'Femme enceinte'));
    var nav = s.querySelector(':scope > .nav-bar');
    if (nav) nav.insertAdjacentElement('afterend', bar); else s.insertBefore(bar, s.firstChild);
  });
  window.profilReset = function() {
    KINDS.forEach(function(k) { document.body.classList.remove('mode-' + k); });
    refresh();
  };
  refresh();
})();

// ============================================================
// HEMORRAGIE : schéma interactif + emplacement du garrot
// ============================================================
(function() {
  var NS = 'http://www.w3.org/2000/svg';
  var svg = document.getElementById('hemo-svg');
  var info = document.getElementById('hemo-info');
  if (!svg || !info) return;

  function mk(parent, tag, attrs) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    e.classList.add('hemo-mk');
    parent.appendChild(e);
    return e;
  }

  function clear() {
    svg.querySelectorAll('.hemo-mk').forEach(function(n) { n.parentNode.removeChild(n); });
    svg.querySelectorAll('.hemo-zone.sel').forEach(function(z) { z.classList.remove('sel'); });
  }

  function localPoint(parent, cx, cy) {
    var p = svg.createSVGPoint();
    p.x = cx; p.y = cy;
    return p.matrixTransform(parent.getScreenCTM().inverse());
  }

  var STEPS_COMMON =
    '<li>Appuyez <b>fort et directement</b> sur la plaie avec un tissu propre (ou la main protégée). Ne relâchez pas.</li>';

  function render(zone, pt) {
    clear();
    zone.classList.add('sel');
    var type = zone.getAttribute('data-type');
    var nom = zone.getAttribute('data-nom');
    var parent = zone.parentNode;
    var lp = localPoint(parent, pt.x, pt.y);
    var limb = zone.closest('g[data-limb]');
    var right = !!limb && /-d$/.test(limb.getAttribute('data-limb')); // côté gauche à l'écran

    mk(parent, 'circle', { cx: lp.x, cy: lp.y, r: 6, 'class': 'hemo-marker-wound' });
    var pulse = mk(parent, 'circle', { cx: lp.x, cy: lp.y, r: 6, fill: 'none', stroke: '#CC1A1A', 'stroke-width': 2, 'pointer-events': 'none' });
    var a1 = document.createElementNS(NS, 'animate');
    a1.setAttribute('attributeName', 'r'); a1.setAttribute('from', '6'); a1.setAttribute('to', '16');
    a1.setAttribute('dur', '1.2s'); a1.setAttribute('repeatCount', 'indefinite');
    var a2 = document.createElementNS(NS, 'animate');
    a2.setAttribute('attributeName', 'opacity'); a2.setAttribute('from', '1'); a2.setAttribute('to', '0');
    a2.setAttribute('dur', '1.2s'); a2.setAttribute('repeatCount', 'indefinite');
    pulse.appendChild(a1); pulse.appendChild(a2);

    // Garrot : quelques cm au-dessus de la plaie (côté cœur), sur le même segment,
    // jamais sur une articulation : sinon juste au-dessus de celle-ci.
    var bandY = null, bandHalf = 0, where = '';
    var by = Math.max(8, lp.y - 14);
    var seg = '', joint = '';
    if (type === 'bras') {
      bandHalf = 13; seg = 'bras';
      if (by > 56) { by = 52; }
    } else if (type === 'avantbras') {
      bandHalf = 12; seg = 'avant-bras';
      if (by >= 50 && by <= 76) { by = 46; joint = 'du coude'; }          // coude
      else if (by >= 114 && by <= 134) { by = 110; joint = 'du poignet'; } // poignet
    } else if (type === 'cuisse') {
      bandHalf = 16; seg = 'cuisse';
      if (by > 88) { by = 84; }
    } else if (type === 'jambe') {
      bandHalf = 15; seg = 'jambe';
      if (by >= 88 && by <= 118) { by = 84; joint = 'du genou'; }          // genou
      else if (by >= 190) { by = 184; joint = 'de la cheville'; }          // cheville
    }
    if (seg) {
      bandY = by;
      var JSEG = { 'du coude': 'sur le <b>bras</b>', 'du genou': 'sur la <b>cuisse</b>',
                   'du poignet': 'sur l\'<b>avant-bras</b>', 'de la cheville': 'sur la <b>jambe</b>' };
      var segTxt = joint ? JSEG[joint] : 'sur le segment <b>' + seg + '</b>';
      where = joint
        ? segTxt + ', <b>juste au-dessus ' + joint + '</b> (jamais sur l\'articulation)'
        : segTxt + ', <b>5 à 8 cm au-dessus de la plaie</b>';
    }

    var html = '<div class="card-title">' + nom + '</div>';
    if (bandY !== null) {
      mk(parent, 'rect', { x: -bandHalf, y: bandY - 4, width: bandHalf * 2, height: 8, rx: 2, 'class': 'hemo-marker-band' });
      var t = mk(parent, 'text', {
        x: right ? -bandHalf - 4 : bandHalf + 4, y: bandY + 4,
        'text-anchor': right ? 'end' : 'start', 'class': 'hemo-marker-text'
      });
      t.textContent = 'GARROT';
      html += '<ol class="hemo-step">' + STEPS_COMMON +
        '<li>Si le sang <b>continue de couler</b> malgré la compression, ou si la plaie est très importante : posez un <b>garrot</b> ' + where + '. Jamais sur une articulation (coude, genou).</li>' +
        '<li>Serrez jusqu\'à ce que le saignement <b>s\'arrête</b>.</li>' +
        '<li><b>Notez l\'heure</b> de pose. Ne desserrez jamais.</li>' +
        '<li>Appelez le <b>15</b> si ce n\'est pas fait. Allongez la victime.</li></ol>' +
        '<button type="button" class="hemo-timer-btn" id="hemo-timer-start">Garrot posé : lancer le chrono</button>';
    } else {
      html += '<ol class="hemo-step">' + STEPS_COMMON +
        '<li>Cette zone <b>ne permet pas de poser un garrot</b>. Continuez la compression sans relâcher, même si le tissu se remplit de sang (ajoutez-en par-dessus).</li>' +
        '<li>Allongez la victime et appelez le <b>15</b>.</li></ol>';
    }
    html += '<div class="hemo-alert">Appelez le 15 dans tous les cas. Suivez les instructions du SAMU.</div>';
    info.innerHTML = html;
    info.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // --- Vue face / dos ---
  var DOS = false;
  var BASE = {};
  svg.querySelectorAll('.hemo-zone').forEach(function(z, i) { z.setAttribute('data-id', i); BASE[i] = z.getAttribute('data-nom'); });
  function applyView(dos) {
    DOS = dos;
    svg.querySelectorAll('.hemo-zone').forEach(function(z) {
      var n = BASE[z.getAttribute('data-id')];
      if (dos) {
        var fem = /^(Épaule|Main|Cuisse|Jambe|Hanche)/.test(n);
        n = n.replace(/ droite?$/, ' #G#').replace(/ gauche$/, fem ? ' droite' : ' droit').replace(/ #G#$/, ' gauche')
             .replace('Jambe', 'Mollet').replace(' (tibia)', '').replace('Genou', 'Arrière du genou');
      }
      z.setAttribute('data-nom', n);
    });
    document.getElementById('hemo-back').style.display = dos ? '' : 'none';
    document.getElementById('hemo-front').style.display = dos ? 'none' : '';
    document.querySelectorAll('[data-hemo-view]').forEach(function(b) {
      b.classList.toggle('on', (b.getAttribute('data-hemo-view') === 'dos') === dos);
    });
    var cap = document.querySelector('.hemo-caption');
    if (cap) cap.innerHTML = dos ? '<span>&#9664; Gauche de la victime</span><span>Droite de la victime &#9654;</span>'
                                  : '<span>&#9664; Droite de la victime</span><span>Gauche de la victime &#9654;</span>';
    clear();
    info.innerHTML = '<div class="card-title">Que faire ?</div><p style="font-size:.95rem;">Touchez sur le schéma la zone qui saigne.</p>' +
      '<div class="hemo-alert">En attendant : appuyez fort sur la plaie avec un tissu propre.</div>';
  }
  document.querySelectorAll('[data-hemo-view]').forEach(function(b) {
    b.addEventListener('click', function() { applyView(b.getAttribute('data-hemo-view') === 'dos'); });
  });

  // --- Chrono du garrot ---
  var box = document.getElementById('hemo-timer-box');
  var clock = document.getElementById('hemo-timer-clock');
  var sub = document.getElementById('hemo-timer-sub');
  var tick = null;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function update() {
    var t0 = parseInt(localStorage.getItem('garrotStart') || '0', 10);
    if (!t0) return;
    var s = Math.floor((Date.now() - t0) / 1000);
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    clock.textContent = (h ? h + ':' : '') + pad(m) + ':' + pad(s % 60);
    var d = new Date(t0);
    sub.textContent = 'Posé à ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' — à transmettre aux secours';
  }
  function startTimer(t0) {
    localStorage.setItem('garrotStart', String(t0));
    box.style.display = '';
    update();
    if (tick) clearInterval(tick);
    tick = setInterval(update, 1000);
  }
  function stopTimer() {
    localStorage.removeItem('garrotStart');
    box.style.display = 'none';
    if (tick) { clearInterval(tick); tick = null; }
  }
  info.addEventListener('click', function(e) {
    if (e.target.id === 'hemo-timer-start') startTimer(Date.now());
  });
  document.getElementById('hemo-timer-reset').addEventListener('click', function() {
    if (confirm('Arrêter le chrono du garrot ?')) stopTimer();
  });
  var saved = parseInt(localStorage.getItem('garrotStart') || '0', 10);
  if (saved && Date.now() - saved < 24 * 3600 * 1000) startTimer(saved); else stopTimer();

  // --- Étape 1 (compression) -> étape 2 (schéma) ---
  var step1 = document.getElementById('hemo-step1');
  var step2 = document.getElementById('hemo-step2');
  document.getElementById('hemo-persist').addEventListener('click', function() {
    step2.classList.add('open');
    this.style.display = 'none';
    step2.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  window.hemoReset = function() {
    step2.classList.remove('open');
    var b = document.getElementById('hemo-persist');
    if (b) b.style.display = '';
    if (DOS) applyView(false); else clear();
  };

  svg.addEventListener('click', function(e) {
    var zone = e.target.closest('.hemo-zone');
    if (!zone) return;
    var p = svg.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    var root = p.matrixTransform(svg.getScreenCTM().inverse());
    // render attend un point en coordonnées écran -> on le reconvertit dans le parent
    render(zone, { x: e.clientX, y: e.clientY });
  });

  info.innerHTML = '<div class="card-title">Que faire ?</div><p style="font-size:.95rem;">Touchez sur le schéma la zone qui saigne.</p>' +
    '<div class="hemo-alert">En attendant : appuyez fort sur la plaie avec un tissu propre.</div>';
})();

// Service Worker pour PWA offline
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function() {
    navigator.serviceWorker.register('sw.js').catch(function() {});
  });
}
// ============================================================
// MODE PRO
// ============================================================
var SUPABASE_URL = 'https://tkeummevgbmfhavvkwsx.supabase.co';
var SUPABASE_KEY = 'sb_publishable_UfxUmV7bkzS4MJiojli5LQ_XEMe7-jd';
var supabaseClient = null;

function getSupabaseClient() {
  if (!supabaseClient && window.supabase) {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  }
  return supabaseClient;
}

function activerCodePro() {
  var input = document.getElementById('pro-code-input');
  var initialesInput = document.getElementById('pro-initiales-input');
  var errorEl = document.getElementById('pro-error');
  var code = input.value.trim().toUpperCase();
  var initiales = initialesInput ? initialesInput.value.trim().toUpperCase() : '';
  errorEl.textContent = '';
  if (!code) { errorEl.textContent = 'Merci d\'indiquer le code.'; return; }

  var client = getSupabaseClient();
  if (!client) { errorEl.textContent = 'Connexion indisponible, réessayez.'; return; }

  client.from('entreprises').select('*').eq('code', code).single()
    .then(function(res) {
      if (res.error || !res.data) {
        errorEl.textContent = 'Code invalide.';
        return;
      }
      localStorage.setItem('proCode', code);
      localStorage.setItem('proNom', res.data.nom);
      localStorage.setItem('proType', res.data.type);
      if (initiales) localStorage.setItem('proInitiales', initiales);
      showProUnlocked(res.data.nom);
      client.from('activations').insert({ code: code, initiales: initiales || null })
        .then(function(r) { if (r && r.error) console.error('Activation non enregistrée :', r.error); });
    })
    .catch(function() { errorEl.textContent = 'Erreur réseau, réessayez.'; });
}

function showProUnlocked(nom) {
  var locked = document.getElementById('pro-locked');
  var unlocked = document.getElementById('pro-unlocked');
  var nomEl = document.getElementById('pro-nom');
  if (locked) locked.style.display = 'none';
  if (unlocked) unlocked.style.display = 'block';
  if (nomEl) nomEl.textContent = nom;
}

(function() {
  var savedNom = localStorage.getItem('proNom');
  if (savedNom) {
    document.addEventListener('DOMContentLoaded', function() { showProUnlocked(savedNom); });
  }
})();
