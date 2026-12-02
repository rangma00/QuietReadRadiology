/* QuietRead: the interface. Plain DOM rendering, no build step.
 * Layout rule: the window is a fixed frame. Nothing scrolls except inside a pane.
 */
(function () {
  const QR = window.QR;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clock = (min) => { const t = 13 * 60 + Math.round(min); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
  const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n % 100 > 10 && n % 100 < 14) ? 0 : n % 10]);
  const EXAMS0 = JSON.stringify(QR.exams); // the afternoon's starting point, restored on "Start again"
  const CRIT0 = JSON.stringify(QR.criticalLog);
  const START = -300, END = 180;           // the shift on screen: 08:00 to 16:00, in minutes after 13:00
  const SEED_CALLS = 11;                   // the demo opens mid-afternoon, so no pane starts empty
  // Minutes of the radiologist's time each question would have taken. About one minute: in a 2024 study, assistants
  // spent 41 minutes on some 44 incoming calls per shift. A one-click confirmation is taken as a quarter of a minute.
  const MIN_FULL = 1, MIN_CLICK = 0.25;

  const S = {
    view: 'live',
    now: START,        // minutes after 13:00; the shift starts at 08:00
    next: 0,           // index of the next scripted question
    calls: [],         // everything the coordinator has handled, oldest first
    notes: [],         // short tasks logged for the radiologist (image checks, corrections, visits)
    quietSince: 0,
    longestQuiet: 0,
    playing: null,
    speak: false,
    seq: 0,
    as: 'all',         // whose screen this is: 'all' for the whole reading room, or one radiologist's name
    predict: false,    // stay one step ahead: answer before they call
    ahead: [],         // foreseen questions and what was done about them (see journey.js)
    asks: {},          // patient -> recent askers, for the worry signal
    signals: [],       // scans moved up because several teams asked
    typed: '',         // what is in the "ask the coordinator" box
    bucket: 0,         // which group of sample questions is showing
    doc: 'contrast',   // which document is open on the knowledge base tab
    qgroup: -1,        // which group is open on the Radiologists' questions tab; -1 shows all
    brief: null,       // accession of the exam open on the Chart tab
    crit: {},          // critical results being communicated: accession -> { stage, at }
  };

  const LABEL = {
    answered: 'Answered', declined: 'Not shared', confirm: 'Answered from policy, awaiting your confirmation',
    confirmed: 'Answered from policy, radiologist confirmed', held: 'Handed to the radiologist',
    approved: 'Radiologist replied', callback: 'Radiologist will call back', headed: 'Answered ahead',
    through: 'Put through', taken: 'Put through, call taken',
  };
  const ZONE = { green: 'Green: answered in full', yellow: 'Yellow: radiologist confirms', red: 'Red: needs the radiologist' };
  const tag = (cls, text) => `<span class="tag ${cls}"><i></i>${esc(text)}</span>`;
  const PHONE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h2.6l1.2 3-1.6 1.2a8 8 0 003.6 3.6l1.2-1.6 3 1.2v2.6c0 .6-.5 1-1 1A10.5 10.5 0 012.5 3.5c0-.5.4-1 1-1z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  const MIC = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.5" y="1.5" width="5" height="8" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3 7.5a5 5 0 0010 0M8 12.5v2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;

  /* ---------------- The afternoon ---------------- */

  /* At the start, look at every open order and deal with the questions it will raise. */
  function sweep() {
    S.ahead = S.predict ? QR.foresee().map((it, i) => Object.assign({ id: 'a' + i, status: it.outcome === 'sent' ? 'sent' : 'decide', draft0: it.draft, owner: QR.brain.owner(it.patient) }, it)) : [];
  }
  /* Whose screen this is. Everything that counts or lists questions goes through mine(). */
  const mine = (x) => S.as === 'all' || x.owner === S.as;
  const forWho = (o) => (S.as === 'all' && o ? ` · for ${esc(o)}` : '');

  function stop() { clearInterval(S.playing); S.playing = null; }
  function restart() {
    stop();
    Object.assign(S, { now: START, next: 0, calls: [], notes: [], quietSince: START, longestQuiet: 0, seq: 0, asks: {}, signals: [] });
    QR.exams = JSON.parse(EXAMS0);
    QR.criticalLog = JSON.parse(CRIT0);
    S.crit = {};
    sweep();
    const speak = S.speak;
    S.speak = false;
    // The morning has already happened: its calls are on the record and the radiologist cleared them between cases.
    for (let i = 0; i < MORNING.length; i++) {
      const e = nextCall();
      if (e.status === 'through') e.status = 'taken';
      else if (e.status === 'confirm') e.status = 'confirmed';
      else if (e.status === 'held') { e.status = 'approved'; e.finalReply = (e.draft && e.draft.text ? e.draft.text : '') + 'Reviewed and answered.'; e.source = 'Radiologist, approved at ' + clock(e.at + 20); }
    }
    for (const n of S.notes) n.done = true;
    // The demo opens mid-afternoon. With answers sent ahead, it opens at the first afternoon question so the early decisions can be made first.
    for (let i = 0; i < (S.predict ? 1 : SEED_CALLS); i++) { const e = nextCall(); if (e && e.status === 'through') e.status = 'taken'; }
    S.speak = speak;
  }

  /* The worry signal: several different teams ask about one patient, and none of them says "urgent".
   * It counts teams, not calls, so asking twice does not move a scan. */
  const WORRY = { teams: 3, windowMin: 30 };
  function listen(entry) {
    const exam = QR.brain.findExam(entry.text);
    if (!exam || entry.role !== 'staff') return;
    const asks = (S.asks[exam.patient] = (S.asks[exam.patient] || []).filter((a) => entry.at - a.at <= WORRY.windowMin));
    if (!asks.some((a) => a.team === entry.caller)) asks.push({ at: entry.at, team: entry.caller });
    if (asks.length >= WORRY.teams && exam.status === 'queued' && exam.queuePos > 1 && !S.signals.some((s) => s.patient === exam.patient)) {
      S.signals.push({ id: 's' + (S.signals.length + 1), at: entry.at, patient: exam.patient, exam: exam.exam, owner: exam.reader || QR.duty,
        teams: asks.map((a) => a.team), span: entry.at - asks[0].at, from: exam.queuePos, seen: false });
      exam.queuePos = 1; exam.waitMin = 5;
    }
  }

  function receive(call) {
    S.now = Math.max(S.now, call.at);
    const early = S.predict && call.heads ? S.ahead.find((a) => a.key === call.heads) : null;

    // The answer already went out, so this question is never asked. It is logged to show what was avoided.
    if (early && early.status !== 'decide') {
      const entry = { id: ++S.seq, at: call.at, via: call.via, caller: call.caller, role: call.role, text: call.text, owner: QR.brain.owner(call.text), kind: 'headed', status: 'headed',
        label: 'Answered ahead', reply: early.status === 'sent' ? early.message : early.finalReply, source: 'Sent before anyone asked' };
      S.calls.push(entry);
      return entry;
    }

    const r = QR.brain.handle(call);
    const entry = Object.assign({ id: ++S.seq, at: call.at, via: call.via, caller: call.caller, role: call.role, text: call.text, status: r.kind, owner: QR.brain.owner(call.text) }, r);
    // The radiologist was asked early but has not decided yet: this question joins that pending decision.
    if (early && (r.kind === 'held' || r.kind === 'confirm')) {
      entry.aheadId = early.id;
      entry.status = 'held';
      entry.reply = 'The radiologist already has this question. You will get the answer as soon as they have decided.';
    }
    // A critical result the radiologist asked to have paged or documented.
    if (r.crit) {
      const done = r.crit.stage === 'done', e = QR.exams.find((q) => q.acc === r.crit.acc);
      S.crit[r.crit.acc] = { stage: r.crit.stage, at: clock(S.now) };
      entry.reply = entry.reply.replace('{time}', clock(S.now));
      if (done) QR.criticalLog.push({ patient: e.patient, text: `${e.reader} spoke to ${e.orderedBy} at ${clock(S.now)}. The result was read back.` });
    }
    if (r.note) S.notes.push(Object.assign({ id: 'n' + entry.id, at: call.at, from: call.caller, done: false, owner: entry.owner }, r.note));
    if (r.kind === 'through') {
      S.longestQuiet = Math.max(S.longestQuiet, call.at - S.quietSince);
      S.quietSince = call.at;
    }
    S.calls.push(entry);
    listen(entry);
    if (S.speak && window.speechSynthesis) { window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance(entry.reply)); }
    return entry;
  }

  /* One shift of eight hours. The morning is the 25 callers a radiologist wrote out for us, in their order (the first rings twice).
   * The afternoon is the scripted run that the demo plays live. */
  const MORNING = (QR.samples.find((g) => g.story) || { items: [] }).items.map((it, i) => (
    { at: START + 10 + i * 11, via: 'phone', caller: it[0], role: it[1], text: it[2], heads: i < 2 ? 'Peter Larsen|time' : undefined }));
  const DAY = MORNING.concat(QR.script);
  const script = () => DAY;

  function nextCall() {
    const c = script()[S.next];
    if (!c) { stop(); return null; }
    S.next++;
    return receive(c);
  }

  const pending = () => S.calls.filter((c) => c.status === 'held' && !c.aheadId && mine(c));
  const toConfirm = () => S.calls.filter((c) => c.status === 'confirm' && mine(c));
  const earlyPending = () => S.ahead.filter((a) => a.status === 'decide' && mine(a));
  const urgentLive = () => S.calls.filter((c) => c.status === 'through' && mine(c));
  const freshSignals = () => S.signals.filter((s) => !s.seen && mine(s));
  const openNotes = () => S.notes.filter((n) => !n.done && mine(n));
  // Interruptions as this screen's radiologist felt them: the times an urgent call was put through.
  const breaks = () => S.calls.filter((c) => c.kind === 'through' && mine(c)).map((c) => c.at);
  const quietNow = () => S.now - Math.max(START, ...breaks());
  const longestQuiet = () => { const t = [START, ...breaks(), S.now]; return Math.max(...t.slice(1).map((x, i) => x - t[i])); };
  const needsCount = () => pending().length + toConfirm().length + earlyPending().length + urgentLive().length + freshSignals().length + openNotes().length;

  function stats() {
    const all = S.calls.filter(mine), real = all.filter((c) => c.status !== 'headed');
    const z = (zone) => real.filter((c) => c.zone === zone).length;
    const headed = all.length - real.length;
    const through = real.filter((c) => c.kind === 'through').length;
    const green = z('green'), yellow = z('yellow'), red = z('red');
    const byBucket = {};
    for (const c of real) byBucket[c.bucket] = (byBucket[c.bucket] || 0) + 1;
    return {
      n: real.length, headed, through, green, yellow, red, byBucket,
      handoffs: red - through,
      per10: (real.length / QR.exams.length) * 10,
      sentAhead: S.ahead.filter((a) => a.status === 'sent' && mine(a)).length,
      // green and answered-ahead save the whole call; yellow and non-urgent handoffs save all but the click
      minutes: (green + headed) * MIN_FULL + (yellow + (red - through)) * (MIN_FULL - MIN_CLICK),
      longest: longestQuiet(),
    };
  }

  /* ---------------- Live: status, conversation, quiet queue, timeline ---------------- */

  function ring(minutes, broken) {
    const r = 62, c = 2 * Math.PI * r, f = broken ? 0 : Math.min(1, minutes / 60);
    return `<svg class="ring ${broken ? 'broken' : ''}" viewBox="0 0 150 150" role="img" aria-label="${broken ? 'Interrupted by an urgent call' : minutes + ' minutes undisturbed'}">
      <circle cx="75" cy="75" r="${r}" class="ring-track"/>
      <circle cx="75" cy="75" r="${r}" class="ring-fill" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 75 75)"/>
      <text x="75" y="${broken ? 80 : 76}" text-anchor="middle" class="big">${broken ? 'Urgent' : minutes + ' min'}</text>
      <text x="75" y="96" text-anchor="middle" class="cap">${broken ? '' : 'reading undisturbed'}</text>
    </svg>`;
  }

  const dotClass = (c) => (c.status === 'headed' ? 'headed' : c.zone === 'yellow' || c.status === 'held' ? 'held' : c.status === 'declined' ? 'declined' : 'answered');

  function timeline() {
    const W = 1000, H = 74, L = 8, R = 8, base = 30, span = END - START;
    const x = (m) => L + (Math.min(Math.max(m - START, 0), span) / span) * (W - L - R);
    let g = `<line x1="${L}" x2="${W - R}" y1="${base}" y2="${base}" class="tl-base"/>`;
    for (let m = START; m < END; m += 60) g += `<line x1="${x(m)}" x2="${x(m)}" y1="${base - 4}" y2="${base + 4}" class="tl-tick"/><text x="${x(m) + 4}" y="${H - 4}" class="tl-label">${clock(m)}</text>`;
    if (S.calls.length) g += `<line x1="${x(S.now)}" x2="${x(S.now)}" y1="4" y2="${H - 16}" class="tl-now"/>`;
    for (const c of S.calls.filter(mine)) {
      const tip = `${clock(c.at)} · ${esc(c.caller)} · ${LABEL[c.status]}`;
      if (c.kind === 'through') g += `<g class="tl-spike" data-tip="${tip}"><line x1="${x(c.at)}" x2="${x(c.at)}" y1="${base}" y2="9"/><circle cx="${x(c.at)}" cy="8" r="5.5"/></g>`;
      else g += `<circle cx="${x(c.at)}" cy="${base + 15}" r="5.5" class="tl-dot ${dotClass(c)}" data-tip="${tip}"/>`;
    }
    for (const s of S.signals.filter(mine)) {
      const cx = x(s.at);
      g += `<path d="M${cx} ${base - 8}L${cx + 8} ${base}L${cx} ${base + 8}L${cx - 8} ${base}Z" class="tl-signal" data-tip="${clock(s.at)} · ${s.teams.length} teams asked about ${esc(s.patient)} · scan moved up"/>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Timeline of the shift">${g}</svg>`;
  }

  /* One short line under each reply: the zone and where the answer came from. */
  function footer(c) {
    const word = c.kind === 'through' ? 'Red: put through'
      : c.status === 'confirm' ? 'Yellow: waiting for your click'
      : c.status === 'confirmed' ? 'Yellow: confirmed by the radiologist'
      : c.status === 'held' ? 'Red: in the quiet queue'
      : c.status === 'approved' ? 'Answered by the radiologist'
      : c.status === 'callback' ? 'The radiologist will call back'
      : c.status === 'declined' ? 'Not shared'
      : c.zone === 'yellow' ? 'Yellow: logged for the radiologist' : 'Green';
    const dot = c.kind === 'through' || c.status === 'held' ? 'red' : c.zone === 'yellow' ? 'yellow' : c.status === 'declined' ? 'grey' : 'green';
    const routed = c.owner && (c.kind === 'through' || c.zone !== 'green' || ['confirm', 'confirmed', 'held', 'approved', 'callback'].includes(c.status)) ? ` · to ${esc(c.owner)}` : '';
    return `<small class="foot"><i class="dot ${dot}"></i>${word}${routed}${c.source && c.kind !== 'through' ? ' · ' + esc(c.source) : ''}</small>`;
  }

  /* The exact text an answer came from, folded under the reply. Looked up from the source line, e.g. "Contrast policy: Kidney function". */
  const SOURCES = {};
  for (const d of Object.values(QR.kb)) for (const s of Object.values(d.sections)) SOURCES[`${d.title}: ${s.title}`] = { text: s.text, ref: s.ref || d.ref || '' };
  function sourceText(c) {
    const s = c.kind !== 'through' && SOURCES[c.source];
    return s ? `<details class="src"><summary>Source text</summary><b>${esc(c.source)}</b><span>${esc(s.text)}</span>${s.ref ? `<em>Sample wording for this demo. Modeled on: ${esc(s.ref)}. A department loads its own document.</em>` : '<em>Sample wording for this demo. A department loads its own document.</em>'}</details>` : '';
  }

  function turn(c) {
    if (c.status === 'headed') {
      return `<div class="turn"><p class="avoided"><b>${clock(c.at)} · never asked.</b> ${esc(c.caller)} already had the answer.</p></div>`;
    }
    const cls = c.kind === 'through' ? 'through' : c.zone === 'yellow' || c.status === 'held' ? 'held' : '';
    return `<div class="turn">
      <div class="bubble them"><small>${esc(c.caller)} · ${clock(c.at)} · ${c.via || 'chat'}</small>${esc(c.text)}</div>
      <div class="bubble us ${cls}">${esc(c.finalReply || c.reply)}${footer(c)}${sourceText(c)}</div>
    </div>`;
  }

  /* What the record says, folded away until wanted. */
  function record(basis) {
    if (!basis || !basis.length) return '<p class="norecord">Nothing on record answers this.</p>';
    return `<details class="record"><summary>What the record says</summary>${basis.map((b) => `<b>${esc(b.label)}</b><span>${esc(b.text)}</span>`).join('')}</details>`;
  }
  const noteCard = (n) => `
      <div class="card note ${n.priority ? 'priority' : ''}"><p class="kicker">${esc(n.type)}${forWho(n.owner)}</p>
        <h3>${esc(n.title)}</h3><p>${esc(n.detail)}</p>
        <div class="row"><button class="btn small ${n.priority ? 'primary' : ''}" data-act="note-done" data-id="${n.id}">${n.priority ? 'Checked' : 'Done'}</button></div></div>`;

  function queueCards() {
    const cards = [];
    for (const c of urgentLive()) cards.push(`
      <div class="card urgent"><p class="kicker">Red · put through${forWho(c.owner)}</p>
        <h3>${esc(c.summary)}</h3>
        <div class="row"><button class="btn danger small" data-act="take" data-id="${c.id}">Take the call</button></div></div>`);
    for (const n of openNotes().filter((x) => x.priority)) cards.push(noteCard(n));
    for (const s of freshSignals()) cards.push(`
      <div class="card worry"><p class="kicker">Worry signal${forWho(s.owner)}</p>
        <h3>${s.teams.length} teams asked about ${esc(s.patient)} in ${s.span} minutes</h3>
        <p>Nobody said urgent. The ${esc(s.exam)} moved from ${ordinal(s.from)} to 1st in your list.</p>
        <div class="row"><button class="btn small" data-act="seen" data-id="${s.id}">Got it</button></div></div>`);
    for (const a of earlyPending()) cards.push(`
      <div class="card draft early"><p class="kicker">Before anyone asks${forWho(a.owner)}</p>
        <h3>${esc(a.question)}</h3><p>${esc(a.patient)}, ${esc(a.exam)}</p>
        ${record(a.basis)}
        <textarea id="reply-${a.id}" aria-label="Your decision">${esc(a.draft)}</textarea>
        <div class="row"><button class="btn primary small" data-act="decide" data-id="${a.id}">Approve and send</button></div></div>`);
    for (const c of toConfirm()) cards.push(`
      <div class="card confirm"><p class="kicker">Yellow · confirm${forWho(c.owner)}</p>
        <h3>${esc(c.text)}</h3><p>${esc(c.caller)} was given the policy answer.</p>
        ${record([{ label: c.source, text: c.policy }])}
        <div class="row"><button class="btn primary small" data-act="confirm" data-id="${c.id}">Confirm</button><button class="btn small" data-act="change" data-id="${c.id}">Change</button></div></div>`);
    for (const c of pending()) cards.push(`
      <div class="card draft"><p class="kicker">${c.zone === 'red' ? 'Red · not urgent' : 'Yellow · your answer'}${forWho(c.owner)}</p>
        <h3>${esc(c.text)}</h3><p>${esc(c.caller)}</p>
        ${record(c.draft.basis)}
        <textarea id="reply-${c.id}" aria-label="Your reply" placeholder="Write your reply…">${esc(c.draft.text)}</textarea>
        <div class="row"><button class="btn primary small" data-act="approve" data-id="${c.id}">Send</button><button class="btn small" data-act="callback" data-id="${c.id}">I’ll call back</button></div></div>`);
    for (const n of openNotes().filter((x) => !x.priority)) cards.push(noteCard(n));
    return cards.length ? cards.join('') : `<div class="empty"><b>Nothing waiting${S.as === 'all' ? '' : ' for ' + esc(S.as)}.</b>Keep reading.</div>`;
  }

  /* The main screen: one status line, the conversation, and the quiet queue. */
  function viewLive() {
    const st = stats(), urgent = urgentLive().length > 0, left = script().length - S.next;
    return `
    <div class="live">
      <div class="statusbar">
        <div class="state ${urgent ? 'broken' : ''}"><i></i>${urgent ? 'Interrupted by an urgent call' : `Reading undisturbed for <b>${quietNow()} min</b>`}</div>
        <div class="counts">
          <span data-tip="${ZONE.green}"><i class="dot green"></i><b>${st.green}</b> green</span>
          <span data-tip="${ZONE.yellow}"><i class="dot yellow"></i><b>${st.yellow}</b> yellow</span>
          <span data-tip="${ZONE.red}"><i class="dot red"></i><b>${st.red}</b> red</span>
          <span class="gap"><b>${st.through}</b> ${st.through === 1 ? 'interruption' : 'interruptions'}</span>
          <span><b>${Math.round(st.minutes)}</b> min saved</span>
          ${S.predict ? `<span><b>${st.headed}</b> never asked</span>` : ''}
        </div>
        <div class="actions">
          <label class="switch"><input type="checkbox" data-change="predict" ${S.predict ? 'checked' : ''}><span>Stay one step ahead</span></label>
          <button class="btn small" data-act="reset">Start again</button>
          <button class="btn small" data-act="guide">Guide</button>
          <button class="btn primary small" data-act="next" ${left ? '' : 'disabled'}>${left ? `Next question (${left})` : 'No more questions'}</button>
        </div>
      </div>

      <section class="pane">
        <header class="pane-head"><h2>Coordinator</h2><span>${S.as === 'all' ? 'The last eight hours of questions by phone and chat, and what QuietRead said' : 'Questions that would have reached ' + esc(S.as) + ', and what QuietRead said'}. It is ${clock(S.now)}.</span></header>
        <div class="pane-body" id="feed">
          <div class="feed">
            ${S.predict ? `<div class="turn"><p class="avoided"><b>${clock(START)} · ${st.sentAhead} answers sent before anyone asked.</b> See “One step ahead”.</p></div>` : ''}
            ${S.calls.filter(mine).map(turn).join('') || '<p class="norecord">No questions for this radiologist yet in this shift.</p>'}
          </div>
        </div>
        <div class="composer">
          <select data-change="sample" aria-label="Try a question">
            <option value="">Try one of ${QR.samples.reduce((n, g) => n + g.items.length, 0)} questions…</option>
            ${QR.samples.map((g, b) => `<optgroup label="${esc(g.bucket)}">${g.items.map((it, i) => `<option value="${b}|${i}">${esc(it[2])}</option>`).join('')}</optgroup>`).join('')}
          </select>
          <input id="try-text" type="text" value="${esc(S.typed)}" placeholder="or type your own" aria-label="Your question">
          ${Recognition ? `<button class="btn" data-act="mic" title="Speak your question" aria-label="Speak your question">${MIC}</button>` : ''}
          <button class="btn" data-act="try">Ask</button>
        </div>
      </section>

      <section class="pane needs">
        <header class="pane-head"><h2>Quiet queue</h2><span>${S.as === 'all' ? 'Every radiologist’s items. Each sees only their own.' : esc(S.as) + '’s own items, cleared between cases'}</span></header>
        <div class="pane-body">${queueCards()}</div>
      </section>
    </div>`;
  }

  /* ---------------- One step ahead: the order's journey in five columns ---------------- */

  function viewAhead() {
    const items = S.predict ? S.ahead : QR.foresee().map((it, i) => Object.assign({ id: 'p' + i, status: 'off' }, it));
    const sent = items.filter((a) => a.outcome === 'sent').length;
    const done = (a) => a.status === 'off' ? tag('', a.outcome === 'sent' ? 'Would be sent to ' + a.to : 'Would go to the radiologist early')
      : a.status === 'sent' ? tag('answered', 'Sent to ' + a.to)
      : a.status === 'decide' ? tag('held', 'With the radiologist')
      : tag('answered', 'Decided, sent to ' + a.to);
    return `
    <div class="page">
      <div class="page-head">
        <h1>One step ahead</h1>
        <p>Answered before anyone asks. Every order passes through the same stages, and each stage raises the same questions. Where the record holds the answer, QuietRead sends it to the person who would have called. Where judgement is needed, it asks the radiologist early.</p>
        <label class="switch"><input type="checkbox" data-change="predict" ${S.predict ? 'checked' : ''}><span>Stay one step ahead<small>${S.predict ? 'On' : 'Off: showing what it would do'}</small></span></label>
        <div class="minis">
          <div class="mini"><b>${QR.exams.length}</b><span>open orders</span></div>
          <div class="mini"><b>${items.length}</b><span>questions foreseen</span></div>
          <div class="mini"><b>${sent}</b><span>answered from records</span></div>
          <div class="mini"><b>${items.length - sent}</b><span>to the radiologist early</span></div>
        </div>
      </div>
      <div class="kan">${QR.stages.map((stage, n) => `
        <section class="pane">
          <header class="pane-head"><h2><i>${n + 1}</i>${esc(stage.label)}</h2><span>${esc(stage.asks)}</span></header>
          <div class="pane-body">${QR.exams.filter((e) => e.status === stage.id).map((e) => {
            const mine = items.filter((a) => a.patient === e.patient && a.exam === e.exam);
            return `<div class="order"><h3>${esc(e.patient)}</h3><span>${esc(e.exam)} · ${esc(e.when)}</span>
              <ul>${mine.map((a) => { const text = a.status === 'decided' ? a.finalReply : a.outcome === 'sent' ? a.message : 'Needs judgement. The record is laid out for the radiologist with a reply prepared.';
                return `<li data-tip="${esc(a.asker)} would ask"><b>${esc(a.question)}</b><p title="${esc(text)}">${esc(text)}</p>${done(a)}</li>`; }).join('')}</ul></div>`;
          }).join('') || '<p class="muted">No orders at this stage.</p>'}</div>
        </section>`).join('')}
      </div>
    </div>`;
  }

  /* ---------------- Today: the shift so far ---------------- */

  function bars(rows) {
    const max = Math.max(1, ...rows.map((r) => r[1]));
    return `<div class="bars">${rows.map(([label, v, cls]) => `<div class="bar" data-tip="${esc(label)}: ${v}"><span>${esc(label)}</span><div><i class="${cls || ''}" style="width:${(v / max) * 100}%"></i></div><b>${v}</b></div>`).join('')}</div>`;
  }

  function viewReport() {
    const st = stats();
    return `
    <div class="report">
      <div class="page-head"><h1>The shift so far${S.as === 'all' ? '' : ': ' + esc(S.as)}</h1><p>${S.as === 'all' ? 'The whole reading room. ' : 'One radiologist’s own shift. '}Without a coordinator, every one of these questions reaches the radiologist in the middle of a read. ${st.per10.toFixed(1)} questions for every 10 orders. It is ${clock(S.now)}, and the shift began at ${clock(START)}. <a href="#live">See each question on the Live tab.</a></p></div>
      <div class="tiles">
        <div class="tile"><span>Interruptions without QuietRead</span><b>${st.n + st.headed}</b><small>one per question</small></div>
        <div class="tile key"><span>Interruptions with QuietRead</span><b>${st.through}</b><small>urgent only</small></div>
        <div class="tile key"><span>Estimated minutes saved</span><b>${Math.round(st.minutes)}</b><small>${MIN_FULL} min a question, ${MIN_CLICK} for one click</small></div>
        <div class="tile ${S.predict ? 'key' : ''}"><span>Never needed asking</span><b>${st.headed}</b><small>${S.predict ? 'answered before anyone asked' : 'switch on “Stay one step ahead”'}</small></div>
      </div>
      <section class="pane strip">
        <h2>The shift<small>spikes interrupt</small></h2>
        ${timeline()}
        <div class="legend">${tag('through', 'Put through')}${tag('answered', 'Green')}${tag('held', 'Yellow or handed over')}${tag('headed', 'Never asked')}</div>
      </section>
      <div class="two-panes">
        <section class="pane">
          <header class="pane-head"><h2>How they were routed</h2></header>
          <div class="pane-body">${bars([
            ['Green: answered in full', st.green, 'g'],
            ['Yellow: radiologist confirms', st.yellow, 'y'],
            ['Red, not urgent: quiet queue', st.handoffs, 'r'],
            ['Red, urgent: put through', st.through, 'r'],
            ['Never asked: answered ahead', st.headed, 'b'],
          ])}</div>
        </section>
        <section class="pane">
          <header class="pane-head"><h2>What they were about</h2></header>
          <div class="pane-body">${bars(BUCKETS.map((b) => [b, st.byBucket[b] || 0]))}
            <p class="foot">One minute per question is an estimate from a 2024 study of reading room assistants. <a href="https://pubmed.ncbi.nlm.nih.gov/38428253/" target="_blank" rel="noopener">Source</a>. This shift is scripted and fictional.</p></div>
        </section>
      </div>
    </div>`;
  }

  // What questions are about. The last sample group is one radiologist's afternoon retold, which cuts across these.
  const BUCKETS = QR.samples.filter((g) => !g.story).map((g) => g.bucket).concat('Radiation dose');

  /* ---------------- Every question the radiologists gave us ---------------- */

  // Where each question ends up, worked out once by asking the coordinator without recording anything.
  let questionMap = null;
  function questions() {
    if (questionMap) return questionMap;
    questionMap = QR.samples.map((g, b) => g.items.map((it, i) => {
      const r = QR.brain.handle({ at: S.now, via: 'chat', caller: it[0], role: it[1], text: it[2] });
      const exam = QR.brain.findExam(it[2]);
      const quiet = r.kind === 'held' || r.kind === 'confirm' || r.zone === 'yellow';
      return {
        b, i, who: it[0], text: it[2], label: r.label,
        zone: r.kind === 'through' ? 'red' : r.zone || (r.kind === 'held' ? 'red' : 'green'),
        where: r.kind === 'through' ? 'Put straight through' : r.kind === 'held' && r.zone === 'red' ? 'Top of the radiologist’s list' : quiet ? 'Quiet queue' : r.kind === 'declined' ? 'Declined, with the reason' : 'Answered in the conversation',
        chart: g.bucket === 'Radiologist, while reporting' && exam && QR.charts[exam.acc] ? exam.acc : null,
      };
    }));
    return questionMap;
  }

  function viewQuestions() {
    const all = questions(), flat = all.flat();
    const count = (list, z) => list.filter((q) => q.zone === z).length;
    const shown = S.qgroup < 0 ? all.map((list, b) => [b, list]) : [[S.qgroup, all[S.qgroup]]];
    const row = (q) => `
      <div class="qrow">
        <button class="qmain" data-act="goto" data-id="${q.b}|${q.i}" title="Ask this on the Live screen">
          <i class="dot ${q.zone}"></i>
          <span class="qtext">${esc(q.text)}<small>${esc(q.who)} · ${esc(q.label)}</small></span>
          <em>${q.where}</em>
        </button>
        ${q.chart ? `<button class="qside" data-act="goto-brief" data-id="${q.chart}" title="Open this patient’s chart summary">Chart</button>` : ''}
      </div>`;
    return `
    <div class="kb">
      <section class="pane">
        <header class="pane-head"><h2>What the demo was built from</h2></header>
        <div class="pane-body doclist">
          <button class="${S.qgroup < 0 ? 'on' : ''}" data-act="qgroup" data-id="-1">All questions<small>${flat.length} questions</small></button>
          ${QR.samples.map((g, b) => `<button class="${S.qgroup === b ? 'on' : ''}" data-act="qgroup" data-id="${b}">${esc(g.bucket)}<small>${g.items.length} questions</small></button>`).join('')}
          <p class="foot"><i class="dot green"></i> ${count(flat, 'green')} answered in full &nbsp; <i class="dot yellow"></i> ${count(flat, 'yellow')} for the radiologist to confirm &nbsp; <i class="dot red"></i> ${count(flat, 'red')} for the radiologist in person</p>
        </div>
      </section>
      <section class="pane">
        <header class="pane-head"><h2>${S.qgroup < 0 ? 'Every question the radiologists gave us' : esc(QR.samples[S.qgroup].bucket)}</h2><span>The data behind the demo. Click a question to see it handled on the Live screen.</span></header>
        <div class="pane-body qlist">
          ${shown.map(([b, list]) => `${S.qgroup < 0 ? `<h3>${esc(QR.samples[b].bucket)}</h3>` : ''}${list.map(row).join('')}`).join('')}
        </div>
      </section>
    </div>`;
  }

  /* ---------------- Knowledge base ---------------- */

  function viewKb() {
    const mock = {
      worklist: { title: 'Worklist (mock)', head: ['Patient', 'MRN', 'Accession', 'Procedure', 'Location', 'Priority', 'Status'],
        rows: QR.exams.map((e) => [e.patient, e.mrn, e.acc, e.proc, e.loc, e.priority, e.status === 'queued' ? 'Waiting, number ' + e.queuePos + ' for ' + e.reader : e.status === 'signed' ? 'Signed ' + e.signedAt + ', ' + e.signedBy : e.status === 'preliminary' ? 'Preliminary read' : e.status === 'scheduled' ? 'Scheduled ' + e.when : 'Ordered, not scheduled']) },
      schedule: { title: 'Call schedule (mock)', head: ['Service', 'Radiologist', 'Shift', 'Pager'], rows: QR.rota.map((r) => [r.area, r.who, r.shift, r.pager]) },
    };
    const doc = QR.kb[S.doc], table = mock[S.doc];
    return `
    <div class="kb">
      <section class="pane">
        <header class="pane-head"><h2>What it answers from</h2></header>
        <div class="pane-body doclist">
          ${Object.keys(QR.kb).map((k) => `<button class="${S.doc === k ? 'on' : ''}" data-act="doc" data-id="${k}">${esc(QR.kb[k].title)}<small>${Object.keys(QR.kb[k].sections).length} sections</small></button>`).join('')}
          ${Object.keys(mock).map((k) => `<button class="${S.doc === k ? 'on' : ''}" data-act="doc" data-id="${k}">${esc(mock[k].title)}<small>${mock[k].rows.length} rows</small></button>`).join('')}
          <p class="foot">Sample documents and mock data written for the demo. They are not clinical guidance. A real department loads its own, and the coordinator quotes only those.</p>
        </div>
      </section>
      <section class="pane">
        <header class="pane-head"><h2>${esc(doc ? doc.title : table.title)}</h2><span>${doc ? 'Quoted word for word in answers' : 'Stands in for the hospital’s systems'}</span></header>
        <div class="pane-body">
          ${doc ? `<dl class="doc">${Object.keys(doc.sections).map((k) => `<dt>${esc(doc.sections[k].title)}</dt><dd>${esc(doc.sections[k].text)}${doc.sections[k].ref || doc.ref ? `<small class="ref">Modeled on: ${esc(doc.sections[k].ref || doc.ref)}</small>` : ''}</dd>`).join('')}</dl>`
            : `<table class="grid"><thead><tr>${table.head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${table.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`}
        </div>
      </section>
    </div>`;
  }

  /* ---------------- Chart: what the radiologist would look up, already looked up ---------------- */

  const BRIEF = [
    ['surgery', 'Surgical notes'], ['radiation', 'Radiation therapy: date and region'], ['meds', 'Medications that can cause toxicity'], ['immune', 'Immune status'],
    ['devices', 'Lines, tubes and devices'], ['labs', 'Lab values: BNP, white count, tissue disease markers'], ['priors', 'Prior reports: same and overlapping regions'], ['micro', 'Microbiology: bacterial and fungal'],
  ];
  const TODAY = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

  function critBox(e) {
    const c = S.crit[e.acc];
    if (!c) return `<button class="btn small" data-act="crit" data-id="${e.acc}">Report a critical result</button>`;
    if (c.stage === 'paged') return `
      <div class="crit"><b>Paging ${esc(e.orderedBy)}</b><span>Sent at ${c.at} with the patient, the exam and your call-back number. You can keep reading.</span>
        <button class="btn primary small" data-act="crit-done" data-id="${e.acc}">They called back and read it back</button></div>`;
    return `
      <div class="crit done"><b>Communicated at ${c.at}</b>
        <p class="docline">Critical result communicated by telephone to ${esc(e.orderedBy)} on ${TODAY} at ${c.at}. Read-back confirmed.</p>
        <span>Added to the critical results log, and ready to paste into the report.</span></div>`;
  }

  function viewBrief() {
    // The exams being read come first, in reading order, then those still to be scanned.
    const rank = (x) => (x.status === 'queued' ? x.queuePos : x.status === 'preliminary' ? 50 : 100);
    const list = QR.exams.filter((x) => ['queued', 'preliminary', 'scheduled'].includes(x.status) && (S.as === 'all' || x.reader === S.as)).sort((a, b) => rank(a) - rank(b));
    if (!list.length) return `<div class="brief"><section class="pane"><header class="pane-head"><h2>Next on your list</h2><span>0 exams</span></header><div class="pane-body"><p class="norecord">Nothing is waiting on ${esc(S.as)}’s list.</p></div></section><section class="pane"></section></div>`;
    const e = list.find((x) => x.acc === S.brief) || list.find((x) => QR.charts[x.acc]) || list[0];
    const chart = QR.charts[e.acc] || {}, p = QR.protocols[e.acc];
    const flagged = BRIEF.reduce((n, [k]) => n + (chart[k] || []).filter((r) => r[3]).length, 0);
    const where = (x) => (x.status === 'queued' ? 'waiting, number ' + x.queuePos : x.status === 'preliminary' ? 'preliminary read' : x.when);
    return `
    <div class="brief">
      <section class="pane">
        <header class="pane-head"><h2>${S.as === 'all' ? 'Next on every list' : 'Next on your list'}</h2><span>${list.length} exams</span></header>
        <div class="pane-body doclist">${list.map((x) => `<button class="${x.acc === e.acc ? 'on' : ''}" data-act="pick" data-id="${x.acc}">${esc(x.patient)}<small>${esc(x.proc)} · ${esc(where(x))}</small></button>`).join('')}<p class="foot">Only your own next few exams are listed. In a department the chart follows the exam you have open in PACS, so there is no list to scroll.</p></div>
      </section>
      <section class="pane">
        <header class="pane-head"><h2>${esc(e.patient)}</h2><span>MRN ${e.mrn} · ${esc(e.proc)} · ${esc(e.acc)} · ${esc(e.priority)}</span></header>
        <div class="pane-body">
          <div class="brief-top">
            <p><b>Reason for the exam:</b> ${esc(e.indication)}. ${p ? `<b>Protocol:</b> ${esc(p.name)}.` : ''}
              ${flagged ? `<span class="flag">${flagged} ${flagged === 1 ? 'item' : 'items'} flagged for this exam</span>` : ''}</p>
            ${critBox(e)}
          </div>
          <div class="brief-grid">${BRIEF.map(([k, title]) => {
            const rows = chart[k] || [];
            return `<div class="group"><h3>${title}</h3>${rows.length
              ? `<ul>${rows.map((r) => `<li class="${r[3] ? 'hit' : ''}"><span>${esc(r[0])}</span><p>${esc(r[1])}${r[3] ? `<em>${esc(r[3])}</em>` : ''}<small>${esc(r[2])}</small></p></li>`).join('')}</ul>`
              : '<p class="none">Nothing on record.</p>'}</div>`;
          }).join('')}</div>
          <p class="foot">Gathered from the chart when the exam reaches your list, so you do not have to leave the images to look. In one study, 29% of a radiologist’s time went on interruptions they started themselves.
            <a href="https://pubmed.ncbi.nlm.nih.gov/35870962/" target="_blank" rel="noopener">Source</a>. The chart shown here is mock data.</p>
        </div>
      </section>
    </div>`;
  }

  /* ---------------- Safety rules ---------------- */

  function viewSafety() {
    const rules = [
      ['Red always reaches the radiologist', 'A reaction, a stroke or trauma call, or any urgent wording is put through at once, with who is calling, the patient and the question in one line.'],
      ['It never interprets images', 'It quotes signed reports and department documents word for word. It has no opinion of its own.'],
      ['It checks who is asking', 'Nobody unverified is told anything about a patient. Patients and families are pointed to the ordering clinician and the portal.'],
      ['Unsigned means unread-out', 'It will say a preliminary read exists, but it only reads out signed reports.'],
      ['Yellow needs one click', 'An answer from policy at the edge of a rule is marked as awaiting the radiologist’s confirmation, and the radiologist can change it.'],
      ['No record, no answer', 'A question the documents cannot answer is handed over with what the record says. It does not guess.'],
      ['Worry counts teams, not calls', 'A scan moves up when three different teams ask within half an hour. Asking repeatedly does not move it.'],
      ['Everything is logged', 'Each question, answer, source and confirmation is recorded, so a wrong answer can be found and corrected.'],
    ];
    return `
    <div class="page">
      <div class="page-head"><h1>Safety rules</h1><p>Green: answered in full from the record or a department document. Yellow: answered from policy and confirmed by the radiologist with one click. Red: the radiologist in person. In this prototype the sorting is done by fixed wording rules; a language model can replace the sorting while these rules stay in code.</p></div>
      <div class="rules">${rules.map(([t, d], i) => `<div class="rule"><i>RULE ${i + 1}</i><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
    </div>`;
  }

  /* ---------------- Research: published studies and what the time is worth ---------------- */

  // Each figure was checked against the paper's PubMed abstract, except where the note says otherwise.
  const EVIDENCE = [
    ['46 interruptions a night', 'for the radiology resident on call, about three an hour from 5 p.m. to 8 a.m.', 'Hagedorn et al. JACR 2024. Figures as reported by Radiology Business.', '38369047'],
    ['52% of the time', 'spent interpreting. The longest stretch without an interruption was 20 minutes.', 'Shah et al. Curr Probl Diagn Radiol 2022.', '35870962'],
    ['39 calls a day', 'to one neuroradiology reading room, 64 minutes in all. Technologists made 48% of them.', 'Sabat et al. BMJ Open Qual 2019.', '31637315'],
    ['50 messages a shift', 'interrupting the fellows in one reading room, by instant message alone.', 'Pierson et al. Clin Imaging 2024.', '38457905'],
    ['92% of calls', 'interrupted reporting. Nearly half asked for a scan request to be approved.', 'Watura et al. Curr Probl Diagn Radiol 2019.', '29506879'],
    ['71% fewer interruptions', 'when a person took the calls. Report turnaround fell from 75 to 44 minutes.', 'Levy, Freeman, Cho, Iyalomhe, Scanlon. JACR 2020.', '31843346'],
    ['101 minutes saved', 'net, in a 7-hour shift, by reading room assistants taking over non-reading tasks.', 'Velleman et al. Eur J Radiol 2024.', '38428253'],
    ['53% fewer requests', 'by phone or in person, once technologists could send requests through a queue instead.', 'RadConnect evaluation. J Imaging Inform Med 2025.', '38955962'],
    ['7 to 10 minutes sooner', 'for on-call reports once a reading room coordinator was employed.', 'Rao et al. JACR 2024.', '37777077'],
    ['35.6% lower risk of death', 'when nurses’ concern was measured from their charting on hospital wards. Not a radiology study.', 'Rossetti et al. Nature Medicine 2025.', '40175738'],
  ];
  const PRESETS = {
    oncall: { label: 'One radiologist on call overnight', perShift: 46, minutes: 1, shifts: 365 },
    neuro: { label: 'A daytime reading room, by phone', perShift: 39, minutes: 1.6, shifts: 250 },
    chat: { label: 'A reading room, by instant message', perShift: 50, minutes: 1.0, shifts: 250 },
  };
  const C = { preset: 'oncall', perShift: 46, minutes: 1, shifts: 365, share: 71, cost: 4 };

  function viewEvidence() {
    const handled = C.perShift * (C.share / 100), minShift = handled * C.minutes, hoursYear = (minShift * C.shifts) / 60;
    const field = (key, label, step, note) => `<label>${label}<input type="number" min="0" step="${step}" value="${C[key]}" data-calc="${key}"><small>${note}</small></label>`;
    return `
    <div class="evi">
      <section class="pane">
        <header class="pane-head"><h2>What studies of reading room interruptions found</h2><span>Each figure checked against the paper’s abstract</span></header>
        <div class="pane-body"><ul class="facts">${EVIDENCE.map(([n, what, who, pmid]) => `<li><b>${n}</b><p>${what}</p><a href="https://pubmed.ncbi.nlm.nih.gov/${pmid}/" target="_blank" rel="noopener">${who}</a></li>`).join('')}</ul></div>
      </section>
      <section class="pane">
        <header class="pane-head"><h2>What it is worth to you</h2><span>Change any number</span></header>
        <div class="pane-body calc">
          <div class="presets">${Object.keys(PRESETS).map((k) => `<button class="btn small ${C.preset === k ? 'primary' : ''}" data-act="preset" data-id="${k}">${PRESETS[k].label}</button>`).join('')}</div>
          <div class="fields">
            ${field('perShift', 'Questions per shift', 1, 'published')}
            ${field('minutes', 'Minutes each one takes', 0.1, C.preset === 'neuro' ? 'published' : 'estimated from a 2024 study')}
            ${field('share', 'Share handled without the radiologist (%)', 1, 'published, for a human assistant')}
            ${field('shifts', 'Shifts a year', 1, 'assumed')}
            ${field('cost', 'Cost of a radiologist minute ($)', 0.5, 'assumed')}
          </div>
          <div class="results">
            <div class="tile key"><span>Interruptions avoided per shift</span><b>${Math.round(handled)}</b><small>of ${Math.round(C.perShift)}</small></div>
            <div class="tile"><span>Reading time returned per shift</span><b>${Math.round(minShift)} min</b><small>${Math.round(handled)} × ${C.minutes} min</small></div>
            <div class="tile"><span>Returned per year</span><b>${Math.round(hoursYear).toLocaleString('en-US')} h</b><small>over ${Math.round(C.shifts)} shifts</small></div>
            <div class="tile"><span>Value of that time</span><b>$${Math.round(hoursYear * 60 * C.cost).toLocaleString('en-US')}</b><small>at $${C.cost} a minute</small></div>
          </div>
          <p class="foot">The 71% is what a human call-taker handled in a published study. Whether QuietRead matches it has not been measured. A radiologist who reviewed the question list guessed that about half could be answered in full, with most of the rest pre-sorted so they take 30 seconds and not 3 minutes.</p>
        </div>
      </section>
    </div>`;
  }

  const GUIDE = `
    <div class="guide-box" role="dialog" aria-modal="true" aria-label="Demo guide">
      <h2>Demo guide</h2>
      <ol>
        <li><b>Start on the Live tab.</b> It is 13:51, nearly six hours into the shift. 37 questions have come in since 08:00 and three reached the radiologist at once: a possible clot seen by a technologist, a contrast reaction and the stroke code.</li>
        <li><b>Clear the quiet queue.</b> Confirm the kidney-function answer with one click, and send the reply on the possible report error.</li>
        <li><b>Run one question from each bucket</b> from the “Try a question” list: results, ordering, contrast and MR safety, technologists, the radiologist’s own lookups, logistics. The morning’s 25 callers are one radiologist’s own account of a shift.</li>
        <li><b>Show the guardrails.</b> Ask for an unsigned report, ask as a patient, and send “Patient got hives after contrast”.</li>
        <li><b>Press N twice.</b> A third team asks about Robert Chen. Nobody said urgent, and his scan moves from 4th to 1st.</li>
        <li><b>Press P</b> for “Stay one step ahead”, decide the three early questions, press A, then open the Today tab: 46 questions become 36.</li>
      </ol>
      <p class="keys"><kbd>N</kbd> next question <kbd>A</kbd> play all <kbd>P</kbd> answer ahead on or off <kbd>R</kbd> start again <kbd>G</kbd> this guide <kbd>1</kbd> to <kbd>8</kbd> tabs</p>
      <button class="btn primary" data-act="guide">Close</button>
    </div>`;

  /* ---------------- Shell ---------------- */

  const VIEWS = { live: viewLive, questions: viewQuestions, brief: viewBrief, ahead: viewAhead, report: viewReport, kb: viewKb, evidence: viewEvidence, safety: viewSafety };
  const TABS = ['report', 'live', 'brief', 'ahead', 'kb', 'safety', 'questions', 'evidence'];

  function render() {
    const h = location.hash.replace(/^#/, '');
    S.view = VIEWS[h] ? h : 'report';   // with no tab chosen, the demo opens on the shift so far
    // Keep whatever has been typed into open boxes.
    document.querySelectorAll('textarea[id^="reply-"]').forEach((t) => {
      const c = S.calls.find((x) => 'reply-' + x.id === t.id);
      if (c && c.status === 'held') c.draft.text = t.value;
      const a = S.ahead.find((x) => 'reply-' + x.id === t.id);
      if (a && a.status === 'decide') a.draft = t.value;
    });
    const box = document.getElementById('try-text');
    if (box && typeof box.value === 'string') S.typed = box.value;

    document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.view === S.view));
    const n = needsCount(), badge = document.getElementById('nav-count');
    badge.textContent = n;
    badge.className = 'count' + (n ? '' : ' zero');
    document.getElementById('view').innerHTML = VIEWS[S.view]();
    const feed = document.getElementById('feed');
    if (feed) feed.scrollTop = feed.scrollHeight;   // newest exchange stays in view
  }

  function toast(text) {
    const t = document.getElementById('toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove('show'), 2400);
  }

  function put(text, who, role, via) {
    const e = receive({ at: S.now + 1, via: via || 'chat', caller: `${who} (you)`, role, text });
    toast(e.zone ? ZONE[e.zone] : LABEL[e.status]);
  }

  function ask(via) {
    const box = document.getElementById('try-text'), text = (box.value || '').trim();
    if (!text) { toast('Type a question first.'); return; }
    const who = 'Clinician', role = 'staff';
    box.value = '';
    S.typed = '';
    put(text, who, role, via);
  }

  function setPredict(on) {
    S.predict = on;
    restart();   // the shift starts again, so the two runs can be compared fairly
    render();
    toast(S.predict ? 'On. The shift starts again with answers sent ahead.' : 'Off. The shift starts again.');
  }

  function toggleGuide() {
    const g = document.getElementById('guide');
    const open = !g.innerHTML;
    g.innerHTML = open ? GUIDE : '';
    g.className = open ? 'show' : '';
  }

  /* Speak a question instead of typing it. Uses the browser's own speech recognition where it exists. */
  function listenMic() {
    if (!Recognition) { toast('This browser cannot listen. Type the question instead.'); return; }
    const rec = new Recognition();
    rec.lang = 'en-US';
    rec.interimResults = false;
    toast('Listening…');
    rec.onresult = (e) => {
      const box = document.getElementById('try-text');
      if (box) box.value = e.results[0][0].transcript;
      ask('phone');
      render();
    };
    rec.onerror = () => toast('I did not catch that. Try again, or type it.');
    rec.start();
  }

  const picker = document.getElementById('view-as');
  if (picker) picker.innerHTML = '<option value="all">Whole reading room</option>' + QR.rota.filter((r) => !/on call|safety/.test(r.area)).map((r) => `<option value="${esc(r.who)}">${esc(r.who)} · ${esc(r.area)}</option>`).join('');

  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act, c = S.calls.find((x) => x.id === +el.dataset.id);
    if (act === 'next') nextCall();
    else if (act === 'play') { if (S.playing) stop(); else S.playing = setInterval(() => { nextCall(); render(); }, 2000); }
    else if (act === 'reset') restart();
    else if (act === 'try') ask();
    else if (act === 'guide') { toggleGuide(); return; }
    else if (act === 'theme') { const d = document.documentElement, dark = d.dataset.theme !== 'dark'; d.dataset.theme = dark ? 'dark' : 'light'; el.textContent = dark ? 'Light' : 'Dark'; return; }
    else if (act === 'mic') { listenMic(); return; }
    else if (act === 'bucket') S.bucket = +el.dataset.id;
    else if (act === 'sample') { const it = QR.samples[S.bucket].items[+el.dataset.id]; put(it[2], it[0], it[1]); }
    else if (act === 'doc') S.doc = el.dataset.id;
    else if (act === 'pick') S.brief = el.dataset.id;
    else if (act === 'qgroup') S.qgroup = +el.dataset.id;
    else if (act === 'goto') { const [b, i] = el.dataset.id.split('|').map(Number), it = QR.samples[b].items[i]; put(it[2], it[0], it[1]); location.hash = 'live'; }
    else if (act === 'goto-brief') { S.brief = el.dataset.id; location.hash = 'brief'; }
    else if (act === 'crit') { S.crit[el.dataset.id] = { stage: 'paged', at: clock(S.now) }; toast('Paged. You can keep reading.'); }
    else if (act === 'crit-done') {
      const e = QR.exams.find((x) => x.acc === el.dataset.id);
      S.crit[e.acc] = { stage: 'done', at: clock(S.now + 2) };
      QR.criticalLog.push({ patient: e.patient, text: `${e.reader} spoke to ${e.orderedBy} at ${clock(S.now + 2)}. The result was read back.` });
      toast('Documented, with the date and time.');
    }
    else if (act === 'preset') { C.preset = el.dataset.id; Object.assign(C, { perShift: PRESETS[C.preset].perShift, minutes: PRESETS[C.preset].minutes, shifts: PRESETS[C.preset].shifts }); }
    else if (act === 'seen') { const s = S.signals.find((x) => x.id === el.dataset.id); if (s) s.seen = true; }
    else if (act === 'note-done') { const n = S.notes.find((x) => x.id === el.dataset.id); if (n) { n.done = true; toast(n.priority ? 'The technologist has been told.' : 'Marked done.'); } }
    else if (act === 'take' && c) { c.status = 'taken'; toast('Call taken. Back to reading.'); }
    else if (act === 'confirm' && c) { c.status = 'confirmed'; toast(`Confirmed. ${c.caller} has been told.`); }
    else if (act === 'change' && c) { c.status = 'held'; c.draft = { basis: [{ label: c.source, text: c.policy }], text: '' }; }
    else if (act === 'approve' && c) {
      const box = document.getElementById('reply-' + c.id);
      const text = (box ? box.value : c.draft.text).trim();
      if (!text) { toast('Write a reply first, or choose to call back.'); return; }
      c.status = 'approved'; c.finalReply = text; c.source = 'Radiologist, approved at ' + clock(S.now);
      if (box) box.value = '';
      toast(`Reply sent to ${c.caller}`);
    }
    else if (act === 'callback' && c) { c.status = 'callback'; c.source = 'Radiologist will call back'; toast(`${c.caller} told to expect a call`); }
    else if (act === 'decide') {
      const a = S.ahead.find((x) => x.id === el.dataset.id);
      const box = document.getElementById('reply-' + a.id);
      const text = (box ? box.value : a.draft).trim();
      if (!text || text === a.draft0.trim()) { toast('Add your decision to the prepared text first.'); return; }
      a.status = 'decided'; a.finalReply = text;
      // Anyone who asked while this was pending now gets the answer too.
      for (const call of S.calls) if (call.aheadId === a.id && call.status === 'held') { call.status = 'approved'; call.finalReply = text; call.source = 'Radiologist, approved at ' + clock(S.now); }
      toast(`Decision sent to ${a.to}`);
    }
    render();
  });

  document.addEventListener('change', (ev) => {
    const d = ev.target.dataset;
    if (d.change === 'predict') setPredict(ev.target.checked);
    else if (d.change === 'as') { S.as = ev.target.value; render(); toast(S.as === 'all' ? 'Showing the whole reading room' : 'Showing ' + S.as + '’s screen'); }
    else if (d.calc) { C[d.calc] = Math.max(0, parseFloat(ev.target.value) || 0); render(); }
    else if (d.change === 'sample' && ev.target.value) {
      const [b, i] = ev.target.value.split('|').map(Number), it = QR.samples[b].items[i];
      put(it[2], it[0], it[1]);
      render();
    }
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && ev.target.id === 'try-text') { ask(); render(); return; }
    if (ev.key === 'Escape' && document.getElementById('guide').innerHTML) { toggleGuide(); return; }
    // Shortcuts for presenting, ignored while typing.
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName || '') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = (ev.key || '').toLowerCase();
    if (k === 'n' || ev.key === 'ArrowRight') { nextCall(); render(); }
    else if (k === 'a') { if (S.playing) stop(); else S.playing = setInterval(() => { nextCall(); render(); }, 2000); render(); }
    else if (k === 'p') setPredict(!S.predict);
    else if (k === 'r') { restart(); render(); }
    else if (k === 'g') toggleGuide();
    else if (/^[1-8]$/.test(k)) location.hash = TABS[+k - 1];
  });

  const tip = document.getElementById('tip');
  document.addEventListener('mousemove', (ev) => {
    const el = ev.target.closest && ev.target.closest('[data-tip]');
    if (!el) { tip.classList.remove('show'); return; }
    tip.textContent = el.dataset.tip;
    tip.classList.add('show');
    tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 8, Math.max(8, ev.clientX - tip.offsetWidth / 2)) + 'px';
    tip.style.top = Math.max(8, ev.clientY - 36) + 'px';
  });

  window.addEventListener('hashchange', render);
  QR.app = { state: S, receive, nextCall, stats, render, restart };
  restart();
  render();
})();
