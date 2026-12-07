# Smart onboarding

Requirement (user, 2026-11-25): "a smart onboarding when a user signs up to get to know more about them."

Implementation: [src/app/onboarding/page.tsx](../../src/app/onboarding/page.tsx). Pip asks questions one at a time and reacts to answers. The honeycomb cells at the top show progress.

## Personalisation by gender and age (2026-11-26)

User request: "signup questions should also include gender and age and based on that questions should be generated, because a guy wouldnt do makeup, it should have gym for example. even tho the app is mostly women focused. ... incorporate an llm to ask some of the questions ... but we should still have some premade questions. also based on gender the app can turn into different themes."

- Follow-up (user, same day): "no i want the gender and age to be asked on the onboarding." Sign-up stays name / email / password.
- The **"About you"** step comes right after the name step and asks gender (Woman / Man / Non-binary / Prefer not to say) and an age range (Under 18 … 55+). Both are required; "Prefer not to say" is the opt-out. On finish they go into the profile and onto the account (`users.gender`, `users.age_range`) with `PATCH /api/auth/me`.
- Rules live in [src/lib/onboarding.ts](../../src/lib/onboarding.ts):
  - Occasion order: men see Work, The gym, A date, An interview… first. Under-25s see School/Uni first; 55+ don't see school. "School" is labelled School / Uni or college / The school run by age.
  - Activities: men see shower, **Shave & beard** (new `shave` kind), skincare, hair, outfit, breakfast, coffee, pack, warm-up, tidy. Make-up and nails sit behind **More options**, so nobody is locked out. Women see everything except shaving up front (shaving is under More options). Non-binary / unspecified see everything.
  - Pre-selected activities follow the occasions, limited to the visible list; men get shaving for work, date, dinner, party and interview.
  - Hair copy and default minutes differ for men (towel-dry 3 / product 8 / proper styling 15 min).
  - New conditional steps: **Shave** (clean-shaven / stubble / beard) when shaving is picked; **Household** (just me / partner / kids / housemates) for 25+.
- **Theme by gender** (user: "the default look of the app to be the first theme, this one with the blossoms get selected when on the on boarding u pick a girl"): Blossom stays the app default. Tapping a gender in "About you" switches the look immediately via `suggestedTheme()`: Woman → **Blossom**, Man → **Grove** (Theme 3), Non-binary / Prefer not to say → Blossom. Always changeable in Profile.
- **"Pip asks"** step (after voice, before summary): up to 3 follow-up questions, one at a time. Each is written by the LLM (`POST /api/pip/onboarding-question`, OpenRouter JSON mode) from a plain-text summary of the answers so far plus the questions already asked. With no key / backend / error the app uses a built-in pool, tailored ones first (gym timing, shaving, make-up order, exam mornings…). The person taps an option, types their own answer, or skips. Answers become memories like "Morning coffee: At home."

## Flow (adaptive)

1. Welcome: Pip introduces the three-step promise.
2. Name.
3. Occasions (multi-select): work, date, dinner, gym, party, school, interview, trip, everyday. Pip reacts to some choices (interview, date).
4. Activities: **pre-selected from the chosen occasions**, editable.
5. *Make-up style* — only shown if make-up was selected (none / minimal / full).
6. *Hair effort* — only shown if hair was selected (wash-and-go / styled / elaborate).
7. Durations: per-activity steppers. **Defaults come from the style answers** (e.g. full make-up → 35 min, elaborate hair → 35 min), with a running total.
8. Punctuality (early / on time / usually late / varies). Pip reacts kindly.
9. Breathing room: **pre-selected from punctuality** (late → 15, varies → 12, on time → 10, early → 5).
10. Morning person (lark / in between / owl).
11. Coaching tone (gentle / direct / cheerful), each with a spoken sample.
12. Spoken guidance on/off.
13. Summary: "My first memories of you" — generated memory cards the user can remove before saving.

On finish, `completeOnboarding()` creates the profile, a routine per occasion (first four), the confirmed memories, and a **sample history** flagged `sample: true` so History isn't empty. The UI labels the sample as such.

## Open questions

- Gender and age range can't yet be changed from Profile (only in the onboarding "About you" step).
- Grove is a proposal; the user hasn't seen it.

- No real account or sign-up yet: the profile lives on the device. Real auth needs a backend decision.
- The onboarding doesn't yet ask about typical commute or calendar access.
