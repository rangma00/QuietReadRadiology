/* QuietRead: answering before anyone asks.
 *
 * An imaging order moves through stages. Each stage reliably raises certain questions.
 * For every open order, foresee() checks each question that belongs to its stage:
 *   - if the records already answer it, a message goes to the person who would have called   (outcome 'sent')
 *   - if it needs the radiologist's judgement, a decision is put to them early                (outcome 'decide')
 *   - if nothing is outstanding, it stays silent                                              (no item)
 * It only speaks where a call was likely, so it does not swap phone calls for a flood of messages.
 *
 * Each item carries a key, "patient|check", which the call script uses to recognise a call
 * that the early answer made unnecessary.
 */
(function () {
  const QR = window.QR;

  QR.stages = [
    { id: 'ordered', label: 'Ordered', asks: 'Is this the right scan? Is there enough information to plan it?' },
    { id: 'scheduled', label: 'Approved and booked', asks: 'When is it? Can the patient have contrast? Is it safe to scan?' },
    { id: 'queued', label: 'Scanned, waiting to be read', asks: 'When will it be read? Can it be read sooner?' },
    { id: 'preliminary', label: 'Preliminary read', asks: 'What does it show?' },
    { id: 'signed', label: 'Signed', asks: 'What does it show? Does anything need doing?' },
  ];

  const impression = (e) => QR.section(e.report, 'IMPRESSION') || e.report;
  const sentences = (t) => t.split(/(?<=\.)\s+/);

  const CHECKS = {
    ordered(e) {
      const out = [];
      const rule = QR.orderGuide.find((r) => r.match.test(e.indication));
      const wantsContrast = /with contrast/i.test(e.exam);
      if (rule && /without contrast/i.test(rule.answer) && wantsContrast) {
        out.push({ check: 'right-scan', question: 'Is this the right scan?', asker: e.orderedBy, outcome: 'sent', to: e.orderedBy,
          message: `For ${rule.title.toLowerCase()}, the order guide says: ${rule.answer} This order asks for contrast. Please confirm or change it.`,
          source: 'Order guide: ' + rule.title });
      }
      if (e.indication.trim().split(/\s+/).length < 2) {
        out.push({ check: 'thin-reason', question: 'What exactly are we looking for?', asker: 'Radiologist and technologist', outcome: 'sent', to: e.orderedBy,
          message: `The reason given for ${e.patient}’s ${e.exam} is only “${e.indication}”. Please add where it is, how long it has lasted and what you want ruled out, so the scan is planned and read for the right question.`,
          source: 'Order as received' });
      }
      return out;
    },

    scheduled(e) {
      const out = [{ check: 'time', question: 'When is the scan?', asker: e.orderedBy, outcome: 'sent', to: e.orderedBy,
        message: `${e.patient}’s ${e.exam} is booked for ${e.when}.`, source: 'Scheduling system' }];
      if (e.contrast && e.labs) {
        const v = e.labs.eGFR;
        if (v >= 30) {
          out.push({ check: 'contrast', question: 'Can the patient have contrast?', asker: e.orderedBy, outcome: 'sent', to: e.orderedBy,
            message: `${e.patient}’s eGFR was ${v} ${e.labsWhen}. Under the contrast policy (30 or above), contrast may be given. Nothing further is needed.`,
            source: 'Laboratory result and contrast policy' });
        } else {
          out.push({ check: 'contrast', question: 'Can the patient have contrast?', asker: e.orderedBy, outcome: 'decide', to: e.orderedBy,
            basis: [
              { label: 'On record for ' + e.patient, text: `eGFR ${v}, measured ${e.labsWhen}` },
              { label: QR.cite('contrast', 'kidney').source, text: QR.cite('contrast', 'kidney').text },
              { label: 'Exam', text: `${e.exam}, ${e.when}, for ${e.indication.toLowerCase()}` },
            ],
            draft: `${e.patient}’s eGFR is ${v}. Below 30, our policy is that the radiologist approves each case. My decision: `,
            source: 'Laboratory result and contrast policy' });
        }
      }
      if (/^MRI/.test(e.exam) && e.implant) {
        out.push({ check: 'implant', question: 'Is it safe to scan with this implant?', asker: 'MRI technologist', outcome: 'decide', to: 'MRI technologist',
          basis: [
            { label: 'On record for ' + e.patient, text: e.implant },
            { label: 'Exam', text: `${e.exam}, ${e.when}` },
          ],
          draft: 'I have reviewed the implant details. Scanning conditions: ',
          source: 'Patient record' });
      }
      return out;
    },

    queued(e) {
      const out = [{ check: 'eta', question: 'When will it be read?', asker: e.orderedBy, outcome: 'sent', to: e.orderedBy,
        message: `${e.patient}’s ${e.exam} is done. It is number ${e.queuePos} in the reading queue, about ${e.waitMin} minutes. You will get the result as soon as it is signed.`,
        source: 'Reading queue' }];
      if (e.neededBy) {
        out.push({ check: 'needed-sooner', question: 'Can it be read before it is needed?', asker: e.neededFor, outcome: 'decide', to: e.neededFor,
          basis: [
            { label: 'Deadline on record', text: `${e.patient} has ${e.neededBy}` },
            { label: 'Exam status', text: `${e.exam}: images done, number ${e.queuePos} in the queue` },
          ],
          draft: `${e.patient}’s ${e.exam} will be read before ${e.neededBy}. I can go through it with you at `,
          source: 'Operating room schedule and reading queue' });
      }
      return out;
    },

    preliminary(e) {
      return [{ check: 'unsigned', question: 'What does it show?', asker: e.orderedBy, outcome: 'sent', to: e.orderedBy,
        message: `${e.patient}’s ${e.exam} has a preliminary read that is not signed yet, so it cannot be shared. The signed report will be sent to you automatically.`,
        source: 'Reading queue' }];
    },

    signed(e) {
      const out = [{ check: 'result', question: 'What does it show?', asker: e.orderedBy, outcome: 'sent', to: e.orderedBy,
        message: `${e.patient}’s ${e.exam} was signed ${e.signedAt}. Impression, word for word: “${impression(e)}”`,
        source: 'Signed report, ' + e.signedAt }];
      const rec = sentences(impression(e)).filter((s) => /recommend|follow-up/i.test(s));
      if (rec.length) {
        out.push({ check: 'follow-up', question: 'Does anything need doing?', asker: e.orderedBy, outcome: 'sent', to: e.orderedBy,
          message: `The signed report for ${e.patient} includes a recommendation, word for word: “${[...new Set(rec)].join(' ')}” QuietRead will check that it has been booked.`,
          source: 'Signed report, ' + e.signedAt });
      }
      return out;
    },
  };

  QR.foresee = function () {
    const items = [];
    for (const e of QR.exams) {
      for (const it of (CHECKS[e.status] ? CHECKS[e.status](e) : [])) {
        items.push(Object.assign({ key: `${e.patient}|${it.check}`, patient: e.patient, exam: e.exam, stage: e.status }, it));
      }
    }
    return items;
  };
})();
