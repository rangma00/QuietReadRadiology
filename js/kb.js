/* QuietRead knowledge base: the documents the coordinator answers from.
 *
 * SAMPLE DOCUMENTS WRITTEN FOR THE DEMO. They are not clinical guidance. A real deployment loads the
 * department's own protocol book, contrast policy, MR safety policy and order guide, and quotes those.
 * The coordinator never answers a policy question from anywhere else.
 */
(function () {
  const QR = (window.QR = window.QR || {});

  QR.kb = {
    protocol: { title: 'Protocol book', sections: {
      'power-injection': { title: 'Power injection', text: 'A 20-gauge or larger line in an antecubital or large forearm vein is needed for 3 mL a second or faster. A 22-gauge line: no faster than 3 mL a second. Hand or wrist veins: no faster than 1.5 mL a second. If the study needs a faster rate, place a new line or ask the radiologist.' },
      ccta: { title: 'Coronary CT angiogram preparation', text: 'Target heart rate is under 65 beats a minute. If it is above target and systolic blood pressure is 100 or more, give further beta-blocker under the standing order. Nitroglycerin under the tongue only if systolic blood pressure is 100 or more. Outside these limits, the radiologist decides.' },
      'add-ons': { title: 'Adding sequences or phases', text: 'A delayed phase may be added by the technologist for a renal mass or hematuria protocol. Adding MRCP, extra sequences or extra phases outside the assigned protocol needs the radiologist’s approval.' },
      motion: { title: 'Patient cannot hold breath or keeps moving', text: 'MRI: switch to free-breathing or respiratory-triggered sequences (radial T1, single-shot T2) and keep to the key sequences. CT: use the fastest pitch with shallow breathing. If motion still spoils the images, tell the radiologist which sequences were obtained.' },
      hrct: { title: 'High-resolution CT for diffuse lung disease', text: 'Thin sections without contrast, supine in full inspiration, with expiratory and prone images as needed. Used for suspected or known interstitial lung disease.' },
      'nodule-fu': { title: 'Lung nodule follow-up', text: 'Low-dose CT chest without contrast. Not suited to assessing interstitial lung disease.' },
      'ct-stone': { title: 'CT abdomen and pelvis, kidney stone', text: 'No oral or intravenous contrast. Low-dose technique.' },
      'ct-appendix': { title: 'CT abdomen and pelvis, suspected appendicitis (adult)', text: 'Intravenous contrast, portal venous phase. No oral contrast.' },
      'ct-pe': { title: 'CT pulmonary angiogram', text: 'Intravenous contrast at 4 to 5 mL a second through a 20-gauge or larger antecubital line.' },
      'ct-dissection': { title: 'CT angiogram for aortic dissection', text: 'Chest, abdomen and pelvis. A non-contrast pass, then arterial phase, with ECG gating of the chest where available.' },
    } },

    contrast: { title: 'Contrast policy', sections: {
      kidney: { title: 'Kidney function', text: 'Iodinated contrast: with an eGFR of 30 or above, contrast may be given. With an eGFR below 30 and not on dialysis, the radiologist approves each case and hydration is considered. On dialysis, contrast may be given and dialysis does not need to be rescheduled. Gadolinium: group II agents may be given at any eGFR; below 30 or on dialysis the radiologist confirms the agent.' },
      'lab-age': { title: 'How recent the blood test must be', text: 'A creatinine or eGFR is needed within 30 days for stable outpatients with risk factors, and within 48 hours for inpatients. An older result must be repeated before contrast.' },
      premed: { title: 'Contrast allergy and premedication', text: 'A previous allergic-like reaction to the same class of contrast needs premedication. Standard: an oral steroid at 13, 7 and 1 hours before, with an antihistamine 1 hour before. Urgent: an accelerated intravenous regimen, ordered by the radiologist. After a severe reaction, discuss a different study with the radiologist. A shellfish or iodine allergy alone needs no premedication.' },
      metformin: { title: 'Metformin', text: 'No need to stop metformin if the eGFR is 30 or above and there is no acute kidney injury. If the eGFR is below 30, or there is acute kidney injury, hold it at the time of contrast and for 48 hours after, and restart once kidney function has been rechecked.' },
      pregnancy: { title: 'Pregnancy and breastfeeding', text: 'Pregnancy: ultrasound or MRI without gadolinium first, where they can answer the question. CT is used when the benefit outweighs the risk, after discussion with the radiologist. Gadolinium is avoided in pregnancy. Breastfeeding: there is no need to stop after iodinated or gadolinium contrast.' },
      extravasation: { title: 'Contrast extravasation', text: 'Stop the injection. Raise the limb. Apply a cold compress. Check pulse, sensation and skin. The radiologist examines the patient. Ask for surgical review if there is blistering, worsening pain, altered sensation or poor circulation. Document it and give the patient the aftercare sheet.' },
      reaction: { title: 'Contrast reaction', text: 'Call the radiologist to the scanner immediately and follow the reaction card. Do not leave the patient.' },
    } },

    mr: { title: 'MR safety policy', sections: {
      implants: { title: 'Implants and metal', text: 'Any active or metallic implant needs its make and model, checked against the manufacturer’s MR conditions. Pacemakers and defibrillators: MR-conditional systems only, with cardiology programming before and after, and monitoring during the scan. Neurostimulators, cochlear implants and aneurysm clips are scanned only when documentation confirms the model and its conditions. Shrapnel or metal near the eye needs orbit X-rays first. The MR safety officer approves every implant scan.' },
      pumps: { title: 'Insulin pumps and glucose monitors', text: 'Insulin pumps and continuous glucose monitors must be removed before the patient enters the scanner room. They are not scanned.' },
      sedation: { title: 'Claustrophobia and sedation', text: 'First choice is an oral anxiolytic prescribed by the referring clinician, taken 30 to 60 minutes before, with an adult to take the patient home. If that has failed before, order the MRI with anesthesia support. Anesthesia lists run on Tuesday and Thursday mornings.' },
    } },

    order: { title: 'Order guide', sections: {
      cardiac: { title: 'Chest pain pathway', text: 'Stable chest pain with no known coronary disease: coronary CT angiogram first. Known coronary disease, or a CT that could not answer the question: stress imaging. Questions about viability, cardiomyopathy or myocarditis: cardiac MRI. The cardiac imager confirms the choice.' },
      'wrong-order': { title: 'Correcting an order', text: 'Cancel the wrong order and place the correct one, then message scheduling so the appointment moves with it. If the patient is already in the department, the technologist can request the change and the radiologist approves it.' },
      'prior-auth': { title: 'Prior authorization', text: 'Outpatient CT, MRI and PET need prior authorization for most commercial plans. Emergency and inpatient exams do not. Status is in the prior authorization work queue.' },
      'second-opinion': { title: 'Second read of an outside study', text: 'Place the order “Outside imaging second opinion” (IMG 9001) and make sure the outside images have been imported. Turnaround is two working days.' },
    } },

    lexicon: { title: 'Reporting lexicons and follow-up guidelines', sections: {
      'li-rads': { title: 'LI-RADS', text: 'LI-RADS 1: definitely benign. 2: probably benign. 3: intermediate probability of cancer. 4: probably hepatocellular carcinoma. 5: definitely hepatocellular carcinoma. M: probably malignant, not specific for hepatocellular carcinoma. For a LI-RADS 4 observation the usual next step is multidisciplinary discussion.' },
      'lung-rads': { title: 'Lung-RADS', text: 'Lung-RADS 1: negative. 2: benign appearance. 3: probably benign, with a low-dose CT in 6 months. 4A: suspicious, with a low-dose CT in 3 months or PET/CT. 4B: very suspicious, needing further work-up.' },
      'cad-rads': { title: 'CAD-RADS', text: 'CAD-RADS 0: no narrowing. 1: minimal, 1 to 24%. 2: mild, 25 to 49%. 3: moderate, 50 to 69%, where functional testing is considered. 4: severe, 70 to 99%. 5: a blocked artery.' },
      bosniak: { title: 'Bosniak classification of kidney cysts', text: 'Bosniak I: simple cyst. II: minimally complex, benign. IIF: needs follow-up imaging at 6 and 12 months, then yearly for 5 years. III: indeterminate, referred to urology. IV: probably malignant.' },
      nodule: { title: 'Lung nodule follow-up (Fleischner Society, single solid nodule, low-risk patient)', text: 'Under 6 mm: no routine follow-up. 6 to 8 mm: CT at 6 to 12 months, then consider CT at 18 to 24 months. Over 8 mm: consider CT at 3 months, PET/CT or biopsy. In a higher-risk patient, a nodule under 6 mm may have an optional CT at 12 months.' },
      adrenal: { title: 'Incidental adrenal nodule', text: 'Under 1 cm: no follow-up. 1 to 4 cm with benign features: no follow-up. 1 to 4 cm and indeterminate: adrenal protocol CT. Over 4 cm: specialist review.' },
    } },

    workflow: { title: 'Department handbook', sections: {
      turnaround: { title: 'Typical time to a signed report', text: 'Emergency exams: 45 minutes. Inpatient exams: 4 hours. Outpatient exams: 24 hours.' },
      portal: { title: 'Results and the patient portal', text: 'Results are released to the patient portal when the report is signed. Explaining them is for the clinician who ordered the scan.' },
      addendum: { title: 'Correcting a report', text: 'A request to correct a report goes to the radiologist who signed it. The correction is added to the original report as an addendum.' },
      cd: { title: 'Copies of images', text: 'The film library, extension 4100, provides copies with a signed release form, usually the same day.' },
      it: { title: 'PACS, dictation and sign-in problems', text: 'The IT service desk, extension 4000, handles them. QuietRead can open the ticket.' },
      templates: { title: 'Templates and protocols', text: 'Report templates and macros are in the dictation system under Department, Templates. The protocol book is on the radiology intranet home page.' },
    } },
  };

  /* Which exam to order for a clinical question, and the order's name in the catalog. Sample entries. */
  QR.orderGuide = [
    { id: 'stone', match: /kidney stone|renal colic|flank pain|ureteric/i, title: 'Suspected kidney stone', answer: 'CT abdomen and pelvis without contrast.' },
    { id: 'appendix', match: /appendicitis|appendix/i, title: 'Suspected appendicitis in an adult', answer: 'CT abdomen and pelvis with intravenous contrast.' },
    { id: 'pe', match: /pulmonary embol|lung clot|\bPE\b/i, title: 'Suspected lung clot', answer: 'CT pulmonary angiogram, with intravenous contrast.' },
    { id: 'dissection', match: /dissection/i, title: 'Suspected aortic dissection', answer: 'CT angiogram of the chest, abdomen and pelvis, with intravenous contrast.' },
    { id: 'gallstones', match: /gallstone|gall ?bladder|biliary/i, title: 'Suspected gallstones', answer: 'Ultrasound of the abdomen.' },
  ];
  QR.catalog = [
    { match: /enterograph/i, answer: 'MR enterography: order “MRI abdomen and pelvis with and without contrast, enterography” (IMG 2271).' },
    { match: /viability/i, answer: 'Cardiac MRI for viability: order “MRI cardiac with and without contrast, viability” (IMG 2310).' },
    { match: /ffr/i, answer: 'Coronary CT with FFR-CT: order “CT angiogram coronary arteries with contrast” (IMG 1184) and tick “FFR-CT if indicated”.' },
    { match: /mra|mrv/i, answer: 'MRA images arteries and MRV images veins. For a suspected clot in the brain’s veins order “MRV head” (IMG 2156). For a suspected narrowing or aneurysm order “MRA head” (IMG 2150).' },
  ];

  QR.cite = (doc, sec) => {
    const d = QR.kb[doc], s = d.sections[sec];
    return { text: s.text, source: `${d.title}: ${s.title}` };
  };
})();
