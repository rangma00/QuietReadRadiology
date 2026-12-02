# QuietRead

**Every call answered. No read interrupted.**

QuietRead is an AI reading room coordinator for radiology. It takes the phone calls and chat messages meant for the radiologist, answers what the hospital's records can answer, prepares the rest for the radiologist to approve, and puts through only what cannot wait.

It also treats those questions as information. It answers predictable questions before anyone asks, and it notices when several teams ask about the same patient.

This is a hackathon prototype for the RSNA 2026 Vibe Coding Hackathon. It uses no real patient data.

## Try it

Open `index.html` in a browser. Nothing needs installing and there is no server.

- The demo opens at 13:51, nearly six hours into one eight-hour shift (08:00 to 16:00), with 37 questions already handled. The morning is one radiologist’s own account of 25 callers; the afternoon is scripted to show the worry signal and answering ahead.
- Press **N** for the next question, type your own, or pick from the “Try a question” list: 83 questions that two radiologists told us the reading room gets. That is six groups, plus one radiologist’s shift of 25 callers retold in order.
- Press **G** for the demo guide and the full list of shortcuts.
- `pitch.html` is the slide deck. Arrow keys move. The key points for each slide show at the side; **N** hides them.

## Built from what radiologists are asked

Two radiologists gave us the questions a reading room gets, in six groups: results, ordering, contrast and MR safety, technologists, the radiologist’s own lookups while reporting, and logistics. One of them also wrote out a whole shift of 25 callers, which added a seventh subject: radiation dose and what to tell worried patients. QuietRead sorts every question into one of three zones.

- **Green:** answered in full from the worklist, the call schedule or a department document.
- **Yellow:** answered from policy, and the radiologist confirms or changes it with one click, between cases.
- **Red:** the radiologist in person. Urgent questions are put through at once with a one-line summary. The rest wait in a quiet queue.

Of the 83 sample questions, the prototype answers 51 in full, prepares 26 for the radiologist to confirm, and sends 6 to the radiologist in person. The first radiologist sorted the second radiologist’s 25 callers into zones, and the prototype follows that sorting. In that shift (26 calls, because the first rings twice), 13 are answered in full, 8 are confirmed between cases, 3 possible report errors go to the top of the signing radiologist’s list with the report and priors open, and 2 interrupt at once: a contrast reaction and a possible clot seen by a technologist.

## What it does

| Situation | What QuietRead does |
|---|---|
| "Is the report ready?" | Answers from the reading queue or the signed report, and names the source. |
| "What does the scan show?" | Reads the signed impression word for word. Refuses if the report is not signed. |
| "Which scan should I order?" | Quotes the department's approved rule. |
| A clinical question | Lays out what the record says and prepares a reply. The radiologist edits and approves it before anything is sent. |
| Urgent wording | Puts the caller through at once, with a one-line summary. |
| A caller it cannot verify | Shares nothing. |
| An order moving from booked to scanned to signed | Sends the predictable answer ahead, or puts the decision to the radiologist early. |
| Three different teams asking about one patient | Moves that scan to the top of the reading list and says why. |

## Who a question goes to

Every question is routed to one radiologist: whoever signed the report, or whose list the exam is on, or the section the question is about on the call schedule, or the duty radiologist. The **Viewing as** picker in the top bar shows the whole reading room or one radiologist’s own screen: their quiet queue, their chart list and their own shift so far. In a department this would be a small panel beside PACS, so nobody keeps a page open.

## For the radiologist's own lookups

The **Radiologists’ questions** tab, set apart at the end of the tab bar under “Built from”, is the data the demo was built from. It lists every question the two radiologists gave us, by group, with the zone each one lands in. Click a question to see it handled on the Live screen.

A second radiologist listed what they look up for themselves while reporting. The **Chart** tab gathers it for the exam being read: surgical notes, radiation therapy, medications of note, immune status, lines and tubes, lab values, prior reports and microbiology, each with its date and source, and with items that matter for this exam flagged.

The same tab handles a critical result: it pages the ordering clinician, and when they have called back it writes the documentation line with the date and time.

## What is real and what is simulated

- **Real:** the sorting of questions, the replies and their sources, the approval step, the order-journey checks, the worry signal, the timeline and the counts all run in the browser.
- **Simulated:** the worklist, call schedule, reports and the afternoon's questions are fictional. The protocol book, contrast policy, MR safety policy and order guide are sample documents written for the demo, and are not clinical guidance.
- **Not built:** a live phone line, a language model, and connections to hospital systems. Questions are sorted by fixed wording rules in `js/brain.js`, which marks where a model would plug in.

## From prototype to a department

The prototype is the middle of the system: the safety rules, the answers, the quiet queue and the log. The edges are mock data today and standard connections in a department: HL7 feeds for orders, schedule and signed reports, the record's FHIR interface for the chart, the paging system, staff sign-on, and the department's own policies.

The path has five steps, each with a test before the next: prototype (today), connect read-only, listen only, green answers only on one service, then yellow answers and answering ahead. Slides 14 and 15 of `pitch.html` show the architecture and the steps. Nothing beyond the prototype has been done.

## The evidence behind it

All sources are from 2019 or later. Each figure was checked against the paper's PubMed abstract, except the first, which comes from press coverage of the paper.

| Finding | Source |
|---|---|
| 46 interruptions a night for the radiology resident on call, about three an hour | Hagedorn et al. J Am Coll Radiol 2024. PMID 38369047 |
| 52% of time spent interpreting; longest uninterrupted stretch 20 minutes; an interrupted CT took 6 minutes longer | Shah et al. Curr Probl Diagn Radiol 2022. PMID 35870962 |
| 39 calls a day to one reading room, 48% from technologists | Sabat et al. BMJ Open Qual 2019. PMID 31637315 |
| About 50 instant-message interruptions per shift | Pierson et al. Clin Imaging 2024. PMID 38457905 |
| 92% of calls interrupted reporting; 48% asked for a request to be approved | Watura et al. Curr Probl Diagn Radiol 2019. PMID 29506879 |
| A human call-taker cut interruptions by 71%; turnaround fell from 75.2 to 44.3 minutes | J Am Coll Radiol 2020. PMID 31843346 |
| Reading room assistants saved a net 101 minutes in a 7-hour shift | Velleman et al. Eur J Radiol 2024. PMID 38428253 |
| Clinician concern, read from nurses' charting on wards, gave a 35.6% lower risk of death (not a radiology study) | Rossetti et al. Nature Medicine 2025. PMID 40175738 |

## Safety rules, as built

1. Urgent wording always goes through, before anything else is considered.
2. It quotes signed reports and approved rules word for word. It does not interpret.
3. An unsigned report is never shared.
4. A question the record cannot answer becomes a draft for the radiologist, not a guess.
5. Every clinical reply waits for the radiologist's approval.
6. A caller who cannot be verified is told nothing about a patient.
7. The worry signal counts different teams, not repeated calls.
8. Every question, reply and source is logged.

## Limits

- Fixed wording rules will mis-sort phrasings they were not written for.
- The drop in calls shown in the demo (46 questions become 36, 5 interruptions become 4) comes from a scripted shift. It illustrates the mechanism and is not a measurement.
- Nobody has shown that questions to radiology predict which patient is deteriorating. That is a hypothesis this tool could test.
- The value estimate assumes QuietRead handles the share of calls a human assistant handled in one study, which has not been measured.

## Files

- `index.html`, `css/app.css`: the app.
- `js/data.js`: the mock worklist, call schedule, the scripted afternoon and the sample questions.
- `js/kb.js`: the sample documents it answers from.
- `js/brain.js`: how a question is sorted into green, yellow or red, and answered.
- `js/journey.js`: the order-to-report stages and the questions each one raises.
- `js/app.js`: the interface.
- `pitch.html`: the slides.

## How it was built

Built with Claude Code by describing the problem and the behaviour wanted, then correcting what came back.
