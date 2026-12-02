# QuietRead: text for the hackathon project page

Paste each section into the matching field on hackathon.rsna.org. Fields marked (required) must be filled before the team lead can submit. Edit anything that does not match what you did.

## Project name (required)

QuietRead

## Tagline

Every call answered. No read interrupted.

## Category (required)

Choose from the organisers' list. Likely fits: workflow, operations or communication.

## Problem statement (required)

Radiologists are interrupted constantly, and the interruptions cause errors. In a 2024 study the resident on call was interrupted 46 times in a night, about three times an hour. In a 2022 study, the people taking the calls spent only 52% of their time reading, never went more than 20 minutes without an interruption, and took six minutes longer to read each interrupted CT. Chat has added to it: one reading room logged about 50 instant-message interruptions per shift.

Hospitals know a fix. A person who takes the reading room's calls cut interruptions by 71% and brought report turnaround down from 75 to 44 minutes. But that needs a trained person at the desk on every shift.

## Intended users

The radiologist or trainee who takes the reading room's calls and messages, especially on call. Also the people asking: technologists, nurses and referring doctors who are waiting for an answer.

## How you solved it (required)

QuietRead is an AI reading room coordinator, working by phone and by chat.

It is built from two radiologists’ lists of what a reading room is asked, in six groups: results, ordering, contrast and MR safety, technologists, the radiologist’s own lookups while reporting, and logistics. One radiologist also wrote out a whole shift of 25 callers, which added radiation dose as a subject. Every question goes to one of three zones.

- **Green:** answered in full from the worklist, the call schedule or a department document, with the source named.
- **Yellow:** answered from policy, then confirmed or changed by the radiologist with one click, between cases.
- **Red:** the radiologist in person. Urgent questions are put through at once with who is asking, the patient and the question in one line. The rest wait in a quiet queue with what the record says.

Of 83 sample questions from two radiologists, the prototype answers 51 in full, prepares 26 for the radiologist to confirm, and sends 6 to the radiologist in person. One radiologist sorted the other’s 25 callers into zones, and the prototype follows that sorting: of those 26 calls, 13 are answered in full, 8 are confirmed between cases, 3 possible report errors go to the top of the signing radiologist’s list, and 2 interrupt at once.

It also saves the radiologist's own lookups. A chart summary for each exam (the Chart tab) gathers what they would otherwise leave the images to find: surgical notes, radiation therapy, medications, immune status, lines and tubes, labs, prior reports and microbiology. For a critical result, it pages the ordering clinician and writes the documentation line with the date and time.

It then uses the questions as information:

- **Answers before anyone asks.** An order moves from ordered, to booked, to scanned, to signed, and each stage raises predictable questions. QuietRead checks every open order and sends the answer ahead, or puts the decision to the radiologist early. In the demo, a pacemaker question that would have arrived as an urgent call, with the patient already on the MRI table, is settled beforehand.
- **A worry signal.** When three different teams ask routine questions about the same patient within half an hour, and nobody says "urgent", QuietRead moves that scan to the top of the reading list and says why.

## How we thought about it

We started from the interruption studies and asked what a human reading room coordinator does. Then we looked at the log of questions such a desk would collect, and realised the questions themselves are data that nobody uses. That changed the goal from answering calls to making them unnecessary, with a measure to match: questions per 10 orders.

Safety shaped the design more than anything else. The coordinator passes on what is already on record and never forms an opinion.

## The prompt that unlocked it

"From order to report, imaging orders move from one state to another. For each step, identify what questions could come up and still need answering, and answer them proactively."

## What broke or surprised us

- The first interface was cluttered and needed scrolling. It was rebuilt as a single screen of three panes.
- The first screen opened empty, which showed nothing. The demo now opens nearly six hours into an eight-hour shift.
- An early pitch claimed QuietRead could give radiologists back "half their day". The study behind that figure covered only the people taking the calls, so the claim was cut back.
- One statistic we wanted to use had no source we could find, so we removed it.
- Checking every figure against the original abstract turned up a better one than we had: turnaround falling from 75 to 44 minutes.

## What we cut

- A live phone line and speech handling beyond the browser's own microphone.
- A language model for sorting questions. The prototype uses fixed wording rules, with the safety checks kept in code.
- Connections to real hospital systems.

## Link to your code repository (required)

Add your repository link here.

## Live demo link

Add the hosted link here. The app is a static site, so GitHub Pages works.

## Video or slides

Add a link to the slides (pitch.html once hosted) or to a 60 to 90 second video. A script is at the end of this file.

## Tools you used (required)

Claude Code. Plain HTML, CSS and JavaScript with no framework or build step.

## Data you used (required)

No real patient data. The worklist, call schedule, reports and the afternoon of questions are fictional and were written for the demo. The protocol book, contrast policy, MR safety policy and order guide are sample documents written for the demo. The figures on the Research tab come from published studies, each checked against its PubMed abstract.

## Confirmation of no real patient data (required)

Yes. The project uses no real patient data.

## Known limitations

- Questions are sorted by fixed wording rules, which will mis-sort phrasings they were not written for.
- The drop in calls in the demo (46 questions become 36) comes from a scripted shift and is not a measurement.
- The worry signal is a hypothesis. Nobody has shown that questions to radiology predict deterioration.
- The value estimate assumes QuietRead handles the same share of calls as a human assistant did in one study.

## What would have to be true before anyone relied on this

- It runs in listen-only mode beside the current process first, with its draft replies compared to what staff said.
- The urgent check is tested on real calls, with no urgent call held.
- The department supplies and signs off its own approved rules.
- Callers are verified before any patient information is shared.

## Architecture

- **Who asks:** chat today. Hospital messaging, a phone line with speech to text, and staff sign-on to prove who is asking are connections still to make.
- **QuietRead, inside the hospital network:** (1) safety rules in code, run first; (2) understanding the question, rule-based today and the only step a language model would replace; (3) answering from the record, word for word, with the source; (4) the quiet queue, early answers and worry signal; (5) a log of every question and answer.
- **The hospital's systems, read-only first:** orders and schedule (HL7 messages), signed reports (HL7 results feed), the chart (FHIR), the on-call schedule and paging, and the department's own policy documents. All of these are mock data in the prototype.

## Path to a department

Each step has a test it must pass before the next. Nothing beyond the first has been done.

1. **Prototype (today).** The logic and safety rules on 83 questions from two radiologists, with fictional data. Test: radiologists agree with how each question is sorted.
2. **Connect.** Read-only feeds, staff sign-on, the department's own policies, a security and privacy review. Test: it answers the 83 questions from real records in a test system.
3. **Listen only.** It drafts an answer to every real question and nobody relies on the drafts. Test: drafts match what staff said, and no urgent call was held.
4. **Green only.** It answers status, schedule, protocol and signed-report questions on one service. Test: interruptions per shift fall and no wrong answer causes harm.
5. **Yellow and ahead.** Prepared answers for one-click approval, answers sent before anyone asks, the worry signal. Test: radiologists keep it switched on.

## What's next

- A language model for sorting, with the urgent check and word-for-word quoting kept in code.
- A pilot in listen-only mode on one on-call service, measuring questions per 10 orders and interruptions per shift.
- A test of the worry signal against outcomes.
- Marking wording in a draft report that has led to questions before.

---

# 75-second video script

1. (0 to 10 s) The title, then the Live screen. "Radiologists are interrupted all day by questions. One resident on call was interrupted 46 times in a night."
2. (10 to 25 s) The Live screen. "QuietRead is an AI reading room coordinator. It answers from the record, prepares clinical answers for approval, and puts through only what is urgent."
3. (25 to 40 s) Type "What does Helen Novak's chest X-ray show?" It refuses, because the report is unsigned. Approve one prepared answer.
4. (40 to 55 s) Press N twice. "Three teams ask about one patient. Nobody says urgent. His scan moves from fourth to first."
5. (55 to 70 s) Switch on "Stay one step ahead" and play. "Most questions are predictable, so it answers them first. Forty-six questions become thirty-six."
6. (70 to 75 s) "QuietRead. Every call answered. No read interrupted."

# Five-minute presentation run sheet

One switch to the demo and one switch back.

| Time | What | Where |
|---|---|---|
| 0:00 | The title, one radiologist’s afternoon, 46 interruptions a night, what it costs, chat | Slides 1 to 5 |
| 0:50 | The known fix, and the three zones | Slides 6 and 7 |
| 1:20 | The turn: "the questions are the signal". The worry signal. One step ahead. | Slides 8 to 10 |
| 2:00 | Switch to the demo, on the Live tab. Play four of the radiologist’s callers from the “Try one of 83 questions” list: caller 1, 7, 16, and 25, the contrast reaction. Open one answer’s source text. Confirm the yellow card. | Slide 11, then the app |
| 3:00 | Press N twice: the worry signal moves a scan from fourth to first. | App, Live tab |
| 3:20 | Press P for “Stay one step ahead”, send the three early decisions, press A to play the shift. Open the Today tab: 46 questions become 36. | App |
| 4:00 | Switch back. What it is worth, safety. | Slides 12 and 13 |
| 4:30 | How it is built, and the five steps to a department | Slides 14 and 15 |
| 4:50 | Close, with the ask | Slide 16 |
