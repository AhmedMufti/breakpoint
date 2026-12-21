/* BREAKPOINT - offline booth data: leaderboard (fewest runs, then time), per-fight booth stats,
 * operator settings (fights per session, coach's call per fight, PIN). Everything lives in localStorage,
 * or any object with getItem/setItem, so the booth keeps working with no Wi-Fi. Never used by the sim. */
(function (root) {
  'use strict';
  var BP = root.BP = root.BP || {};
  var KEY = 'breakpoint.booth.v1';
  var TOP = 10;
  // Three-letter tags that should not appear on a public screen at a family-friendly event.
  var BLOCKED = ['ASS', 'FUK', 'FUC', 'FCK', 'SEX', 'CUM', 'TIT', 'DIK', 'DIC', 'COK', 'KKK', 'NIG',
    'FAG', 'NAZ', 'WTF', 'PUS', 'VAG', 'ANL', 'XXX', 'POO', 'PIS', 'SHT', 'HOE', 'CNT'];

  function memoryStore() {
    var d = {};
    return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
      setItem: function (k, v) { d[k] = String(v); }, removeItem: function (k) { delete d[k]; } };
  }
  function browserStore() {
    try { var s = root.localStorage; s.setItem(KEY + '.probe', '1'); s.removeItem(KEY + '.probe'); return s; } catch (e) { return null; }
  }

  function sanitizeInitials(raw) {
    var s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
    if (!s) return '???';
    return BLOCKED.indexOf(s) >= 0 ? '???' : s;
  }
  function editKey(decisionId, option) { return decisionId + ':' + option; }

  function defaults() {
    return { version: 1, nextId: 1, settings: { sessionFights: 2, pin: '0909', coach: {} }, scores: [], stats: {} };
  }
  function valid(d) { return d && d.version === 1 && d.settings && Array.isArray(d.scores) && d.stats && typeof d.nextId === 'number'; }

  function createBooth(store) {
    store = store || browserStore() || memoryStore();
    var data;
    try { data = JSON.parse(store.getItem(KEY)); } catch (e) { data = null; }
    if (!valid(data)) data = defaults();
    function save() { try { store.setItem(KEY, JSON.stringify(data)); } catch (e) { /* full or blocked: keep playing */ } }

    function cmp(a, b) { return a.runs - b.runs || a.time - b.time || a.id - b.id; }
    // Scores only compete with sessions of the same length.
    function board(fights) {
      return data.scores.filter(function (s) { return s.fights === fights; }).sort(cmp).slice(0, TOP);
    }
    // 1-based place this result would take, or 0 when it would not make the top 10.
    function rankFor(runs, time, fights) {
      var list = board(fights), place = 1;
      for (var i = 0; i < list.length; i++) if (cmp(list[i], { runs: runs, time: time, id: Infinity }) < 0) place++;
      return place <= TOP ? place : 0;
    }
    function addScore(initials, runs, time, fights) {
      var s = { id: data.nextId++, initials: sanitizeInitials(initials), runs: runs, time: Math.round(time * 10) / 10, fights: fights };
      data.scores.push(s);
      // keep storage small: drop anything that can no longer reach any board
      var keep = {};
      [1, 2, 3].forEach(function (n) { board(n).forEach(function (x) { keep[x.id] = true; }); });
      data.scores = data.scores.filter(function (x) { return keep[x.id]; });
      save();
      var list = board(fights);
      for (var i = 0; i < list.length; i++) if (list[i].id === s.id) return { id: s.id, rank: i + 1 };
      return { id: s.id, rank: 0 };
    }

    // Booth stats, per fight: plays, fixes found on the first run, and which edit fixed it.
    function recordFight(fightId, runs, key) {
      var st = data.stats[fightId] || (data.stats[fightId] = { plays: 0, firstRun: 0, edits: {} });
      st.plays++; if (runs === 1) st.firstRun++;
      if (key) st.edits[key] = (st.edits[key] || 0) + 1;
      save();
      return firstRun(fightId);
    }
    function firstRun(fightId) {
      var st = data.stats[fightId];
      if (!st || !st.plays) return { plays: 0, pct: 0 };
      return { plays: st.plays, pct: Math.round(100 * st.firstRun / st.plays) };
    }

    // Coach's call: unset means the first winning edit; null means the operator cleared it.
    function coachPick(fightId, wins) {
      var c = data.settings.coach[fightId];
      if (c === undefined) return wins && wins.length ? editKey(wins[0].decision, wins[0].option) : null;
      return c;
    }
    function setCoachPick(fightId, key) { data.settings.coach[fightId] = key; save(); }
    function sessionFights() { return data.settings.sessionFights; }
    function setSessionFights(n) { data.settings.sessionFights = Math.max(1, Math.min(3, n | 0)); save(); }
    function checkPin(pin) { return String(pin) === String(data.settings.pin); }
    function clearBoard() { data.scores = []; save(); }
    function clearStats() { data.stats = {}; save(); }

    return { board: board, rankFor: rankFor, addScore: addScore, recordFight: recordFight, firstRun: firstRun,
      coachPick: coachPick, setCoachPick: setCoachPick, sessionFights: sessionFights, setSessionFights: setSessionFights,
      checkPin: checkPin, clearBoard: clearBoard, clearStats: clearStats, TOP: TOP };
  }

  var api = { createBooth: createBooth, memoryStore: memoryStore, sanitizeInitials: sanitizeInitials, editKey: editKey, KEY: KEY };
  BP.booth = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
