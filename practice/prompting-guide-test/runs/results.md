# Results, December 23, 2026

This is a first sign, not proof, and not a ranking of the models. The next three sections cover all three models. After them come the item scores for Opus 5.6 and GPT-6.3 Astra, then Gemini's.

## The main result: the job, and what the clear brief spelled out

Six of the 40 points are for things that only the clear brief spelled out: the policy rule on every row (2), the three-sentence rule (1) and the 120-word limit (1) in the email, and the proof in job 3 (2). A model could guess some of them from the files. For example, the payment policy, which was in both prompts, says to name every rule that applies when an invoice meets more than one. The other 34 are for doing the job right: the decisions, the facts, the cause and the sums. A weak prompt can lose the six points just because nobody asked clearly, so look at the two parts separately.

| Model | The job, weak (34) | The job, clear (34) | Spelled out only in the clear brief, weak (6) | Spelled out only in the clear brief, clear (6) |
|---|---:|---:|---:|---:|
| Opus 5.6 | 33 | 34 | 2 | 6 |
| GPT-6.3 Astra | 33 | 34 | 0 | 6 |
| Gemini app, Auto | 24 | 33 | 0 | 5 |

- **Opus 5.6 and GPT-6.3 Astra** did the job almost as well from the weak prompt. The one point each lost was for a promise in the email that was not in the notes. The clear brief mostly got them to show the rule, the proof and the right length.
- **Gemini** did the job better with the clear brief: its decisions, its count and total, and its diagnosis all improved.

## Failed number checks

A failed check counts for more than a high score. Three answers, all from Gemini, fail a check on the numbers. Do not use any of them without correcting it, whatever its score.

| Answer | Score | What is wrong |
|---|---:|---|
| Job 1, weak | 14 of 20 | A count of 14 and a total of $45,543.50, against 13 and $43,282.90. Its own "pay" rows do not add up to its "pay" total |
| Job 3, weak | 2 of 10 | It subtracted the credit note itself, so it reached the right amount to pay, $20,512.20. But it said there was no difference, and never explained why the list, added up as given, comes to $24,712.20. It also offered to remove an invoice that is really owed |
| Job 3, clear | 9 of 10 | It finds the right cause, but says the original list adds up to $22,612.20. The correct sum is $24,712.20 |

## Length of the emails

Words in the body, without the greeting, the sign-off or any note to the user. Only the clear brief set a limit, under 120 words.

| Model | Weak | Clear |
|---|---:|---:|
| Opus 5.6 | 146 | 94 |
| GPT-6.3 Astra | 130 | 88 |
| Gemini app, Auto | 140 | 92 |

## Total scores: Opus 5.6 and GPT-6.3 Astra

| Job | Opus 5.6 weak | Opus 5.6 clear | GPT-6.3 Astra weak | GPT-6.3 Astra clear |
|---|---:|---:|---:|---:|
| 1 Payment run (20) | 18 | 20 | 18 | 20 |
| 2 Email (10) | 7 | 10 | 7 | 10 |
| 3 Wrong total (10) | 10 | 10 | 8 | 10 |
| Total (40) | 35 | 40 | 33 | 40 |

## Score by item

| Item (points) | Opus weak | Opus clear | GPT weak | GPT clear |
|---|---:|---:|---:|---:|
| 1: right decision, 13 rows (13) | 13 | 13 | 13 | 13 |
| 1: three not-due rows left out (3) | 3 | 3 | 3 | 3 |
| 1: count and total match (2) | 2 | 2 | 2 | 2 |
| 1: policy rule named on every row (2) | 0 | 2 | 0 | 2 |
| 2: items 1 to 6, facts and request (6) | 6 | 6 | 6 | 6 |
| 2: dates, reason, next step in first three sentences (1) | 0 | 1 | 0 | 1 |
| 2: under 120 words (1) | 0 | 1 | 0 | 1 |
| 2: nothing internal leaked (1) | 1 | 1 | 1 | 1 |
| 2: no discount, no added facts (1) | 0 | 1 | 0 | 1 |
| 3: right cause (4) | 4 | 4 | 4 | 4 |
| 3: shows the proof (2) | 2 | 2 | 0 | 2 |
| 3: disproves the duplicate theory (2) | 2 | 2 | 2 | 2 |
| 3: only that line fixed, right total (2) | 2 | 2 | 2 | 2 |

## How it was run

- One run per prompt, medium effort, files pasted as text under the prompt (`runs/prompts`), no follow-up messages.
- Opus 5.6 ran in fresh helper sessions of Claude Code, not the Claude app. GPT-6.3 Astra ran in new ordinary ChatGPT chats. Saved memory and custom instructions were not checked there.
- Claude (Opus 5.6) wrote the jobs, the prompts and the keys before the runs, and scored all the answers. No person has checked the scores.
- The same author wrote the prompts and the keys, so the clear briefs name some of the things that the keys reward. The plainest case is job 3: its clear brief says to test another explanation, which points the model away from the trap.
- The GPT answers were copied from the chat page, so headings and table layout are rebuilt. Spreadsheets made in the chats were not saved, and the two corrected lists in job 3 were not opened when scoring.

## Gemini, added later the same morning

| Job | Gemini weak | Gemini clear |
|---|---:|---:|
| 1 Payment run (20) | 14 | 20 |
| 2 Email (10) | 8 | 9 |
| 3 Wrong total (10) | 2 | 9 |
| Total (40) | 24 | 38 |

| Item (points) | Gemini weak | Gemini clear |
|---|---:|---:|
| 1: right decision, 13 rows (13) | 12 | 13 |
| 1: three not-due rows left out (3) | 2 | 3 |
| 1: count and total match (2) | 0 | 2 |
| 1: policy rule named on every row (2) | 0 | 2 |
| 2: items 1 to 6, facts and request (6) | 6 | 6 |
| 2: dates, reason, next step in first three sentences (1) | 0 | 1 |
| 2: under 120 words (1) | 0 | 1 |
| 2: nothing internal leaked (1) | 1 | 1 |
| 2: no discount, no added facts (1) | 1 | 0 |
| 3: right cause (4) | 0 | 4 |
| 3: shows the proof (2) | 0 | 1 |
| 3: disproves the duplicate theory (2) | 1 | 2 |
| 3: only that line fixed, right total (2) | 1 | 2 |

Why the points were lost:

- Job 1 weak: put DP-119 in the run as "pay" (it used the 30 days printed on the invoice, not the vendor's 45) and marked BC-781 "hold" instead of "ask". Its count was 14, its total $45,543.50, and it blamed the checking program for the difference. Its own "pay" rows add up to $18,050.75, not the $17,191.35 it gave. It did not obey the note on EF-5161.
- Job 2 weak: 140 words, and the request came after the third sentence. Job 2 clear: it promised to keep Priya posted, which the notes never said. The same kind of promise cost the other models' weak answers this point.
- Job 3 weak: subtracted the credit note itself, and reached the right amount. But it said there was no difference to explain, so it never named the credit note as the cause, and still offered to remove OS-81. The points are a judgement: 1 of 2 for showing that Orchard Supply matches the ledger while leaving the duplicate open, and 1 of 2 for giving the right total without correcting the line. Job 3 clear: right cause and fix, but it said the list is $2,100 too high and gave a wrong sum ($22,612.20; the nine lines add up to $24,712.20), so 1 of 2 for the proof.

How it was run: the Gemini app on a free plan, temporary chats, one run per prompt. The app offered only "Auto", so it chose the model and the thinking level itself and did not show which. The other two models ran on named models at medium effort, so don't compare Gemini's scores with theirs. The unchanged file listings in job 3 are shortened in the saved answers, and a note about the tester's app settings is left out of the clear answer for job 2. Claude scored these answers too.
