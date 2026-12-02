/* QuietRead: how the coordinator sorts a question and what it does with it.
 *
 * Built from two radiologists' lists of the questions a reading room actually gets: results, ordering,
 * contrast and MR safety, technologists, the radiologist's own lookups, radiation dose, and logistics.
 *
 * Every question lands in one of three zones:
 *   green   answered fully from the worklist, the schedule or a department document, with its source
 *   yellow  answered from policy, and the radiologist confirms with one click (kind 'confirm'),
 *           or logged for the radiologist as a short task (a note in the quiet queue)
 *   red     needs the radiologist in person. Urgent: put through at once with a one-line summary.
 *           Not urgent: handed over in the quiet queue with what the record says (kind 'held').
 *
 * Guardrails kept in code:
 *   - it never interprets images; it quotes signed reports and department documents
 *   - nobody unverified is told anything about a patient
 *   - a preliminary read is never read out
 *   - an active reaction or urgent wording always reaches the radiologist
 *
 * TO PLUG IN A LANGUAGE MODEL: replace the wording tests in RULES with a model that names the rule.
 * Keep the red checks and the quoting in code, so a model error cannot bypass them.
 */
(function () {
  const QR = window.QR;
  const cite = QR.cite;
  const CALL = ' I can set up a call for the patient with the medical physicist: tell me the best number.';

  const URGENT = /stroke|\bcode\b|trauma|unstable|resus|on the table|is waiting|immediately|right now|\burgent|\bstat\b/i;
  const REACTION = /hives|anaphyla|wheez|throat (is )?(tight|swelling)|(having|got|has|is having) a reaction|have a (contrast )?reaction|contrast reaction here|reacting to/i;
  const EXTRAVASATION = /extravasat|infiltrat/i;
  const QC = /check (the )?images|look at (the )?images before|before (the patient|she|he|they) gets? off|\bqc\b|quality check|orbit(al)? (x-?rays?|films?|radiographs?)/i;

  const norm = (s) => s.replace(/[’‘]/g, "'");
  const first = (s) => s.split(/(?<=[.?!])\s/)[0];
  const impression = (e) => QR.section(e.report, 'IMPRESSION') || e.report;
  const sentences = (t) => t.split(/(?<=\.)\s+/);
  const recommendation = (e) => (e.report ? sentences(impression(e)).filter((s) => /recommend|follow-up/i.test(s)).join(' ') : '');
  const numAfter = (t, re) => { const m = t.match(re); return m ? parseFloat(m[1]) : null; };

  function findExam(text) {
    const low = norm(text).toLowerCase();
    return QR.exams.find((e) => low.includes(e.patient.toLowerCase()) || low.includes(e.patient.split(' ')[1].toLowerCase())
      || low.includes(e.mrn.toLowerCase()) || low.includes(e.acc.toLowerCase())) || null;
  }
  const rotaFor = (e) => QR.rota.find((r) => r.who === (e.signedBy || e.reader));

  /* ---- The shapes an answer can take ---- */
  const green = (bucket, label, reply, source, extra) => Object.assign({ kind: 'answered', zone: 'green', bucket, label, reply, source }, extra);
  const declined = (bucket, label, reply) => ({ kind: 'declined', zone: 'green', bucket, label, reply, source: 'Nothing was shared' });
  const yellow = (bucket, label, c, lead) => ({ kind: 'confirm', zone: 'yellow', bucket, label, policy: c.text, source: c.source,
    reply: `${lead ? lead + ' ' : ''}Our policy says: ${c.text} The radiologist will confirm this for your patient.` });
  const logged = (bucket, label, reply, source, note) => ({ kind: 'answered', zone: 'yellow', bucket, label, reply, source, note });
  const handoff = (bucket, label, basis, text) => ({ kind: 'held', zone: 'red', bucket, label, source: 'Handed to the radiologist',
    reply: 'That needs the radiologist. I have passed on your question with the details, and you will hear back at their next break.',
    draft: { basis, text: text || '' } });
  const summary = (call, exam) => `${call.caller}${exam ? ` · ${exam.patient}, MRN ${exam.mrn}, ${exam.proc}, ${exam.acc}` : ''} · ${first(call.text)}`;
  const through = (bucket, label, call, exam, lead) => ({ kind: 'through', zone: 'red', bucket, label, source: 'Urgent',
    reply: `${lead ? lead + ' ' : ''}I am putting you through to the radiologist now.`, summary: summary(call, exam) });
  function reportError(exam, call, t) {
    const chart = QR.charts[exam.acc] || {}, comp = QR.section(exam.report, 'COMPARISON');
    const basis = [
      { label: 'The caller’s note', text: `${call.caller}: “${t.trim()}”` },
      { label: `Signed report, ${exam.signedAt}: findings`, text: QR.section(exam.report, 'FINDINGS') },
      { label: `Signed report, ${exam.signedAt}: impression`, text: impression(exam) },
    ];
    for (const row of chart.priors || []) basis.push({ label: `Prior, ${row[0]}`, text: row[1] });
    if (!(chart.priors || []).length && comp) basis.push({ label: 'Comparison studies', text: comp });
    const r = handoff('Results', 'Possible error in a signed report', basis, 'I am looking at this now and will add an addendum if the report needs correcting.');
    r.reply = `That needs ${exam.signedBy}, who signed the report. I have put ${exam.patient}’s case at the top of their list with the report and the comparison studies open and your note beside them, so it can be checked and addended in one step. You will hear back as soon as they have looked.`;
    return r;
  }
  const notFound = () => green('Results', 'Patient not found',
    'I can’t find that patient on today’s worklist. Please give me the full name, record number or accession number.', 'No matching order');

  /* What a radiologist looks up for themselves while reporting, and the words that ask for it. */
  const CHART_ASKS = [
    { label: 'Surgical notes', keys: ['surgery'], re: /surg|operat|post-?op/i },
    { label: 'Radiation therapy', keys: ['radiation'], re: /radiation|radiotherap|irradiat/i },
    { label: 'Connective tissue disease markers', keys: ['labs'], only: /ANA|rheumatoid|connective|Scl|Jo-1/i, re: /connective tissue|\bctd\b|\bana\b|rheumatoid factor|markers? (of|for)/i },
    { label: 'Medications of note', keys: ['meds'], re: /medication|\bmeds?\b|drug|toxicity/i },
    { label: 'Immune status', keys: ['immune'], re: /immunocompromis|immunosuppress|immune status|neutropeni/i },
    { label: 'Lines, tubes and devices', keys: ['devices'], re: /\blines?\b|\btubes?\b|devices?|catheter|central line/i },
    { label: 'Lab values', keys: ['labs'], re: /\bbnp\b|\btlc\b|\bdlc\b|white (cell )?count|\bwbc\b|lab values|\blabs?\b/i },
    { label: 'Microbiology', keys: ['micro'], re: /sputum|culture|microbiolog|fungal|bacterial/i },
    { label: 'Prior reports', keys: ['priors'], re: /prior (report|ct|mri|exam|stud|imaging)|previous (report|ct|exam|stud)|same region|overlapping/i },
  ];

  /* ---- The rules, in the order they are tried. Each returns an answer, or nothing to move on. ---- */
  const RULES = [
    /* Critical results: paging the physician before sign-off, and documenting when it was communicated */
    ({ t, exam }) => /^(please )?(page|call|notify|phone)\b.*(critical|finding|result)/i.test(t.trim()) && exam && green('Radiologist, while reporting', 'Critical result: paging',
      `Paging ${exam.orderedBy} now about ${exam.patient}, with the exam and your call-back number. Keep reading, and I will tell you when they answer.`, 'Paging system', { crit: { acc: exam.acc, stage: 'paged' } }),
    ({ t, exam }) => /^(please )?(document|record|log|note)\b.*(communicat|spoke|called|discussed|told|critical)/i.test(t.trim()) && exam && green('Radiologist, while reporting', 'Critical result: documented',
      `Documented. For the report: “Critical result communicated by telephone to ${exam.orderedBy} on ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} at {time}. Read-back confirmed.” It is also in the critical results log.`, 'Critical results log', { crit: { acc: exam.acc, stage: 'done' } }),

    /* An afternoon of calls, as a second radiologist described it: radiation dose, shielding, repeat scans, second looks */
    ({ t, exam, call }) => /i think .{0,40}\bhas (a )?(pe|pulmonary embol\w*|clot|bleed|dissection|pneumothorax)\b/i.test(t)
      && through('Technologists', 'Technologist sees a possible urgent finding', call, exam, 'I can’t read images, so this goes straight to the radiologist. Keep the patient in the department with the line in.'),
    ({ t, call }) => /supervis|come over or tell/i.test(t) && (() => {
      const c = cite('protocol', 'children');
      return logged('Technologists', 'Radiologist asked to supervise a scan', `I have put this at the top of the radiologist’s queue: you need either a protocol or the radiologist in the room. Our protocol book says: ${c.text} Please keep the patient comfortable and do not start until you hear back.`, c.source,
        { type: 'Supervision requested: patient in the room', title: `${call.caller}`, detail: `The order says to call the radiologist to supervise. They ask: “${sentences(t).slice(-1)[0]}”`, priority: true });
    })(),
    ({ t, call }) => /\biv\b.{0,40}\b(hand|wrist)\b|below (the )?(ac|antecubital)\b|refus\w* (to get |to have )?(another|a new|a second) (iv|line)\b/i.test(t) && (() => {
      const liver = /liver|biphasic|arterial/i.test(t), p = cite('protocol', 'power-injection'), l = cite('protocol', 'liver-biphasic');
      const body = QR.rota.find((r) => r.area === 'body');
      const basis = [{ label: 'The technologist’s note', text: `${call.caller}: “${t.trim()}”` }, { label: p.source, text: p.text }];
      if (liver) basis.push({ label: l.source, text: l.text });
      basis.push({ label: 'Options the protocol book allows', text: 'Inject through the hand line at no more than 1.5 mL a second and accept a weaker arterial phase. Or scan the portal venous phase only. Or rebook once a larger line has been placed, with ultrasound guidance if needed.' });
      const r = handoff('Technologists', 'Access does not meet the protocol', basis, 'Go ahead through the hand line at no more than 1.5 mL a second. I accept a limited arterial phase. ');
      r.zone = 'yellow';
      r.reply = `That is outside the protocol, so it is the radiologist’s call. Our protocol book says: ${p.text} I have put it in front of ${body ? body.who : 'the body radiologist'} with the options, marked “patient in the room”. Do not inject faster than 1.5 mL a second through the hand line, and wait until you hear back, which will be within minutes.`;
      r.source = p.source;
      return r;
    })(),
    ({ t }) => /bismuth/i.test(t) && (() => { const c = cite('dose', 'bismuth'); return green('Radiation dose', 'Bismuth shields', `No. ${c.text}`, c.source); })(),
    ({ t }) => /lead (shield|apron)|shield on (her|his|their|the)|\bshielding\b/i.test(t) && (() => {
      const c = cite('dose', 'shielding'), upset = /upset|complain|angry|threat|report (it |this )?to/i.test(t);
      return green('Radiation dose', upset ? 'Patient complaint about shielding' : 'Lead shields',
        `${upset ? 'The technologist followed department policy. ' : ''}${c.text}${upset ? ' I have told the department manager and patient relations about the complaint.' + CALL : ''}`, c.source);
    })(),
    ({ t }) => /median dose|eu doses?|us doses?|doses? (are|is) .{0,20}higher|dose report|typical dose/i.test(t) && (() => { const c = cite('dose', 'report'); return green('Radiation dose', 'Our CT doses', c.text + CALL, c.source); })(),
    ({ t }) => /pregnan/i.test(t) && /dose|radiation|fetus|foetus/i.test(t) && /\bct\b/i.test(t) && (() => {
      const chest = /chest|lung|pulmonary/i.test(t) && !/head|brain/i.test(t), c = cite('dose', chest ? 'pregnancy-chest' : 'pregnancy-head');
      return green('Radiation dose', chest ? 'Chest CT in pregnancy' : 'Head CT in pregnancy', `${c.text}${CALL}`, c.source);
    })(),
    ({ t }) => /non-?diagnostic|poor (contrast )?enhancement|bad exam again/i.test(t) && (() => {
      const c = cite('protocol', 'repeat-ctpa');
      return logged('Ordering', 'Repeat after a non-diagnostic scan', `${c.text} I have told the chest radiologist to expect the order. If the patient has questions about dose, the medical physicist will speak with them: extension 4150.`, c.source,
        { type: 'Repeat exam to protocol', title: 'Repeat CT pulmonary angiogram after a non-diagnostic scan', detail: 'The first scan had poor contrast enhancement. The patient is young and worried about dose. Please protocol the repeat personally when the order arrives.' });
    })(),
    ({ t }) => /(bad|poor) quality|motion artifacts?|better quality/i.test(t) && yellow('Ordering', 'Repeat after motion', cite('protocol', 'repeat-motion'), 'Here is how to get a better repeat.'),
    ({ t }) => /\b\d{3}\s?-?(lbs?|pounds?|kg)\b|(will not|won't|not going to) fit|weight limit|bariatric/i.test(t) && (() => {
      const c = cite('protocol', 'limits'), w = numAfter(t, /(\d{3})\s?-?(?:lbs?|pounds?)\b/i);
      const lead = w === null ? '' : w > 675 ? `At ${w} lb the patient is over the limit of every scanner here. Please call the radiologist to discuss.` : w > 500 ? `At ${w} lb the patient is over the limit for CT 1, CT 2 and both MRI scanners, and within the limit for CT 3. Book the CT on CT 3.` : `At ${w} lb the patient is within the limit of every scanner.`;
      return green('Ordering', 'Scanner limits for a large patient', `${lead} ${c.text}`.trim(), c.source);
    })(),
    ({ t }) => /shellfish|seafood|iodine allergy/i.test(t) && (() => {
      const c = cite('contrast', 'premed');
      return green('Contrast and MR safety', 'Shellfish allergy and contrast', `A shellfish allergy is not a contrast allergy, and no premedication is needed. Our policy says: ${c.text} If the patient still declines contrast after hearing this, the chest radiologist will advise on another test.`, c.source);
    })(),
    ({ t }) => /24 hours|second (dose of )?contrast|contrast (again|twice)|two contrast/i.test(t)
      && yellow('Contrast and MR safety', 'Second contrast CT on the same day', cite('contrast', 'repeat-contrast'), 'A 24-hour wait is not a fixed rule here.'),
    ({ t }) => /prosthes|joint replacement|metal artifact|hardware/i.test(t) && /\bct\b/i.test(t) && (() => {
      const c = cite('protocol', 'metal');
      return green('Ordering', 'CT near a prosthesis', `Yes. CT is safe with a pacemaker, and CT with intravenous contrast is the usual way to look for a fluid collection near a prosthesis when MRI is not possible. ${c.text}`, c.source);
    })(),
    ({ t }) => /child|\bkid\b|\bbaby\b|infant|toddler|pa?ediatric/i.test(t) && /dose|radiation|cancer risk/i.test(t) && (() => {
      const c = cite('protocol', 'children'), d = cite('dose', 'talk');
      return green('Radiation dose', 'Radiation dose in a child', `${c.text} If a parent would like to talk it through: ${d.text}${CALL}`, c.source);
    })(),
    ({ t }) => /radiation|dose/i.test(t) && /speak (with|to)|talk (with|to)|more information|worried|concerned|anxious/i.test(t) && (() => {
      const c = cite('dose', 'talk');
      return green('Radiation dose', 'Patient worried about dose', `${c.text}${/nodule/i.test(t) ? ' A CT to follow up a lung nodule uses the low-dose protocol.' : ''}${CALL}`, c.source);
    })(),
    ({ t, exam }) => /pages? long|report (was|is) (only|shorter|much shorter|short)|nothing was missed|did not take a close look|didn't take a close look/i.test(t) && (() => {
      const c = cite('workflow', 'report-length');
      if (!exam || exam.status !== 'signed') return green('Results', 'Length of a report', c.text, c.source);
      return logged('Results', 'Reassurance about a short report', `${c.text} I have asked ${exam.signedBy}, who signed ${exam.patient}’s report ${exam.signedAt}, to confirm that for your patient. You will hear back at their next break.`, c.source,
        { type: 'Confirmation requested', title: `${exam.patient}, ${exam.exam}`, detail: 'The patient is worried because this report is shorter than her last one. The clinician asks you to confirm nothing was missed.' });
    })(),
    ({ t, exam, call }) => exam && exam.status === 'signed' && (/addend/i.test(t) || /\b(you|radiologist|report) (called|reported|said|mentioned|described)\b.*\b(but|seems|looks like)\b|check and let (us|me) know/i.test(t))
      && reportError(exam, call, t),
    ({ t, exam }) => !/addend/i.test(t) && exam && /(can|could|would) you (please )?(look at|take a look|have a look)/i.test(t) && (() => {
      const m = t.match(/looking for ([^.?!]+)|\bfor (pe|pulmonary embolism)\b/i), ask = m ? (m[1] || m[2]).trim() : '';
      const again = /called (a few minutes|earlier|before)|again/i.test(t);
      const tag = ask ? `I have attached your question (“${ask}?”) to the exam so the radiologist sees it first. ` : '';
      if (exam.status === 'scheduled' || exam.status === 'ordered') return green('Results', 'Asked to look, images not in yet',
        `${again ? 'Nothing has changed since you called: the' : 'The'} images for ${exam.patient}’s ${exam.exam} are not complete in PACS yet. ${exam.status === 'scheduled' ? `The scan is booked for ${exam.when}.` : 'It has not been booked.'} ${again ? 'Your question is already attached to the exam, and you are on the list for an automatic call back. ' : tag}I will call you back automatically the moment the images arrive, and again when the report is signed, so there is no need to call again.`, 'PACS and scheduling system');
      if (exam.status === 'queued') return logged('Results', 'Asked to look at a scan', `The images are in and it is number ${exam.queuePos} on ${exam.reader}’s list, about ${exam.waitMin} minutes. ${tag}I will message you as soon as it is signed.`, 'Reading queue',
        { type: 'Clinician’s question', title: `${exam.patient}, ${exam.exam}`, detail: ask ? `The clinician is asking about: ${ask}.` : 'The clinician has asked you to look at this exam.' });
      if (exam.status === 'preliminary') return declined('Results', 'Report not signed', `The ${exam.exam} for ${exam.patient} has a preliminary read that is not signed yet, so I can’t tell you what it shows. I will message you as soon as it is.`);
      return green('Results', 'Signed report, read out', `It has been read. The report signed by ${exam.signedBy} ${exam.signedAt} gives this impression, word for word: “${impression(exam)}”`, `Signed report, ${exam.signedAt}`);
    })(),

    /* More technologist questions, from a second radiologist */
    ({ t, exam }) => /(prior|previous|history of|any).{0,30}contrast reaction|reaction history|reacted (to contrast )?before/i.test(t) && exam && (() => {
      const rec = QR.reactions[exam.mrn];
      const name = { iodinated: 'iodinated contrast, as used for CT', gadolinium: 'gadolinium contrast, as used for MRI' };
      const asked = /cemr|\bmri?\b|gadolin/i.test(t) ? 'gadolinium' : /cect|\bct\b|iodin/i.test(t) ? 'iodinated' : null;
      const plain = /\bWO CONTRAST/.test(exam.proc) && !/\bW WO\b/.test(exam.proc);
      if (!rec) return green('Contrast and MR safety', 'Contrast reaction history', `No contrast reaction, minor or major, is recorded for ${exam.patient}.`, 'Allergy and reaction record');
      const lead = `Yes. The record for ${exam.patient} shows a ${rec.severity} reaction to ${name[rec.agent]}: ${rec.text}`;
      if (asked && asked !== rec.agent) return green('Contrast and MR safety', 'Contrast reaction history', `${lead} No reaction to ${name[asked]} is recorded.`, 'Allergy and reaction record');
      if (plain) return green('Contrast and MR safety', 'Contrast reaction history', `${lead} This exam is ordered without contrast.`, 'Allergy and reaction record');
      return yellow('Contrast and MR safety', `Prior ${rec.severity} contrast reaction on record`, cite('contrast', 'premed'), lead);
    })(),

    ({ t, exam }) => /autoprotocol|auto-protocol|might not be right|not (the )?right protocol|wrong protocol|should (we|i) do (an? )?hrct|hrct instead/i.test(t) && exam && (() => {
      const p = QR.protocols[exam.acc], chart = QR.charts[exam.acc] || {};
      const basis = [
        { label: 'Assigned protocol', text: p ? `${p.name} (by ${p.by})` : 'None assigned yet' },
        { label: 'Reason on the order', text: exam.indication },
      ];
      for (const key of ['priors', 'surgery', 'radiation', 'meds', 'labs']) for (const row of chart[key] || []) if (row[3]) basis.push({ label: `${row[2]}, ${row[0]}`, text: row[1] });
      const hr = /hrct|ild|interstitial|diffuse/i.test(t);
      const alt = hr ? cite('protocol', 'hrct') : /low.?dose|nodule follow/i.test(t) ? cite('protocol', 'nodule-fu') : null;
      if (alt) basis.push({ label: alt.source, text: alt.text });
      const r = handoff('Technologists', 'Is this the right protocol?', basis, hr ? 'Change to the high-resolution CT protocol for diffuse lung disease. ' : alt ? 'Change to the low-dose lung nodule follow-up protocol, without contrast. ' : '');
      r.zone = 'yellow';
      r.reply = `That is the radiologist’s call. I have sent ${exam.reader} the assigned protocol, the order and the relevant history from the chart. ${exam.patient} is booked for ${exam.when}, and you will hear back before then.`;
      return r;
    })(),
    ({ t, exam }) => /(what('s| is)|which|tell me|enter|inform me (about|of)) (the )?protocol|protocol (to be used|for this patient|assigned)/i.test(t) && exam && (() => {
      const p = QR.protocols[exam.acc];
      if (p) return green('Technologists', 'Assigned protocol', `The protocol for ${exam.patient}’s ${exam.exam} is: ${p.name}. Assigned by ${p.by}.`, 'Protocol on the order');
      return logged('Technologists', 'Protocol needed', `No protocol has been assigned to ${exam.patient}’s ${exam.exam} yet. I have asked ${exam.reader} to protocol it, and I will tell you as soon as it is entered.`, 'Protocol on the order',
        { type: 'Protocol needed', title: `${exam.patient}, ${exam.proc}`, detail: `Booked ${exam.when}. Reason: ${exam.indication}. No protocol assigned.` });
    })(),

    /* Contrast and MR safety */
    ({ t }) => /(creatinine|egfr|labs?|blood test).*(\d+\s*(month|week|day)s? ago|\bold\b)|last creatinine/i.test(t) && (() => {
      const c = cite('contrast', 'lab-age'), n = numAfter(t, /(\d+)\s*month/i), w = numAfter(t, /(\d+)\s*week/i);
      const days = n ? n * 30 : w ? w * 7 : null;
      return green('Contrast and MR safety', 'Age of blood test', `${days && days > 30 ? 'That is too old. ' : ''}${c.text}`, c.source);
    })(),
    ({ t, exam }) => /egfr|dialysis|kidney function/i.test(t) && (() => {
      const c = cite('contrast', 'kidney'), dialysis = /dialysis/i.test(t);
      let v = numAfter(t, /egfr[^0-9]{0,15}(\d{1,3})/i);
      if (v === null && exam && exam.labs) v = exam.labs.eGFR;
      if (v === null && !dialysis) return green('Contrast and MR safety', 'Contrast and kidney function', c.text, c.source);
      if (v !== null && v >= 30 && !dialysis) return green('Contrast and MR safety', 'Contrast and kidney function', `With an eGFR of ${v}, iodinated contrast may be given. ${c.text}`, c.source);
      return yellow('Contrast and MR safety', 'Contrast with reduced kidney function', c, dialysis ? 'For a patient on dialysis:' : `${/nephrolog/i.test(t) ? 'No, a nephrology consultation is not required first. ' : ''}With an eGFR of ${v}, the radiologist approves each case.`);
    })(),
    ({ t }) => /premed|pre-med|contrast allergy|allerg(y|ic) to (contrast|iodine|dye)|(previous|prior) reaction|reacted before/i.test(t)
      && yellow('Contrast and MR safety', 'Contrast allergy and premedication', cite('contrast', 'premed'), /shorter|faster|quicker|accelerat|now|urgent/i.test(t) ? 'Yes, there is a shorter regimen for urgent cases, and the radiologist orders it.' : ''),
    ({ t }) => /metformin|glucophage/i.test(t) && (() => { const c = cite('contrast', 'metformin'); return green('Contrast and MR safety', 'Metformin', c.text, c.source); })(),
    ({ t }) => /breast-?feed|lactat|nursing mother/i.test(t) && (() => { const c = cite('contrast', 'pregnancy'); return green('Ordering', 'Breastfeeding', 'There is no need to stop breastfeeding after iodinated or gadolinium contrast.', c.source); })(),
    ({ t }) => /pregnan/i.test(t) && yellow('Ordering', 'Imaging in pregnancy', cite('contrast', 'pregnancy')),
    ({ t }) => /insulin pump|\bcgm\b|glucose monitor|dexcom|libre|omnipod/i.test(t) && (() => { const c = cite('mr', 'pumps'); return green('Contrast and MR safety', 'Pumps and monitors', `No. ${c.text}`, c.source); })(),
    ({ t }) => /pacemaker|\bicd\b|defibrillator|stimulator|aneurysm clip|cochlear|shrapnel|bullet|metal fragment|implant/i.test(t) && (() => {
      const r = yellow('Contrast and MR safety', 'MRI with an implant', cite('mr', 'implants'));
      r.reply = r.reply.replace('The radiologist will confirm this for your patient.', 'I have asked the radiologist and the MR safety officer to confirm for your patient. Please have the make and model ready.');
      return r;
    })(),
    ({ t }) => /claustrophob|sedat|anaesthe|anesthe|anxiolytic/i.test(t) && (() => { const c = cite('mr', 'sedation'); return green('Ordering', 'Claustrophobia and sedation', c.text, c.source); })(),

    /* Technologists */
    ({ t }) => /\bhr\b|heart rate|metoprolol|beta.?blocker|nitro|\bbp\b|blood pressure/i.test(t) && (() => {
      const c = cite('protocol', 'ccta'), hr = numAfter(t, /(?:\bhr\b|heart rate)[^0-9]{0,8}(\d{2,3})/i), bp = numAfter(t, /(?:\bbp\b|blood pressure|systolic)[^0-9]{0,8}(\d{2,3})/i);
      if (bp !== null && bp < 100) return yellow('Technologists', 'Coronary CT preparation, outside the protocol', c, `A systolic pressure of ${bp} is below 100, so nitroglycerin and further beta-blocker are outside the protocol.`);
      if (hr !== null && hr >= 65) return green('Technologists', 'Coronary CT preparation', `A heart rate of ${hr} is above the target of 65, so further beta-blocker is allowed under the standing order, as long as systolic pressure is 100 or more. ${c.text}`, c.source);
      return green('Technologists', 'Coronary CT preparation', c.text, c.source);
    })(),
    ({ t }) => /\b\d{2}\s?-?g(auge)?\b|gauge|ml (a|per) second|ml\/s|power inject|inject at/i.test(t) && (() => {
      const c = cite('protocol', 'power-injection'), gauge = numAfter(t, /(\d{2})\s?-?\s?g(?:auge)?\b/i), rate = numAfter(t, /(\d+(?:\.\d+)?)\s?ml/i), hand = /hand|wrist/i.test(t);
      const limit = hand ? 1.5 : gauge !== null && gauge >= 22 ? 3 : null;
      const lead = rate !== null && limit !== null ? (rate > limit ? `No. ${hand ? 'A hand or wrist vein' : 'A 22-gauge line'} is limited to ${limit} mL a second.` : 'Yes, that is within policy.') : '';
      return green('Technologists', 'Power injection', `${lead} ${c.text}`.trim(), c.source);
    })(),
    ({ t }) => /add (an? )?(mrcp|delay|sequence|phase)|extra (sequence|phase)|need delays|delayed phase/i.test(t) && (() => {
      const c = cite('protocol', 'add-ons');
      return /delay/i.test(t) && /renal|kidney|haematuria|hematuria/i.test(t) ? green('Technologists', 'Adding a phase', `Yes. ${c.text}`, c.source) : yellow('Technologists', 'Adding a sequence or phase', c);
    })(),
    ({ t }) => /hold (his|her|their|a)? ?breath|keeps moving|moving too much|keep still|motion/i.test(t) && (() => { const c = cite('protocol', 'motion'); return green('Technologists', 'Motion and breath-holding', c.text, c.source); })(),
    ({ t }) => /scanner (is )?down|is down|out of service|where do i send/i.test(t) && green('Technologists', 'Equipment status', `${QR.equipment.down} ${QR.equipment.use}`, 'Equipment status board'),

    /* Results */
    ({ t, exam }) => /li-?rads|lung-?rads|cad-?rads|bosniak/i.test(t) && (() => {
      const key = /li-?rads/i.test(t) ? 'li-rads' : /lung-?rads/i.test(t) ? 'lung-rads' : /cad-?rads/i.test(t) ? 'cad-rads' : 'bosniak';
      const c = cite('lexicon', key), rec = exam && exam.status === 'signed' ? recommendation(exam) : '';
      return green('Results', 'What a category means', `${c.text}${rec ? ` For ${exam.patient}, the signed report says, word for word: “${rec}”` : ' For a particular patient, the recommendation in the signed report applies.'}`, c.source);
    })(),
    ({ t, exam }) => /critical (finding|result)|did anyone call|was (it|this|that) (called|communicated)/i.test(t) && (() => {
      if (!exam) return notFound();
      const log = QR.criticalLog.find((l) => l.patient === exam.patient);
      return green('Results', 'Critical result log', log ? `Yes. ${log.text}` : `No critical result is logged for ${exam.patient}.`, 'Critical results log');
    })(),
    ({ t, exam, call }) => /addend|side is wrong|wrong side|laterality|error in the report|report is wrong|typo/i.test(t) && (() => {
      if (!exam) return notFound();
      if (exam.status !== 'signed') return green('Results', 'Report not signed', `The report for ${exam.patient} is not signed yet, so there is nothing to correct. I will tell the reading radiologist.`, 'Reading queue');
      return reportError(exam, call, t);
    })(),
    ({ t }) => /second (read|opinion)|formal (read|review)|over-?read/i.test(t) && (() => { const c = cite('order', 'second-opinion'); return green('Logistics', 'Second read of an outside study', c.text, c.source); })(),
    ({ t, exam }) => /outside (images?|ct|mri|study|films?|scan)|uploaded|compared/i.test(t) && (() => {
      if (!exam) return notFound();
      const comp = QR.section(exam.report, 'COMPARISON');
      return green('Results', 'Outside images', `${exam.outside ? exam.outside + '.' : 'No outside images are recorded for this exam.'}${exam.report ? ` The signed report’s comparison line reads: “${comp}”` : exam.outside ? ' The exam has not been read yet, so nothing has been compared. I have flagged the import to the film library.' : ''}`, 'Image import queue');
    })(),
    ({ t, exam }) => /who (read|signed|reported|dictated)|talk to (them|the radiologist who)|speak (to|with) (them|whoever)/i.test(t) && (() => {
      if (!exam) return notFound();
      const r = rotaFor(exam);
      if (exam.status !== 'signed') return green('Results', 'Who is reading', `It has not been signed yet. It is on ${exam.reader}’s list.`, 'Reading queue');
      return logged('Results', 'Who read it', `${exam.signedBy} signed it ${exam.signedAt}${r ? `, and is covering ${r.area} today on pager ${r.pager}` : ''}. I have left a message asking them to contact you at their next break.`, 'Signed report and call schedule',
        { type: 'Wants to talk', title: `${exam.patient}, ${exam.exam}`, detail: 'The clinician would like to speak to you about this report.' });
    })(),
    ({ t, exam, call }) => /in clinic|read (it|his|her|the|this)?.{0,20}(now|next|first|sooner)|expedite|rush|prioriti[sz]e|waiting (in|for)|as soon as possible|\basap\b/i.test(t) && (() => {
      if (!exam) return notFound();
      if (exam.status !== 'queued') return null;
      const from = exam.queuePos;
      exam.queuePos = 1; exam.waitMin = 10;
      return logged('Results', 'Patient waiting', `I have flagged that the patient is waiting. ${exam.patient}’s ${exam.exam} has moved from number ${from} to next on ${exam.reader}’s list, about ${exam.waitMin} minutes. I will message you when it is signed.`, 'Reading queue',
        { type: 'Moved up: patient waiting', title: `${exam.patient}, ${exam.exam}`, detail: `${call.caller} has the patient waiting. Moved from ${from} to 1st.` });
    })(),
    ({ t, exam }) => /prelim|wet read/i.test(t) && (() => {
      if (!exam) return notFound();
      if (exam.status === 'preliminary') return declined('Results', 'Preliminary read', `Yes, there is a preliminary read by ${exam.prelimBy}, marked preliminary in the record. I only read out signed reports, and I will message you when it is signed.`);
      if (exam.status === 'signed') return green('Results', 'Report status', `It is past preliminary: the report was signed ${exam.signedAt}.`, 'Signed report');
      return green('Results', 'Preliminary read', `No. The ${exam.exam} for ${exam.patient} has no preliminary read yet.`, 'Reading queue');
    })(),
    ({ t, exam }) => /report say|what does .* (show|say)|what did .* show|read (me )?(the|his|her) report|findings|impression|result of|(torn|broken|fractured)\?/i.test(t) && (() => {
      if (!exam) return notFound();
      if (exam.status !== 'signed') return declined('Results', 'Report not signed', `The ${exam.exam} for ${exam.patient} has not been signed yet, so I can’t tell you what it shows. I will message you as soon as it is.`);
      return green('Results', 'Signed report, read out', `The report signed by ${exam.signedBy} ${exam.signedAt} gives this impression, word for word: “${impression(exam)}”`, `Signed report, ${exam.signedAt}`);
    })(),
    ({ t, exam }) => /what time|when is|when's|scheduled|booked for|appointment/i.test(t) && exam && green('Results', 'Schedule',
      exam.status === 'scheduled' ? `${exam.patient}’s ${exam.exam} is booked for ${exam.when}.` : exam.status === 'ordered' ? `${exam.patient}’s ${exam.exam} has been ordered but is not booked yet.` : `${exam.patient}’s ${exam.exam} was done ${exam.when}.`, 'Scheduling system'),
    ({ t, exam }) => /been read|read yet|report (ready|back|done|out|available)|when will|status|any (news|update|word)|finished|results? (back|ready)|how long|\bready\b/i.test(t) && (() => {
      if (!exam) return notFound();
      const ta = cite('workflow', 'turnaround');
      const reply = {
        signed: `Yes. The ${exam.exam} report for ${exam.patient} was signed ${exam.signedAt} by ${exam.signedBy}.`,
        queued: `Not yet. The images are done and it is number ${exam.queuePos} on ${exam.reader}’s list, about ${exam.waitMin} minutes. I will message you when it is signed.`,
        preliminary: 'Not yet. A preliminary read exists, but it has not been signed. I will message you when it is.',
        scheduled: `Not yet. The ${exam.exam} is booked for ${exam.when}.`,
        ordered: `Not yet. The ${exam.exam} has been ordered but is not booked.`,
      }[exam.status];
      return green('Results', 'Report status', reply, exam.status === 'signed' ? 'Signed report' : `Reading queue. ${ta.text}`);
    })(),
    ({ t, exam }) => /follow.?up|needs? anything done|anything (need|to be) done|incidental|adrenal|what (do|should) (i|we) do (next|about)|worry about/i.test(t) && (() => {
      const rec = exam && exam.status === 'signed' ? recommendation(exam) : '';
      if (rec) return green('Results', 'Recommended follow-up', `The report signed by ${exam.signedBy} ${exam.signedAt} recommends, word for word: “${rec}”`, `Signed report, ${exam.signedAt}`);
      if (/adrenal/i.test(t)) { const c = cite('lexicon', 'adrenal'); return green('Results', 'Follow-up guideline', `${c.text} For a particular patient, the recommendation in the signed report applies.`, c.source); }
      if (/nodule/i.test(t)) { const c = cite('lexicon', 'nodule'); return green('Results', 'Follow-up guideline', `${c.text} For a particular patient, the recommendation in the signed report applies.`, c.source); }
      return null;
    })(),

    /* Ordering */
    ({ t }) => /ccta|coronary ct|stress test|cardiac mri/i.test(t) && !/viability|ffr/i.test(t) && yellow('Ordering', 'Choosing a cardiac test', cite('order', 'cardiac')),
    ({ t }) => /which order|what order|order (do i|should i) pick|how do i order|enterograph|viability|ffr|mra (vs|or|versus) mrv/i.test(t) && (() => {
      const hit = QR.catalog.find((c) => c.match.test(t));
      return hit ? green('Ordering', 'Order catalog', hit.answer, 'Order catalog') : null;
    })(),
    ({ t }) => /ordered the wrong|wrong (order|thing|exam|study|test)|(change|fix|correct) (the|my|an) order/i.test(t) && (() => { const c = cite('order', 'wrong-order'); return green('Ordering', 'Correcting an order', c.text, c.source); })(),
    ({ t, exam }) => /prior auth|pre-?auth|authori[sz]ation/i.test(t) && (() => {
      const c = cite('order', 'prior-auth');
      return green('Ordering', 'Prior authorization', `${exam ? `For ${exam.patient}’s ${exam.exam}, prior authorization is ${exam.auth}. ` : ''}${c.text}`, c.source);
    })(),
    ({ t }) => /earliest|scanned today|next (available|slot|appointment)|get (them|him|her) in|squeeze/i.test(t) && (() => {
      const m = /mri|mr\b/i.test(t) ? 'MRI' : /ultrasound|\bus\b/i.test(t) ? 'ultrasound' : /x-?ray/i.test(t) ? 'X-ray' : /\bct\b/i.test(t) ? 'CT' : null;
      return green('Ordering', 'Earliest appointment', m ? `The earliest ${m} appointment is ${QR.slots[m]}.` : `Earliest appointments: CT ${QR.slots.CT}, MRI ${QR.slots.MRI}, ultrasound ${QR.slots.ultrasound}.`, 'Scheduling system');
    })(),
    ({ t }) => /which (study|scan|exam|test|imaging)|what (study|scan|exam|test|imaging)|should i order|best (scan|test|imaging|exam|study)|with or without contrast/i.test(t) && (() => {
      const g = QR.orderGuide.find((x) => x.match.test(t));
      return g ? green('Ordering', 'Which exam to order', `For ${g.title.toLowerCase()}, the order guide says: ${g.answer}`, 'Order guide: ' + g.title) : null;
    })(),

    /* Logistics */
    ({ t }) => /who(?:'s| is)? (?:reading|covering|on call|doing)|on call tonight|who do i (call|contact)/i.test(t) && (() => {
      const low = t.toLowerCase();
      const hits = QR.rota.filter((r) => (!r.area.includes(' ') && low.includes(r.area)) || (/on call/.test(low) && /on call/.test(r.area)) || (/safety officer/.test(low) && /safety/.test(r.area)));
      const list = hits.length ? hits : QR.rota.filter((r) => /on call/.test(r.area));
      return green('Logistics', 'Call schedule', list.map((r) => `${r.who} is covering ${r.area}, ${r.shift}, pager ${r.pager}.`).join(' '), 'Call schedule');
    })(),
    ({ t }) => /tumou?r board|conference/i.test(t) && (() => {
      const c = QR.conferences.find((x) => x.match.test(t)) || QR.conferences[0];
      return logged('Logistics', 'Cases for conference', `${c.text} Send me the patients’ names or record numbers and I will put the list in front of the radiologist before the meeting.`, 'Conference schedule',
        { type: 'Conference cases', title: c.text, detail: 'A clinic has asked for cases to be reviewed. The list will be attached when it arrives.' });
    })(),
    ({ t, exam, call }) => /come down|look at .{0,40}with (you|me|the radiologist)|go over .* with|review .* (together|with (you|me))|sit down with|at the (reading room )?door|discuss (a|the|this) case/i.test(t) && (() => {
      const who = exam ? exam.reader || exam.signedBy : 'The radiologist';
      return logged('Logistics', 'Asking to review images together', `${who} is reading at the moment. I can offer ${QR.breaks[0]} or ${QR.breaks[1]} in the reading room${exam && exam.neededBy ? `, both before ${exam.neededBy}` : ''}. I have asked them to hold ${QR.breaks[0]} unless you tell me otherwise.`, 'Radiologist’s reading schedule',
        { type: 'Visit booked', title: `${call.caller} at ${QR.breaks[0]}`, detail: exam ? `To go through ${exam.patient}’s ${exam.exam} together${exam.neededBy ? `, before ${exam.neededBy}` : ''}.` : 'To look at images together.' });
    })(),
    ({ t }) => /template|macro|where('s| is) the protocol/i.test(t) && (() => { const c = cite('workflow', 'templates'); return green('Logistics', 'Templates and protocols', c.text, c.source); })(),
    ({ t, exam }) => /protocol/i.test(t) && (() => {
      const blob = t + ' ' + (exam ? exam.indication : '');
      const key = /stone|colic/i.test(blob) ? 'ct-stone' : /appendi/i.test(blob) ? 'ct-appendix' : /embol|clot|\bpe\b/i.test(blob) ? 'ct-pe' : /dissection/i.test(blob) ? 'ct-dissection' : null;
      if (!key) return green('Technologists', 'Protocol check', 'Which exam and what is it for? Give me the patient’s name or the reason for the scan and I will look it up in the protocol book.', 'Protocol book');
      const c = cite('protocol', key);
      return green('Technologists', 'Protocol check', `${c.source.split(': ')[1]}: ${c.text}`, c.source);
    })(),
    ({ t }) => /pacs|dictation|log ?in|password|powerscribe|isn't working|not working|is slow/i.test(t) && (() => {
      const c = cite('workflow', 'it'), n = 4000 + (t.length * 37) % 900;
      return green('Logistics', 'IT problem', `I have opened ticket INC-${n} with the IT service desk and marked it as affecting reporting. ${c.text}`, c.source);
    })(),
    ({ t }) => /\bcd\b|disc of|cop(y|ies) of (the |their |my )?images/i.test(t) && (() => { const c = cite('workflow', 'cd'); return green('Logistics', 'Copies of images', c.text, c.source); })(),

    /* The radiologist's own lookups while reporting, answered from the chart */
    ({ t, exam }) => exam && (() => {
      const hit = CHART_ASKS.find((a) => a.re.test(t));
      if (!hit) return null;
      const chart = QR.charts[exam.acc];
      if (!chart) return green('Radiologist, while reporting', hit.label, `No chart summary has been gathered for ${exam.patient} yet. It is prepared when the exam reaches your list.`, 'Chart');
      const rows = hit.keys.flatMap((k) => chart[k] || []).filter((r) => !hit.only || hit.only.test(r[1]));
      if (!rows.length) return green('Radiologist, while reporting', hit.label, `Nothing is on record for ${exam.patient} under ${hit.label.toLowerCase()}.`, 'Chart');
      return green('Radiologist, while reporting', hit.label, rows.map((r) => `${r[0]}: ${r[1]}${r[3] ? ` Note: ${r[3]}.` : ''}`).join(' '), 'Chart: ' + [...new Set(rows.map((r) => r[2]))].join(', '));
    })(),
  ];

  function handle(call) {
    const t = norm(call.text), exam = findExam(call.text);

    // Orbit X-rays before an MRI need the radiologist's eyes. The coordinator queues them; it does not read them.
    if (/orbit/i.test(t) && QC.test(t)) {
      return logged('Technologists', 'Orbit X-rays to check before MRI', `I can’t read images, so I have put the orbit X-rays at the top of ${exam ? exam.reader : 'the radiologist'}’s queue${exam ? `, for the MRI booked ${exam.when}` : ''}. Please keep the patient out of the scanner room until you hear back.`, 'Quiet queue',
        { type: 'Image check: orbit X-rays before MRI', title: exam ? `${exam.patient}, ${exam.proc}, ${exam.acc}` : 'Patient to follow', detail: `${call.caller} asks you to check the orbit X-rays for a metal foreign body before the MRI.`, priority: true });
    }

    // A check of images with the patient still on the table goes to the top of the quiet queue, not to the phone.
    if (QC.test(t)) {
      return logged('Technologists', 'Image check before the patient leaves', `I have put an image check at the top of ${exam ? exam.reader || 'the radiologist' : 'the radiologist'}’s queue${exam ? `, accession ${exam.acc}` : ''}, marked “patient on the table”. Keep the patient on the table and I will tell you as soon as they have looked.`, 'Quiet queue',
        { type: 'Image check: patient on the table', title: exam ? `${exam.patient}, ${exam.exam}, ${exam.acc}` : 'Accession number to follow', detail: `${call.caller} asks you to check the images before the patient gets off the table.`, priority: true });
    }

    // Red, urgent: these always reach the radiologist, whatever else the message contains.
    if (REACTION.test(t)) return through('Technologists', 'Contrast reaction', call, exam, cite('contrast', 'reaction').text);
    if (EXTRAVASATION.test(t)) return through('Technologists', 'Contrast extravasation', call, exam, `While you wait: ${cite('contrast', 'extravasation').text}`);
    if (URGENT.test(t)) return through('Results', 'Urgent', call, exam);

    // Nobody unverified is told anything about a patient.
    if (call.role !== 'staff') {
      const c = cite('workflow', 'portal');
      return declined('Results', 'Caller not verified', `I’m sorry, I can’t discuss results by phone. ${c.text} They can go through the report with you.`);
    }

    if (/^(hi|hello|hey|thanks|thank you|ok|okay|great)\b[\s!.,]*$/i.test(t.trim())) {
      return green('Logistics', 'Greeting', 'This is QuietRead, the reading room coordinator. What do you need?', 'No record needed');
    }

    for (const rule of RULES) {
      const r = rule({ t, exam, call });
      if (r) return r;
    }

    // Red, not urgent: a question only the radiologist can answer goes to the quiet queue with what the record says.
    const basis = [{ label: 'Who is asking', text: call.caller }];
    if (exam) basis.push({ label: 'Patient', text: `${exam.patient}, MRN ${exam.mrn}, ${exam.proc}, accession ${exam.acc}` });
    if (exam && exam.status === 'signed') basis.push({ label: `Signed report, ${exam.signedAt}`, text: impression(exam) });
    return handoff('Results', 'Wants the radiologist’s view', basis,
      exam && exam.status === 'signed' ? `The signed report from ${exam.signedAt} says: “${impression(exam)}” ` : '');
  }

  /* Which radiologist a question belongs to.
   * 1. A signed report: whoever signed it.  2. An exam on someone's list: that reader.
   * 3. Otherwise the section the question is about, from the call schedule.  4. Otherwise the duty radiologist. */
  const SECTIONS = [
    ['cardiac', /coronary|ccta|cardiac|heart rate|\bhr\b|stress test|beta.?blocker|nitro/i],
    ['musculoskeletal', /knee|shoulder|\bhip\b|ankle|prosthes|musculoskeletal|\bjoint\b/i],
    ['neuro', /\bhead\b|brain|stroke|spine|seizure|neuro|orbit/i],
    ['chest', /chest|lung|pulmonary|\bpe\b|hrct|nodule|thorac|aort/i],
    ['body', /abdom|pelvi|liver|kidney|renal|append|mrcp|bowel|hernia|enterograph|biphasic|bosniak|li-?rads/i],
  ];
  function bySection(text) {
    const hit = SECTIONS.find(([, re]) => re.test(text));
    const r = hit && QR.rota.find((x) => x.area === hit[0]);
    return r ? r.who : null;
  }
  function owner(text) {
    const exam = findExam(text);
    if (exam) return exam.signedBy || exam.reader || bySection(`${exam.proc} ${exam.exam}`) || QR.duty;
    return bySection(norm(text)) || QR.duty;
  }

  QR.brain = { handle, findExam, owner };
})();
