# Decisions

## 2026-12-04 — Telegram is the MVP interface

Decided by: Project owner

Words (translated from Russian): "We do not really need a website. This will most likely be through Telegram and the Bot API."

Decision: Deliver the MVP through a Telegram Bot API bot. Store participant identity and round data persistently. A web cabinet is outside the MVP.

## 2026-12-04 — Adopt the project harness

Decided by: Project owner

Words (translated from Russian): "Approved, write it down."

Decision: Adopt the approved harness with task cards for ordinary changes, written decisions for risky changes, acceptance verification, one state file, explicit authorization stops, and decision and work logs. Independent review is optional by default. Keep the existing DEV deployment policy verbatim.

## 2026-12-04 — Build a Railway-ready Telegram bot

Decided by: Project owner

Words (translated from Russian): "Let's build the Telegram-only bot MVP on Node.js and SQLite for Railway. Add enrollment and cancellation, scheduled draws, and tests for reruns and data persistence. No deployment for now. Use English throughout the repository and code."

Decision: A single Node.js process owns Telegram long polling, the draw schedule and a SQLite database on a Railway volume. The interface consists of Telegram commands and buttons. Verify locally with simulated updates and a real SQLite file.

## 2026-12-04 — Make Telegram Mini App the participant interface

Decided by: Project owner

Words (translated from Russian): "Let's make it a Telegram Mini App. Do it in my personal account, outside work."

Decision: Open the Mini App inside Telegram and use it for participant enrollment and match status. Use the bot for entry and notifications. Use only a verified personal Railway workspace for hosting.

## 2026-12-04 — Support in-person coffee

Decided by: Project owner

Words (translated from Russian): "Add real coffee as an option, with a location and consent to meet in person. Some people will want in-person coffee only."

Decision: Record a per-round meeting preference and optional city. Require a city for both in-person options. In-person-only attendees get a compatible same-city match or sit out.

## 2026-12-04 — Launch the pilot in Pet Project Sitters

Decided by: Project owner

Words (translated from Russian): "Let's do it."

Decision: Name the closed pilot group Pet Project Sitters. Describe it as taking a turn on someone else's side project and leaving a commit and handoff. Launch the existing Telegram Mini App from the bot in the personal Railway project.

## 2026-12-04 — Use the Pet Project Sitters bot username

Decided by: Project owner

Words (translated from Russian): "Can we remove Freele from the bot name? Recreate it."

Decision: Use `@PetProjectSittersBot` in the same private group and on the same personal Railway service. Switch credentials on the existing deployment and retain the SQLite volume.

## 2026-12-04 — Name the Mini App Pet Project Sitters

Decided by: Project owner

Words (translated from Russian): "Rename the Mini App itself to Pet Project Sitters too. It still says Random Coffee."

Decision: Use Pet Project Sitters as the Mini App's visible name and in its status messages.

## 2026-12-05 — Pick canonical cities for in-person rounds

Decided by: Project owner

Words (translated from Russian): "No radius selection. A city is enough. Use a standard location input with storage, since people can write the same city in many different ways."

Decision: Look up populated places from a local GeoNames catalog and require a selection for new in-person enrollments. Use the GeoNames ID for matching and keep the readable city label with the enrollment. Add no radius or device-location controls.

## 2026-12-22 — Publish the reviewed MVP

Decided by: Project owner

Words (translated from Russian): "Publish everything, yes."

Decision: Publish the current Telegram MVP and review fixes on a public branch with a draft pull request and checks. No merge or deployment is included.

## 2026-12-22 — Simplify the participant interface

Decided by: Project owner

Words (translated from Russian): "The design needs to be much better. Concise. Bold. Perhaps leaning toward simplicity, while staying functional. Impeccable typography and colors."

Decision: Redesign the Telegram Mini App around the weekly draw, meeting preferences and the match. Preserve the existing functionality.

## 2026-12-22 — Full-width color and a paired logo

Decided by: Project owner

Words (translated from Russian): "Can we remove all the rounded panels? Just use areas of background. And more interesting colors." "I want a logo made of two cat faces instead of one, like a collaboration." "They can face forward, like a shadow."

Decision: Use flat areas of color and a pair of overlapping, offset cat faces.

## 2026-12-22 — Select acceptable formats independently

Decided by: Project owner

Words (translated from Russian): "Can we make it more concise with two inputs? Acceptable formats, online and in person. Extensible and more concise."

Decision: Let participants check Online, In person or both. Preserve the existing enrollment modes and same-city consent.

## 2026-12-22 — Label the introduction

Decided by: Project owner

Words (translated from Russian): "I don't like the question mark. Maybe do something like find out about."

Decision: Replace the question mark with text. The executor chose "How it works" to describe the existing dialog.

## 2026-12-22 — Introduce the app once

Decided by: Project owner

Words (translated from Russian): "We can show this during onboarding, and keep it as help after that."

Decision: Present the explanation during onboarding and keep it accessible as help. Executor choice: remember completion per signed account and keep How it works at the bottom of the form.

## 2026-12-22 — Illustrate the project exchange

Decided by: Project owner

Words (translated from Russian): "How it works with a visualization (diagram). In the same style. A list is not great. And the idea for how to work: fork, experiment, give feedback."

Decision: Illustrate how partners work on one another's projects in the shared onboarding and help view.

## 2026-12-22 — Show how collaborators can become cofounders

Decided by: Project owner

Words (translated from Russian): "We can also partner up. Make it more interesting. Don't use my exact words. ... You can find founders. Cofounders."

Decision: Show how a small contribution to a side project can help participants decide whether to build something together.

## 2026-12-22 — Celebrate the project swap

Decided by: Project owner

Words (translated from Russian): "Stars should come out of the cats’ eyes when they’ve swapped folders and seen the project."

Decision: Let both cats react with stars after receiving the projects.

## 2026-12-22 — Prepare the first project exchange

Decided by: Project owner

Words (translated from Russian): "Let's do everything you suggested before launch, then walk through it again and think it over. We need an Opus 5.6 code review."

Decision (executor wording): Address re-entry and unmatched notices, revise the invitation and match messages, help partners start their conversation, check backups and verify the journey for two participants. Review the result with Opus 5.6. Post-round feedback and GitHub integration are outside this pass.

## 2026-12-22 — Verify the pilot locally

Decided by: Project owner

Words (translated from Russian): "There is no valuable data there yet." "For now, test two accounts locally, live test after release."

Decision (executor wording): Use simulated accounts, defer live testing and leave paid Railway backups off.

## 2026-12-22 — Defer activity indicators

Decided by: Project owner

Words (translated from Russian): "For now don't do it, think critically about whether it's needed at all and whether anyone does this."

Decision (executor wording): Discuss cold start and participation signals without implementing a counter or sharing feature.

## 2026-12-22 — Give the first exchange a starting point

Decided by: Project owner

Words (translated from Russian): "Yes, let's do it."

Decision (executor wording): Implement the proposed host and sitter starting roles, a low-pressure 30-minute example and review the Telegram avatar, descriptions, menu and link preview. Keep the exchange voluntary and let the two developers switch roles themselves.

## 2026-12-22 — Let each pair decide what comes next

Decided by: Project owner

Words (translated from Russian): "Maybe less moderation? Just put people in touch, and it goes from there. What difference does it make who goes first?" "Exactly."

Decision (executor wording): Supersede the starting role decision. Make the introduction, keep project suggestions optional and let either person start. Weekly refers to new introductions. There is no assigned order, deadline or handoff.

## 2026-12-22 — Keep in-person priority during the pilot

Decided by: Project owner

Words (translated from Russian): "Keep the priority for in-person meetings, revisit the question after the pilot."

Decision (executor wording): Preserve priority for an in-person-only attendee with a compatible local partner. A participant who only wants to meet online may sit out repeatedly when the same three people sign up.

## 2026-12-22 — Add a project relay and an owner pilot console

Decided by: Project owner

Words (translated from Russian): "Yes, let's do that. Implement it." "For the Stray, maybe this could be one repository ... just make a branch with something completely random if they don't feel like continuing something." "I need some kind of admin panel ... run the draw at any time, at least for testing ... see people, users, how many people registered."

Decision (executor wording): Offer a voluntary community project to unmatched participants. Keep one repository with room to take a branch in an independent direction. Give the owner visibility into signups and an on-demand test draw. Document a pilot with friends.

## 2026-12-22 — Project identity and licenses

Decided by: Project owner

Words (translated from Russian): "After creation, transfer the public random-coffee and create the public the-stray." "Yes, I agree with the licenses ... create the organization in the browser." "We should probably rename the project from Random Coffee as well."

Decision (executor wording): Use the personal owner's Pet Project Sitters organization on the Free plan. Keep the product public with its existing rights reserved, including brand art. Release the separate The Stray starter under MIT. Use pet-project-sitters as the package and repository name. Keep the existing deployment and SQLite path intact.

## 2026-12-22 — Organization avatar

Decided by: Project owner

Words (translated from Russian): "You can put the icon there too."

Decision (executor wording): Use the existing two-cat avatar on the GitHub organization profile.

## 2026-12-23 — Illustrate a possible first meeting

Decided by: Project owner

Words (translated from Russian): "Think the idea through again, evaluate it with Opus, and if everything is OK, take it on." "It can be an infographic instead of an animation." "What do you think about guiding someone when they already have a partner?"

Decision (executor wording): Use the existing pixel cats in a static infographic. Offer the detailed story with a match. Keep the introduction, help and ability to reach a partner directly. Meeting ideas are voluntary.

## 2026-12-23 — Put the project exchange in the match itself

Decided by: Project owner

Words (translated from Russian): "Describe the main flow itself, instead of an interactive set of ideas." "Exactly."

Decision (executor wording): Supersede the separate first-chat entry. Use one horizontal cat illustration, Meet, Swap and Reconnect in the paired Telegram notification, one contact action and the same format in How it works. Keep follow-up optional and a conversation sufficient.

## 2026-12-23 — Simplify the illustrated introduction

Decided by: Project owner

Words (translated from Russian): "Can we send a GIF there? I’d like barely noticeable animation." "It still feels overloaded. A vertical diagram."

Decision (executor wording): Use a single vertical diagram in the match notification. Minimize the caption and movement. Keep the three beats readable without playback.

## 2026-12-23 — Agree on a wrap-up at the first meeting

Decided by: Project owner

Words (translated from Russian): "More direct, more informative. Set up coffee or a call. Get on the call, swap projects. Set a date to wrap up a week later."

Decision (executor wording): Tell partners how to book their first chat, exchange projects during it and schedule a wrap-up for a week later. Keep the suggested timing in the introduction. The two people manage their own plans.

## 2026-12-23 — One sentence per scene

Decided by: Project owner

Words (translated from Russian): "The content and the title of each paragraph feel redundant. One phrase is enough." "Go ahead, do that in both the GIF and the Mini App."

Decision (executor wording): Use the three approved sentences without headings. Keep the vertical order and put one larger sentence beside each scene.

## 2026-12-23 — Simplify the cat illustrations

Decided by: Project owner

Words (translated from Russian): "Go ahead. And a final review of whether it’s ready to share with friends."

Decision (executor wording): Remove decorative stars and the arrows between scenes. Use slightly smaller cats and more space while preserving the stars in their eyes, the project swap and subtle animation. Review the pilot before sharing.

## 2026-12-23 — Release the illustrated guide and prepare Telegram

Decided by: Project owner

Words (translated from Russian): "Go ahead and style the bot, update the group description, deploy the latest version and check that the bot responds. Do the group too."

Decision (executor wording): Use the existing bot, private group and personal Railway service. Apply the two-cat identity and English descriptions, deploy the reviewed draft and check the response privately.

## 2026-12-23 — Simplify city search

Decided by: Project owner

Words (translated from Russian): "Move GeoNames to How it works and leave the city selection on one line."

Decision (executor wording): Keep one search field with its icon. Show the data credit in the guide, remove the visible field title and persistent instructions, and retain autocomplete and validation.

## 2026-12-23 — Lead with the exchange

Decided by: Project owner

Words (translated from Russian): "We exchange projects, but then it tells you that you don't need one. That's confusing." "It's a side benefit, not something we write up front."

Decision (executor wording): Make the project exchange the focus of the introduction. Let the final illustration suggest future collaboration. Do not promise a cofounder or add a required project field.

## 2026-12-23 — Reveal The Stray after an unmatched draw

Decided by: Project owner

Words (translated from Russian): "I'd remove it from the menu. I'd only introduce it if you actually ended up without a partner." "We need to test the main flow."

Decision (executor wording): Keep signup and paired results focused on meeting a partner. Introduce the optional project with the unmatched result in the relevant round.

## 2026-12-23 — Explain pairing before the illustrated steps

Decided by: Project owner

Words (translated from Russian): "I think How it works should be at the top. How we pair people, and then the flow below."

Decision (executor wording): Start the Mini App guide with the title and when and how matching works. Follow with the existing three illustrated steps.

## 2026-12-23 — Final review and guide release

Decided by: Project owner

Words (translated from Russian): "Do one final review of everything Opus 5.6 hasn't reviewed yet, then upload and publish."

Decision (executor wording): Review changes since the last documented Opus 5.6 pass, verify the release candidate and publish to the existing personal service. Keep the draft PR open.

## 2026-12-24 — Use a static infographic for the group pin

Decided by: Project owner

Words (translated from Russian): "I don't like the GIF in the Telegram group after all because it loses sharpness. Let's just make a sharper, cleaner infographic, a still image."

Decision (executor wording): Replace the animation in the pinned group welcome with a static image. Keep the existing three-step flow and the animated match introduction for individuals.

## 2026-12-24 — Share the pinned infographic with matched participants

Decided by: Project owner

Words (translated from Russian): "Let's replace the GIF in private match notifications with this picture too." "Yes, deploy to Railway."

Decision (executor wording): Supersede the animation for private introductions. Use the same image as the pinned welcome for new paired notifications. Publish on the existing personal Railway service without a merge or live test messages.
