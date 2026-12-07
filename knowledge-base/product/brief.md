# Product brief

Source: user's brief in the first session (2026-11-25). Two briefs were given; the user said to **ignore the first, prescriptive one** and follow the second "creative direction" brief, with full creative freedom. Functional requirements from both are kept where they don't conflict.

## Core purpose

Help people prepare for events through natural conversation, personalised schedules and real-time guidance.

## Required experiences

| Experience | Requirements (confirmed) | Where |
| --- | --- | --- |
| Smart onboarding | On sign-up, get to know the user (what they get ready for, how long things take, punctuality, preferences) | `/onboarding` |
| Today / home | Personal greeting, Pip, upcoming routines, recommended start times, voice entry point, today overview, quick routine creation. Atmospheric, not a card dashboard | `/today` |
| Plan a routine | Create routines from activities, see generated schedule | `/plan`, also via Pip |
| Live routine (flagship) | Remaining time, current + upcoming activities, progress, estimated completion, schedule changes, lateness risk, voice + manual controls; readable at a distance | `/live` |
| Conversation | Built around Pip and structured content: schedules, alternative plans, estimates, schedule changes, risk, preference confirmations. Text + push-to-talk. Clear listening/thinking/speaking states. Concise during live routines | Assistant panel (global) |
| History & insights | Past routines, planned vs actual, learned estimates, frequently delayed activities, prediction accuracy, adjustments, preferences. Plain language with progressive disclosure | `/history` |
| AI memories | View, add, edit and forget what Pip has learned | `/profile` |
| Inspiration | Makeup, hairstyles, outfits, nails; editorial previews; Pinterest search that opens pinterest.com search results; Pip suggests queries from time available and event | `/inspiration` |

## Mascot behaviour (confirmed)

States: idle (gentle hover), listening (reacts to mic amplitude), processing (distinctive thinking), speaking (mouth follows audio playback, ElevenLabs when configured), success (celebrates), concern (attentive, not stressful), error, sleeping. Tap or hold Pip to talk.

## Out of scope for v1

Pinterest scraping, Pinterest account sync, digital wardrobes.

## Open questions

- Real authentication/accounts: not requested yet. v1 treats "sign up" as creating a local profile on the device.
- Which LLM and voice providers to use in production. v1 ships an on-device planner and optional server routes (see [architecture](../architecture/overview.md)).
