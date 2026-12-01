/* QuietRead demo data: a mock worklist, call schedule, scheduling and logs.
 * Written to look like a real department's, but every patient, clinician and report here is fictional.
 * In a real deployment these come from the hospital's systems.
 */
(function () {
  const QR = (window.QR = window.QR || {});

  /* The worklist. status follows the order's journey:
   * ordered -> scheduled -> queued (images done, waiting to be read) -> preliminary (resident read) -> signed */
  QR.exams = [
    { patient: 'Ivan Petrov', mrn: '40718823', acc: 'CT26-0418822', exam: 'CT abdomen and pelvis with contrast', proc: 'CT ABDOMEN PELVIS W CONTRAST', loc: 'ED bay 7', priority: 'STAT',
      status: 'ordered', when: 'not scheduled yet', orderedBy: 'ED attending, Dr. Evans', indication: 'Suspected kidney stone', auth: 'not required for an emergency exam' },
    { patient: 'Aisha Rahman', mrn: '51290476', acc: 'MR26-0207719', exam: 'MRI lumbar spine', proc: 'MRI LUMBAR SPINE WO CONTRAST', loc: 'Outpatient', priority: 'Routine',
      status: 'ordered', when: 'not scheduled yet', orderedBy: 'Family medicine, Dr. Silva', indication: 'Pain', auth: 'pending with the insurer since November 24' },
    { patient: 'Peter Larsen', mrn: '33847102', acc: 'CT26-0418790', exam: 'CT angiogram chest', proc: 'CTA CHEST PE PROTOCOL', loc: '5 East bed 4', priority: 'ASAP',
      status: 'scheduled', when: 'today at 16:00', contrast: true, orderedBy: 'Hospitalist, Dr. Okonkwo', indication: 'Suspected lung clot',
      labs: { eGFR: 26, creatinine: 2.4 }, labsWhen: 'today at 06:10', auth: 'not required for an inpatient exam', reader: 'Dr. Rossi' },
    { patient: 'Grace Kim', mrn: '62011935', acc: 'CT26-0418865', exam: 'CT abdomen and pelvis with contrast', proc: 'CT ABDOMEN PELVIS W CONTRAST', loc: 'Outpatient', priority: 'Routine',
      status: 'scheduled', when: 'tomorrow at 09:00', contrast: true, orderedBy: 'General surgery clinic', indication: 'Suspected appendicitis',
      labs: { eGFR: 71, creatinine: 0.9 }, labsWhen: 'November 27', auth: 'approved', reader: 'Dr. Nguyen' },
    { patient: 'Ruth Mensah', mrn: '28466190', acc: 'MR26-0207744', exam: 'MRI lumbar spine', proc: 'MRI LUMBAR SPINE WO CONTRAST', loc: 'Outpatient', priority: 'Routine',
      status: 'scheduled', when: 'today at 14:25', orderedBy: 'Orthopedics clinic', indication: 'Left leg weakness, possible nerve root compression',
      implant: 'Dual-chamber pacemaker implanted in 2021. Card says MR conditional. Model not yet on file.', auth: 'approved', reader: 'Dr. Patel' },
    { patient: 'Denise Okafor', mrn: '47730258', acc: 'MR26-0207751', exam: 'MRI brain', proc: 'MRI BRAIN W WO CONTRAST', loc: 'Outpatient', priority: 'Routine',
      status: 'scheduled', when: 'today at 14:30', orderedBy: 'Scheduling', indication: 'New headaches with visual change', auth: 'approved', reader: 'Dr. Patel' },
    { patient: 'Carol Jensen', mrn: '58140937', acc: 'CT26-0418871', exam: 'CT chest', proc: 'CT CHEST WO CONTRAST LOW DOSE', loc: 'Outpatient', priority: 'Routine',
      status: 'scheduled', when: 'today at 15:10', orderedBy: 'Pulmonology clinic', indication: 'Follow-up of a lung nodule', auth: 'approved', reader: 'Dr. Rossi' },
    { patient: 'Mateo Garcia', mrn: '63927715', acc: 'MR26-0207760', exam: 'MRI brain', proc: 'MRI BRAIN WO CONTRAST', loc: 'Outpatient', priority: 'Routine',
      status: 'scheduled', when: 'today at 14:50', orderedBy: 'Neurology clinic', indication: 'Seizure, first episode', auth: 'approved', reader: 'Dr. Patel' },
    { patient: 'Robert Chen', mrn: '19553784', acc: 'CT26-0418701', exam: 'CT abdomen and pelvis', proc: 'CT ABDOMEN PELVIS W CONTRAST', loc: '4 West bed 12', priority: 'Routine',
      status: 'queued', when: 'today at 12:10', queuePos: 4, waitMin: 40, orderedBy: '4 West RN', indication: 'Abdominal pain before planned hernia repair',
      neededBy: 'his case at 15:00', neededFor: 'General surgery, Dr. Mensah', reader: 'Dr. Nguyen' },
    { patient: 'Samuel Ortiz', mrn: '70124466', acc: 'CT26-0418733', exam: 'CT chest', proc: 'CT CHEST W CONTRAST', loc: 'Oncology clinic', priority: 'Routine',
      status: 'queued', when: 'today at 12:40', queuePos: 6, waitMin: 60, orderedBy: 'Thoracic oncology clinic', indication: 'Restaging of lung adenocarcinoma',
      outside: 'An outside CT chest dated March 9 is still in the import queue', reader: 'Dr. Rossi' },
    { patient: 'Helen Novak', mrn: '55091327', acc: 'XR26-1190412', exam: 'chest X-ray', proc: 'XR CHEST 2 VIEWS', loc: '4 East bed 3', priority: 'ASAP',
      status: 'preliminary', when: 'today at 11:55', orderedBy: 'Hospitalist, Dr. Reyes', indication: 'Cough and fever', prelimBy: 'the chest resident', reader: 'Dr. Rossi' },
    { patient: 'Maria Alvarez', mrn: '36628405', acc: 'CT26-0418344', exam: 'CT chest', proc: 'CT CHEST WO CONTRAST', loc: 'Outpatient', priority: 'Routine',
      status: 'signed', when: 'yesterday at 15:20', signedAt: 'today at 10:42', signedBy: 'Dr. Rossi', orderedBy: 'Family medicine, Dr. Singh', indication: 'Persistent cough',
      outside: 'An outside chest X-ray dated March 14, 2024 was imported yesterday',
      report: 'EXAM: CT chest without contrast. CLINICAL HISTORY: Cough for eight weeks. Former smoker. COMPARISON: Outside chest radiograph dated 03/14/2024. TECHNIQUE: Helical images of the chest without intravenous contrast. FINDINGS: Lungs: 7 mm solid nodule in the right upper lobe (series 3, image 41). Mild centrilobular emphysema. No consolidation. Mediastinum: No enlarged lymph nodes. Pleura: No effusion. IMPRESSION: 7 mm solid right upper lobe nodule. Recommend follow-up CT chest in 6 to 12 months, per Fleischner Society guidelines. Mild emphysema.' },
    { patient: 'Omar Haddad', mrn: '44917260', acc: 'MR26-0207502', exam: 'MRI left knee', proc: 'MRI KNEE LEFT WO CONTRAST', loc: 'Outpatient', priority: 'Routine',
      status: 'signed', when: 'yesterday at 17:05', signedAt: 'today at 08:20', signedBy: 'Dr. Lindqvist', orderedBy: 'Orthopedics PA', indication: 'Twisting injury, possible ligament tear',
      report: 'EXAM: MRI left knee without contrast. CLINICAL HISTORY: Twisting injury playing soccer. Medial joint line pain. COMPARISON: Left knee radiographs dated 11/27/2026. TECHNIQUE: Multiplanar, multisequence images of the left knee. FINDINGS: Menisci: Complex tear of the posterior horn of the medial meniscus. Lateral meniscus intact. Ligaments: Anterior cruciate ligament intact. Posterior cruciate and collateral ligaments intact. Other: Small joint effusion. No fracture. IMPRESSION: Complex tear of the posterior horn of the medial meniscus. Anterior cruciate ligament intact.' },
    { patient: 'James Whitfield', mrn: '60382219', acc: 'CT26-0418512', exam: 'CT head', proc: 'CT HEAD WO CONTRAST', loc: 'ED bay 2', priority: 'STAT',
      status: 'signed', when: 'today at 09:15', signedAt: 'today at 09:50', signedBy: 'Dr. Patel', orderedBy: 'ED attending, Dr. Evans', indication: 'Ground-level fall with head strike',
      report: 'EXAM: CT head without contrast. CLINICAL HISTORY: Ground-level fall with head strike. COMPARISON: None. TECHNIQUE: Axial images of the head without intravenous contrast. FINDINGS: No acute intracranial hemorrhage, mass effect or midline shift. Left parietal scalp hematoma. No skull fracture. Mild chronic small vessel ischemic change. IMPRESSION: No acute intracranial abnormality. Left parietal scalp hematoma.' },
    { patient: 'Linda Park', mrn: '25774038', acc: 'MR26-0207466', exam: 'MRI liver', proc: 'MRI ABDOMEN W WO CONTRAST, LIVER', loc: 'Outpatient', priority: 'Routine',
      status: 'signed', when: 'yesterday at 11:30', signedAt: 'yesterday at 16:30', signedBy: 'Dr. Nguyen', orderedBy: 'Hepatology clinic', indication: 'Cirrhosis, surveillance',
      report: 'EXAM: MRI abdomen with and without contrast, liver protocol. CLINICAL HISTORY: Cirrhosis due to hepatitis C. Surveillance. COMPARISON: MRI abdomen dated 05/22/2026. TECHNIQUE: Multiphase contrast-enhanced MRI of the abdomen. FINDINGS: Liver: Cirrhotic morphology. 18 mm observation in segment 6 with nonrim arterial phase hyperenhancement and an enhancing capsule, without washout. New since the prior exam. Patent portal vein. Other: Mild splenomegaly. No ascites. IMPRESSION: 18 mm segment 6 observation, LI-RADS 4, probably hepatocellular carcinoma. Recommend discussion at the multidisciplinary liver tumor board.' },
    { patient: 'Tariq Aziz', mrn: '38206651', acc: 'CT26-0418644', exam: 'CT head', proc: 'CT HEAD WO CONTRAST', loc: 'ED bay 5', priority: 'STAT',
      status: 'signed', when: 'today at 11:30', signedAt: 'today at 11:52', signedBy: 'Dr. Patel', orderedBy: 'ED attending, Dr. Evans', indication: 'Confusion after a fall, on apixaban',
      report: 'EXAM: CT head without contrast. CLINICAL HISTORY: Confusion after a fall. On apixaban. COMPARISON: None. TECHNIQUE: Axial images of the head without intravenous contrast. FINDINGS: Acute left convexity subdural hematoma measuring up to 9 mm in thickness, with 4 mm of rightward midline shift. No skull fracture. IMPRESSION: Acute left convexity subdural hematoma, 9 mm, with 4 mm of rightward midline shift. Critical result communicated to Dr. Evans at 11:54.' },
  ];

  /* The protocol assigned to each scheduled exam, keyed by accession. A missing entry means nobody has protocoled it yet. */
  QR.protocols = {
    'CT26-0418790': { name: 'CT pulmonary angiogram', by: 'Dr. Rossi' },
    'CT26-0418865': { name: 'CT abdomen and pelvis with intravenous contrast, portal venous phase', by: 'Dr. Nguyen' },
    'MR26-0207744': { name: 'MRI lumbar spine, routine, without contrast', by: 'Dr. Patel' },
    'CT26-0418871': { name: 'Lung nodule follow-up, low-dose CT chest without contrast', by: 'automatic protocoling' },
    'MR26-0207760': { name: 'MRI brain, seizure protocol, without contrast', by: 'Dr. Patel' },
  };

  /* Contrast reactions on record, keyed by record number. */
  QR.reactions = {
    '40718823': { agent: 'iodinated', severity: 'minor', text: 'Hives after iodinated contrast for a CT in March 2023, treated with an antihistamine.' },
    '47730258': { agent: 'gadolinium', severity: 'minor', text: 'Hives and itching after gadolinium contrast for an MRI in June 2024, settled with an antihistamine.' },
    '51290476': { agent: 'iodinated', severity: 'major', text: 'Bronchospasm and low blood pressure after iodinated contrast for a CT in 2019, treated in the emergency department.' },
  };

  /* What the chart holds that a radiologist looks up while reporting, keyed by accession.
   * Each entry: [when, what, where it is recorded, why it matters for this exam (optional)]. */
  QR.charts = {
    'CT26-0418733': {   // Samuel Ortiz, CT chest, restaging of lung adenocarcinoma
      surgery: [['04/18/2025', 'Right upper lobectomy with mediastinal lymph node dissection', 'Operative note, thoracic surgery']],
      radiation: [['09/02 to 09/13/2025', 'Stereotactic radiation to a left lower lobe nodule, 50 Gy in 5 fractions', 'Radiation oncology summary', 'Expect scarring in the left lower lobe']],
      meds: [['Since 10/2025', 'Pembrolizumab every 3 weeks', 'Oncology medication list', 'Can cause lung inflammation'], ['Current', 'Apixaban', 'Medication list']],
      immune: [['Current', 'On immunotherapy. Not neutropenic.', 'Oncology note, 11/23/2026']],
      devices: [['06/2025', 'Right chest port', 'Procedure note']],
      labs: [['11/30/2026 07:40', 'Total white cell count 6.8. Differential: neutrophils 61%, lymphocytes 28%.', 'Laboratory'], ['11/30/2026 07:40', 'BNP 88 pg/mL', 'Laboratory'], ['11/30/2026 07:40', 'Creatinine 0.9, eGFR 84', 'Laboratory']],
      priors: [['08/21/2026', 'CT chest with contrast (most recent of the same exam): stable post-surgical change. 6 mm left lower lobe nodule, unchanged.', 'Signed report, Dr. Rossi'],
        ['10/02/2026', 'CT abdomen and pelvis: the lung bases show a 4 mm right lower lobe nodule.', 'Signed report, Dr. Nguyen', 'Overlapping exam that reported a nodule not on the older chest CT'],
        ['05/30/2026', 'PET/CT: no abnormal uptake', 'Signed report'], ['03/09/2026', 'Outside CT chest: still in the import queue', 'Image exchange']],
      micro: [],
    },
    'CT26-0418701': {   // Robert Chen, CT abdomen and pelvis
      surgery: [['2019', 'Laparoscopic appendectomy', 'Surgical history'], ['Planned today', 'Open repair of an incisional hernia', 'Operating room schedule']],
      radiation: [],
      meds: [['Current', 'Heparin infusion', 'Medication administration record', 'Anticoagulated: bleeding is possible'], ['Since 2023', 'Amiodarone', 'Medication list', 'Can make the liver appear dense on CT'], ['Current', 'Metformin', 'Medication list']],
      immune: [['Current', 'Type 2 diabetes. No immunosuppression.', 'Admission note']],
      devices: [],
      labs: [['11/30/2026 11:20', 'Total white cell count 15.9. Differential: neutrophils 86%.', 'Laboratory', 'Rising: 11.2 yesterday'], ['11/30/2026 11:20', 'Lactate 2.6 mmol/L', 'Laboratory'], ['11/30/2026 06:00', 'Creatinine 1.0, eGFR 78', 'Laboratory']],
      priors: [['02/11/2026', 'CT abdomen and pelvis: incisional hernia containing small bowel, no obstruction.', 'Signed report, Dr. Nguyen']],
      micro: [['11/30/2026', 'Blood cultures drawn, pending', 'Microbiology']],
    },
    'XR26-1190412': {   // Helen Novak, portable chest X-ray
      surgery: [],
      radiation: [],
      meds: [['Current', 'Piperacillin-tazobactam', 'Medication administration record']],
      immune: [['Current', 'On prednisone 20 mg daily for rheumatoid arthritis', 'Medication list', 'Immunosuppressed']],
      devices: [['11/30/2026 10:30', 'Right internal jugular central line placed', 'Procedure note', 'Check the tip position'], ['11/29/2026', 'Nasogastric tube', 'Nursing record', 'Check the tip position']],
      labs: [['11/30/2026 06:10', 'Total white cell count 17.4. Differential: neutrophils 90%.', 'Laboratory'], ['11/30/2026 06:10', 'BNP 1,240 pg/mL', 'Laboratory', 'Raised']],
      priors: [['11/29/2026', 'Chest X-ray (most recent of the same exam): right lower lobe opacity, small right effusion.', 'Signed report, Dr. Rossi']],
      micro: [['11/29/2026', 'Sputum culture, bacterial: Streptococcus pneumoniae', 'Microbiology'], ['11/29/2026', 'Blood cultures, bacterial: no growth at 24 hours', 'Microbiology'],
        ['11/29/2026', 'Fungal blood tests: beta-D-glucan and galactomannan negative', 'Microbiology']],
    },
    'CT26-0418871': {   // Carol Jensen, CT chest, protocoled automatically as a nodule follow-up
      surgery: [['06/2022', 'Left breast lumpectomy with sentinel node biopsy', 'Operative note, breast surgery']],
      radiation: [['08 to 09/2022', 'Whole left breast radiation, 42.5 Gy', 'Radiation oncology summary', 'Left anterior lung lies in the field']],
      meds: [['Since 2022', 'Anastrozole', 'Medication list'], ['Since 01/2026', 'Nitrofurantoin, nightly', 'Medication list', 'Can cause lung scarring with long use']],
      immune: [['Current', 'No immunosuppression recorded.', 'Problem list']],
      devices: [],
      labs: [['10/14/2026', 'Connective tissue disease markers: ANA positive at 1:320. Rheumatoid factor, anti-Scl-70 and anti-Jo-1 negative.', 'Laboratory', 'Ordered for suspected connective tissue disease'],
        ['10/14/2026', 'Total white cell count 7.1, normal differential. BNP 64 pg/mL.', 'Laboratory']],
      priors: [['11/20/2025', 'CT chest (most recent of the same exam): 5 mm right middle lobe nodule. Subpleural reticulation at both lung bases, possible early interstitial lung disease.', 'Signed report, Dr. Rossi', 'Mentions interstitial lung disease'],
        ['03/15/2025', 'Cardiac CT for calcium score: mild coronary calcification. Lungs only partly included, no nodule described.', 'Signed report, Dr. Adeyemi']],
      micro: [],
    },
  };

  /* One named section of a structured report, such as IMPRESSION or COMPARISON. */
  QR.section = (report, name) => {
    const m = (report || '').match(new RegExp(name + ':\\s*(.*?)(?=\\s+[A-Z][A-Z ]{3,}:|$)'));
    return m ? m[1].trim() : '';
  };

  /* Today's schedule. */
  QR.rota = [
    { area: 'neuro', who: 'Dr. Patel', shift: '08:00 to 17:00', pager: '24410' },
    { area: 'body', who: 'Dr. Nguyen', shift: '08:00 to 17:00', pager: '24420' },
    { area: 'chest', who: 'Dr. Rossi', shift: '08:00 to 17:00', pager: '24430' },
    { area: 'cardiac', who: 'Dr. Adeyemi', shift: '07:00 to 16:00', pager: '24440' },
    { area: 'musculoskeletal', who: 'Dr. Lindqvist', shift: '08:00 to 17:00', pager: '24450' },
    { area: 'on call tonight', who: 'Dr. Kim', shift: '17:00 to 07:00', pager: '24400' },
    { area: 'MR safety officer', who: 'M. Tanaka', shift: '07:00 to 15:30', pager: '24455' },
  ];

  QR.slots = { CT: 'today at 15:40 on CT 3', MRI: 'tomorrow at 07:20 on MR 1', ultrasound: 'today at 16:10', 'X-ray': 'now, as a walk-in' };
  QR.equipment = { down: 'CT 2 is down for a tube replacement until about 15:00.', use: 'Send patients to CT 1 or CT 3. MR 1 and MR 2 are running.' };
  QR.conferences = [
    { match: /thora|lung|chest/i, text: 'Thoracic tumor board meets Thursday at 07:00 in conference room B.' },
    { match: /liver|gi|gastro|colorectal|hepat/i, text: 'Gastrointestinal tumor board meets Wednesday at 12:00.' },
    { match: /neuro|brain/i, text: 'Neuro-oncology conference meets Friday at 08:00.' },
  ];
  QR.criticalLog = [
    { patient: 'Tariq Aziz', text: 'Dr. Patel called Dr. Evans in the emergency department at 11:54, two minutes after signing. Dr. Evans read the result back.' },
  ];
  QR.breaks = ['14:30', '15:15']; // when the radiologist next stops between cases

  /* One afternoon of questions, worded the way they arrive. at = minutes after 13:00.
   * role: staff (signed in to the hospital system, so verified) or public.
   * heads = the foreseen question (patient | check, see journey.js) that makes this one unnecessary. */
  QR.script = [
    { at: 4, via: 'chat', caller: '4 West RN', role: 'staff', text: 'Has the CT abdomen/pelvis on Robert Chen in bed 12 been read yet?', heads: 'Robert Chen|eta' },
    { at: 11, via: 'phone', caller: 'Hospitalist, Dr. Okonkwo', role: 'staff', text: 'Peter Larsen has an eGFR of 26 this morning. Can he still get contrast for the CTA chest?', heads: 'Peter Larsen|contrast' },
    { at: 16, via: 'chat', caller: 'CT tech, CT 3', role: 'staff', text: 'Only access is a 22 gauge in the right hand. PE study wants 5 mL a second. OK to inject?' },
    { at: 19, via: 'phone', caller: 'Family medicine, Dr. Singh', role: 'staff', text: 'I’m looking at Maria Alvarez’s chest CT. It mentions a 7 mm nodule. Does she need any follow-up?', heads: 'Maria Alvarez|follow-up' },
    { at: 26, via: 'chat', caller: 'Scheduling', role: 'staff', text: 'What time is Denise Okafor’s MRI brain today?', heads: 'Denise Okafor|time' },
    { at: 33, via: 'phone', caller: 'ED charge nurse', role: 'staff', text: 'Code stroke in the ED, last known well 40 minutes ago. CT head and CTA are coming over, we need a read right away.' },
    { at: 38, via: 'phone', caller: 'ED attending, Dr. Evans', role: 'staff', text: 'James Whitfield’s CT head report says left parietal scalp hematoma, but the injury is on the right. Can that be addended?' },
    { at: 41, via: 'phone', caller: 'Orthopedics PA', role: 'staff', text: 'What did the MRI report say for Omar Haddad’s left knee? Is the ACL torn?', heads: 'Omar Haddad|result' },
    // Three different teams ask routine questions about one patient. None says "urgent". Together they are a worry signal.
    { at: 44, via: 'phone', caller: '4 West resident', role: 'staff', text: 'Is the CT report on Robert Chen ready? His pain is getting worse and his white count is up.' },
    { at: 48, via: 'chat', caller: '4 East RN', role: 'staff', text: 'What does Helen Novak’s chest X-ray show? Team is asking on rounds.', heads: 'Helen Novak|unsigned' },
    { at: 51, via: 'chat', caller: 'Pharmacy, 4 West', role: 'staff', text: 'Is the CT for Robert Chen finished? Holding his heparin until it’s read.' },
    { at: 55, via: 'phone', caller: 'Family medicine, Dr. Silva', role: 'staff', text: '34-year-old with right lower quadrant pain, suspected appendicitis. Which study should I order, with or without contrast?' },
    { at: 58, via: 'chat', caller: 'Physical therapy, 4 West', role: 'staff', text: 'Is Robert Chen’s scan report ready? Need to know if he is cleared to mobilize.' },
    { at: 63, via: 'phone', caller: 'Patient’s daughter', role: 'public', text: 'I’m calling about my mother, Maria Alvarez. Can you tell me what her CT showed?' },
    { at: 70, via: 'chat', caller: 'Neurology clinic', role: 'staff', text: 'Who is reading neuro today?' },
    { at: 78, via: 'phone', caller: 'General surgery, Dr. Mensah', role: 'staff', text: 'Can I come down and go over Robert Chen’s CT with the body radiologist before his case at three?', heads: 'Robert Chen|needed-sooner' },
    { at: 86, via: 'phone', caller: 'MRI tech, MR 2', role: 'staff', text: 'Ruth Mensah is on the table in MR 2 and her card says MR-conditional pacemaker. Cardiology hasn’t been called. Can we scan?', heads: 'Ruth Mensah|implant' },
    { at: 90, via: 'chat', caller: 'Thoracic oncology clinic', role: 'staff', text: 'Can you review three cases for thoracic tumor board on Thursday?' },
    { at: 94, via: 'phone', caller: 'Hepatology clinic', role: 'staff', text: 'Linda Park’s MRI says LI-RADS 4. What does that mean and what do I do next?' },
    { at: 101, via: 'chat', caller: 'CT tech, CT 1', role: 'staff', text: 'Contrast extravasation, left antecubital, about 60 mL. Arm is tense. What now?' },
  ];

  /* Questions a radiologist told us they get, one group per bucket, for trying the coordinator live. */
  QR.samples = [
    { bucket: 'Results', items: [
      ['Oncology clinic', 'staff', 'Has the CT from this morning on Samuel Ortiz been read? When will it be read?'],
      ['Oncology clinic', 'staff', 'Samuel Ortiz is sitting in clinic. Can you read his CT now?'],
      ['4 East resident', 'staff', 'Is there a prelim or wet read on Helen Novak’s chest X-ray?'],
      ['ED resident', 'staff', 'What did the report say for James Whitfield?'],
      ['Urology clinic', 'staff', 'What does Bosniak IIF mean, and what do I do next?'],
      ['Oncology clinic', 'staff', 'Were the outside images uploaded for Samuel Ortiz? Was it compared to the outside CT?'],
      ['Family medicine', 'staff', 'Who read Maria Alvarez’s CT? I want to talk to them.'],
      ['ED nurse', 'staff', 'Did anyone call about the critical finding on Tariq Aziz?'],
      ['Patient', 'public', 'When will I get my results? Can someone explain my report?'],
    ] },
    { bucket: 'Ordering', items: [
      ['ED resident', 'staff', 'With or without contrast for suspected kidney stone?'],
      ['Cardiology clinic', 'staff', 'CCTA, stress test or cardiac MRI for stable chest pain?'],
      ['GI clinic', 'staff', 'Which order do I pick for MR enterography?'],
      ['Family medicine', 'staff', 'I ordered the wrong thing. How do I fix it?'],
      ['Family medicine', 'staff', 'Does Aisha Rahman’s MRI need prior auth?'],
      ['Neurology clinic', 'staff', 'Can they get scanned today? What is the earliest MRI slot?'],
      ['Family medicine', 'staff', 'Patient is claustrophobic and needs sedation. What do I order?'],
      ['OB clinic', 'staff', 'Patient is pregnant. Is CT ok?'],
    ] },
    { bucket: 'Contrast and MR safety', items: [
      ['Hospitalist', 'staff', 'eGFR is 28. Can they get iodinated contrast?'],
      ['Hospitalist', 'staff', 'Contrast allergy. Do they need premed? Which regimen, what timing?'],
      ['Family medicine', 'staff', 'Do we hold metformin?'],
      ['Oncology clinic', 'staff', 'Last creatinine was 4 months ago. Is that ok?'],
      ['Neurology clinic', 'staff', 'Patient has a neurostimulator. Can they have MRI?'],
      ['MRI tech', 'staff', 'Insulin pump or CGM, can it go in the scanner?'],
    ] },
    { bucket: 'Technologists', items: [
      ['CT tech', 'staff', 'Can you tell me the protocol to be used for Peter Larsen?'],
      ['MRI tech', 'staff', 'Can you enter the protocol for Denise Okafor?'],
      ['CT tech', 'staff', 'Prior history of minor or major contrast reaction for CECT on Ivan Petrov?'],
      ['MRI tech', 'staff', 'Prior history of contrast reaction for CEMR on Denise Okafor?'],
      ['CT tech', 'staff', 'Any prior contrast reaction for Aisha Rahman?'],
      ['CT tech', 'staff', 'Carol Jensen is autoprotocoled as a lung nodule follow-up, but she has breast cancer and ILD. Should we do an HRCT?'],
      ['MRI tech', 'staff', 'Can you look at the orbital X-rays on Mateo Garcia for a foreign body before his MRI?'],
      ['CT tech', 'staff', 'HR is 78 for CCTA. More metoprolol?'],
      ['CT tech', 'staff', 'BP is 95. Can I still give nitro?'],
      ['MRI tech', 'staff', 'Can you check the images on Denise Okafor before she gets off the table?'],
      ['MRI tech', 'staff', 'Do we need extra sequences? Can I add an MRCP?'],
      ['MRI tech', 'staff', 'Patient can’t hold breath and keeps moving. What do I switch to?'],
      ['CT tech', 'staff', 'Scanner is down. Where do I send the patient?'],
      ['CT tech', 'staff', 'Patient got hives after contrast.'],
    ] },
    { bucket: 'Radiologist, while reporting', items: [
      ['Radiologist', 'staff', 'Any surgical notes on Samuel Ortiz?'],
      ['Radiologist', 'staff', 'Has Samuel Ortiz had radiation therapy? What date and region?'],
      ['Radiologist', 'staff', 'Any medication on Samuel Ortiz that could cause drug toxicity in the chest?'],
      ['Radiologist', 'staff', 'Any medication on Robert Chen that matters for his abdomen CT?'],
      ['Radiologist', 'staff', 'Is Helen Novak immunocompromised?'],
      ['Radiologist', 'staff', 'What lines, tubes and devices does Helen Novak have for this portable chest X-ray?'],
      ['Radiologist', 'staff', 'Lab values for Helen Novak: BNP and TLC/DLC?'],
      ['Radiologist', 'staff', 'Connective tissue disease markers for Carol Jensen?'],
      ['Radiologist', 'staff', 'Prior reports for Samuel Ortiz, same region or overlapping?'],
      ['Radiologist', 'staff', 'Any sputum culture or blood tests on Helen Novak, fungal or bacterial?'],
      ['Family medicine', 'staff', 'I’m at the reading room door. Can I discuss a case with the radiologist?'],
      ['Radiologist', 'staff', 'Page the ordering physician about a critical finding on Helen Novak.'],
      ['Radiologist', 'staff', 'Document that I communicated the critical finding on Helen Novak.'],
    ] },
    { bucket: 'Logistics', items: [
      ['Cardiology clinic', 'staff', 'Who is reading cardiac today? Who is on call tonight?'],
      ['Oncology clinic', 'staff', 'Can you do a formal second read of this outside study?'],
      ['Surgery resident', 'staff', 'Can I come down and look at images with you?'],
      ['Radiology resident', 'staff', 'PACS is slow and dictation isn’t working.'],
      ['Front desk', 'staff', 'Patient wants a CD of their images.'],
      ['Radiology resident', 'staff', 'Where is the template for a liver MRI?'],
    ] },
  ];
})();
