# QuietRead: text for the hackathon project page

The text entered in each field of the project page on hackathon.rsna.org, as submitted on December 2, 2026. The architecture, path, video script and run sheet below it are supporting notes.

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

QuietRead is an AI reading room coordinator. It takes the questions that interrupt radiologists all day, by phone and chat, and sorts each one into a zone:

- **Green:** answered in full from the record or a department policy, with the source shown. Examples: is the report ready, which test to order, scanner weight limits, shellfish allergy and contrast, radiation dose in pregnancy.
- **Yellow:** the coordinator drafts the answer from policy and the radiologist confirms with one click between cases. Examples: contrast with an eGFR of 20, a shorter premedication, a protocol that looks wrong.
- **Red:** the radiologist in person. Urgent calls, such as a contrast reaction, are put straight through with a one-line summary. Possible report errors go to the top of the signing radiologist's list with the report and priors already open.

What a user sees and does:

1. The demo opens on "Today": one eight-hour shift so far. 37 questions have come in and 3 interrupted a radiologist.
2. On "Live", a clinician or technologist asks a question by typing, speaking, or picking one of 83 real questions from radiologists. The answer appears with its zone, who it was routed to, and a "Source text" line that opens to the exact text it came from.
3. The radiologist's "Quiet queue" holds only what needs them: one-click confirmations, prepared replies to edit and send, and image checks. "Viewing as" switches between the whole reading room and one radiologist's own screen.
4. "Chart" gathers what a radiologist would otherwise leave the images to look up for the exam being read: surgery, radiation therapy, medications, immune status, lines and tubes, labs, priors and microbiology. It also pages the physician for a critical result and writes the documentation line with date and time.
5. "One step ahead" predicts the questions each order will raise at each stage and answers them before anyone calls. Replaying the shift with it on, 46 questions become 36.
6. A worry signal: when three different teams ask routine questions about one patient within half an hour and nobody says urgent, that scan moves to the top of the reading list.

It never interprets images, never shares an unsigned report, and never tells an unverified caller anything about a patient.

## Models used

Fable 5.2 and Opus 5.5, as entered on the form.

## How did you think about it?

We started from the studies of reading room interruptions and asked what a human coordinator at the reading room door actually does. Then we asked two radiologists for the real questions they get. One gave us five buckets and a green/yellow/red rule for each. The other wrote out a whole afternoon of 25 callers, and the first sorted those into zones. Those 83 questions became both the design and the test set.

Key decisions:

- **Safety before cleverness.** The coordinator passes on what is already on record and never forms an opinion. It never reads images, never shares an unsigned report, and urgent calls always go straight through. Those checks are in code, not left to a model.
- **The questions are data.** Once we saw the log a coordinator would collect, the goal changed from answering calls to making them unnecessary, and to noticing when several teams ask about the same patient.
- **Honest scope.** Everything runs on fictional patients and sample policies, and every answer names the source it would come from in a real department.

How we split the work: the radiologists supplied the questions, the zone for each, and reviewed the answers. The project lead set direction, chose between options, and pushed back on the interface and the claims. The AI wrote the code, the sample data and the slides, checked each cited figure against its PubMed abstract, and kept an automated check that runs every question after each change.

What we'd tell another team: get clinicians' own words early, and treat their list as your test suite.

## The prompt that unlocked it

"From order to report, imaging orders move from one state to another. For each step, identify what questions could come up and still need answering, and answer them proactively."

That turned a system that answers calls into one that answers before anyone calls. A close second was pasting a radiologist's own account of 25 callers in one afternoon and saying: "I want all of the questions from this radiologist to be incorporated, do not miss any."

## What broke or surprised you?

- The first interface was cluttered and opened empty. It was rebuilt several times, and now opens on a summary of the shift so far.
- A second radiologist's questions did not fit the first one's buckets. They added a whole subject we had missed: radiation dose and what to tell worried patients.
- The two radiologists did not sort every question the way the AI had. Possible report errors and a technologist who thinks they see a clot were moved to red. We followed the radiologists.
- An early pitch claimed we could give radiologists back "half their day". The study behind it covered only the person taking the calls, so we cut the claim. One statistic had no source we could find and was removed. Checking abstracts also turned up a better figure than we had: report turnaround falling from 75 to 44 minutes.
- Tab names that made sense to the builders ("Brief", "Ahead", "Evidence") meant nothing to a fresh reader and were all renamed.
- Phones kept showing an old copy of the demo until we versioned the files.

## What did you cut for time?

Connections to real hospital systems (orders, reports, the chart, paging), a language model for understanding questions (the prototype uses fixed wording rules), and a live phone line. All policies shown are sample documents, not a department's own.

## Link to your code repository (required)

https://github.com/rangma00/QuietReadRadiology

## Live demo link

https://rangma00.github.io/QuietReadRadiology/

## Video or slides

https://rangma00.github.io/QuietReadRadiology/pitch.html

## Tools you used (required)

Claude Code. Plain HTML, CSS and JavaScript with no framework or build step.

## Data you used (required)

No real patient data. Every patient, clinician, report, lab value and call in the demo is fictional and was written for it. The 83 questions came from two radiologists on the team, describing the kinds of calls they receive, with no patient details. The protocol book, contrast policy, MR safety policy, dose answers and order guide are sample documents written for the demo and are not clinical guidance; each names the published guidance it is modeled on. The figures on the Research tab come from published studies, each checked against its PubMed abstract.

## Confirmation of no real patient data (required)

Yes. The project uses no real patient data.

## Known limitations

This is a two-day prototype and no department should rely on it yet.

- It is not connected to any hospital system. The worklist, reports, chart and call schedule are mock data.
- Questions are understood by fixed wording rules, so unusual phrasing can be missed and falls back to the radiologist.
- The policies are sample text. A department would have to load and sign off its own.
- The drop in calls shown (46 questions to 36) comes from a scripted shift. It illustrates the mechanism and is not a measurement.
- The worry signal is a hypothesis. It has not been tested against outcomes.

Before anyone relied on it: it runs in listen-only mode beside the current process, with its drafts compared to what staff actually said; the urgent check is tested on real calls with none held back; callers are verified before any patient information is shared; and the hospital's compliance team confirms the regulatory position.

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

## What would you do next?

1. Connect read-only feeds: orders and schedule, signed reports, the chart, the on-call schedule, staff sign-on.
2. Run a listen-only pilot on one on-call service and measure agreement with staff, questions per 10 orders, and interruptions per shift.
3. Go live with green answers only, then add one-click yellow answers and answering ahead.
4. Replace the wording rules with a language model for understanding questions, keeping the urgent check and word-for-word quoting in code.
5. Test the worry signal against outcomes.

We are looking for one pilot site and for feedback from radiologists and technologists.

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
