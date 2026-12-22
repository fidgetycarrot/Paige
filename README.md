# Paige

Paige is a Lumiverse extension that builds a character card with you. She interviews you one piece at a time (main character, side characters, scenario, locations, items, factions, history, concepts), pushes back on vague answers, and saves finished pieces in your notebook. When you're done, **Make my card** builds the card, its lorebook and your persona in one go.

Paige, her personality and her whole interview are by **Deiomo** ([deiomo.github.io](https://deiomo.github.io/)), from the card "Paige (All-in-one writing assistant)", used with permission. This extension runs her inside Lumiverse so nothing has to be copied and pasted.

## Install

In Lumiverse, open Extensions and install from GitHub: `https://github.com/fidgetycarrot/Paige`

Give it these permissions: generation, characters, world_books, personas, presets. For **Let Paige read the roleplay** (optional), also chats and chat_mutation, plus regex_scripts to leave out trackers; Paige only reads chats with them, never changes one.

## Use

1. **Settings:** pick the model connection Paige should use and save. It doesn't have to be your story model.
2. **Chat:** answer Paige. The buttons above the box send her commands: Skip, You decide, Back, What's done, Next, Done.
   - **Full interview** (the default): she decides the small things, asks about the ones that matter in one numbered list with her picks ("yes to all" or "all but 3" is enough), then writes each piece in full. Ask her to go section by section if you'd rather.
   - **Quick draft:** give her the pitch and she drafts the whole piece, then goes through the weak spots with you.
   - **Surprise me:** you settle what your character knows on day one, and she builds the rest out of sight. See below.
3. **Board** opens **Paige’s desk**. Pick up the story sheet for your role or a cast card for its connections. Follow a name to another card or open a finished dossier in the Notebook. The **Story threads** folder holds events, places and factions. **Relationship map** brings up the original pinboard, tracks and weight meter in Author view. Paige gets a snapshot of the desk with each message.
4. **Notebook:** every finished piece lands here as a case dossier — with color swatch dots pulled from Hair, Eyes and Usual outfit, a Story Look quote + signature badge, a collapsible Full picture spec for LumiCast, and an **Engine & Drive** stakes box. Open any dossier to read, edit or delete it; your edits win from then on. First messages have a "Use on the card" box.
5. **Make my card**, at the bottom of the Notebook:
   - Main character goes in the description, the scenario in the scenario field.
   - Side characters and lore become lorebook entries, keyed on their names, other names and trigger words.
   - Kept first messages become the greeting and alternate greetings.
   - Your persona, if you made one with Paige, is created in Lumiverse.
   - Pressing it again later updates the same card instead of making a second one. Lorebook entries you added by hand stay.

**Notebook → Card pieces** holds the playable material. **Paige’s notes** holds the starting state, decisions, board notes and any findings from a complex repair. Paige can record evidence and open questions there while you discuss one decision at a time. Edit the latest version there. The notes stay with this project, appear in backups and go to Paige for authoring. They stay out of exported cards and story simulations. Older notebooks use the same storage format and need no conversion. Review buttons remain read-only.

**Adult premise.** Open **Chat → Adult premise** and pin NSFW on for this project. Optionally specify the hook, relationship, intensity and limits that must survive edits. Only you can change this note. Paige sends it with writing requests and Surprise me builds. It’s stored in the session and backups, outside the playable card. Unpinning clears it. This does not change your connection, override provider limits or restore previous edits.

For a pinned project, Chat holds drafts that change or add characters, the persona, narrator, scenario, card fields or openings. **Review changes** compares the whole reply with the notebook. Choose **Save this draft** or **Keep original**. Paige waits for that choice before she takes your next message, so a draft never gets lost. Covered projects let you decide without revealing details. Approval is local and costs no model call. Your card still uses the saved notebook until you update it.

Even without a pin, Paige looks for adult markers in saved pieces and checks core rewrites and extra openings. If a rewrite takes out sexual content the old version had, in any piece, including places and notes, she names the piece and asks first. A detected refusal leaves the whole reply out of the notebook. Automatic Surprise me builds stop on detected refusals, announced premise substitutions or loss of recognized adult markers from an existing piece. These checks use text patterns and can miss subtle changes.

**Short replies.** In either mode, Paige aims for one to three plain sentences. She can add one brief gesture. When you say “you decide,” she should make that choice within your limits. She keeps established facts in the notebook. Ask for a detailed explanation whenever you want one. Dossiers, opening scenes and story simulations keep their full writing budget and requested level of explicitness.

**Short version** appears under the latest long or interrupted Paige reply. It makes one optional call on Paige’s connection with just that reply and whether it was interrupted. It leaves the notebook unchanged. The summary stays in chat. For new replies the panel distinguishes the five-minute time limit from a model length limit. Older stopped replies have no recorded cause. Finished pieces stay saved. **Retry** may roll back the last reply’s notebook edits before generating again.

**Full board** opens the desk across the window. Choose **Split view** for chat alongside it or **Wide chat** for conversation alone. Esc closes an open card first, then steps back through the layouts. Paige remembers the layout.

In **Surprise me** or while any pieces are covered, every layout sticks to your persona, agreed Day one page and known faces and places. The map stays tucked away. An unfamiliar card needs confirmation for a temporary peek. Closing it covers it again. On an ordinary desk, **Surprise me** previews this view locally. It leaves Chat mode and Notebook covers unchanged.

**Save a backup** in Settings downloads the whole chat and notebook as a file. **Load a backup** brings one back, and also takes Paige's own `session.json` from her storage folder. Whatever was open is kept in Paige's storage.

**First messages are written in** (Settings) picks the perspective for the first messages Paige writes. By default it matches your main chat preset: Paige reads that preset once to see how it writes (plain "third person" counts as from the outside), and again only when the preset changes. If the preset doesn't say, or the presets permission isn't given, she writes third person from the outside, never showing the main character's private thoughts. You can also pick a perspective yourself.

If a reply ends before Paige finishes (it hits the length limit, or breaks off in the middle of a piece), a note under it says so and what didn't make it in, with **Ask her to finish**. The notebook also lists what isn't on the card yet, so you know when it's safe to play.

**Character card or narrator card.** Give Paige your pitch and she says what shape it wants: a character card about one person, or a narrator card where the card is the voice running a whole world and cast. On a narrator card the Narrator piece is the description and every person is in the lorebook. Bring a narrator card back to fix it like any other.

**Short and long lorebook entries.** Side characters, locations, and every lead on a narrator card go in the lorebook as a pair in one group: "Name (Short)", always on, with who or what they are, their place in the story and their Look, and "Name (Long)", the full piece, keyed on their name with Group Override on, so it takes the short one's place whenever they come up. A group override can remove Short before Lumi drops Long for lack of room. Check the actual prompt if someone seems to disappear. Items, factions, history and concepts stay keyword-only. Bringing a card back reads each pair as one piece and keeps the short half in step; an older card gets its pairs on the next save (a narrator card's old cast list is switched off). Lumiverse can send grouped entries out of order while Max Activated Entries is 0, so set it to a big number, like 500, in the lorebook menu's Activation Settings. Paige says so the first time she makes pairs.

**What the model sees.** When fixing a card with roleplay reading on, **What the model sees** sends Paige the full prompt your main model gets for that chat, built by Lumiverse without calling the model: the preset's blocks, the card, the lorebook entries that fired, and what extensions add, with sizes. She reads it once, keeps what matters in a Notes piece (never saved to the card), and sorts each problem by where it comes from: the card, the preset, an extension, or the model, with a cheap test to confirm. She never repeats Grimoire's plans to you. If her notes aren't enough, she asks for another look and you get a button.

**Bringing fixes into your chat.** When Paige wraps up a fix she says how to get it into the chat you're playing. For small changes she writes an OOC note (in a box with a Copy button) that names the changes and lets them show gradually, with nobody remarking on them; for big ones she recommends a new chat or where to fork from.

**Mysteries, only when the story has one.** Paige never adds a mystery on her own. When your pitch has one, she asks once who runs it: Grimoire's mystery mode (the card states the question and who's involved, with no clues or answers, so the two don't fight) or the card itself (answer and clues kept together in one secret entry, with a warning that the narrator can see it).

**Characters who want something.** Each lead gets a Drive in place of the old Personal goal: what they want (aimed at you or running through you), why now, what's in the way, how they go after it and what they switch to when blocked, and the one thing they won't give up even for you, so warm characters don't just fold and agree. Paige drafts it herself and shows it for keep or change. Side characters want something from you, the Scenario's threads move in visible steps if nobody steps in, and Paige builds pressures, not answers: she never decides how things end. Before writing anyone's Drive, she lays out the whole cast's wants together, where they collide and where you sit between them, and keeps that picture as a "How they fit" note so every Drive matches it. At the hand-off she sums up the card's engine in one line.

**First messages with somewhere to go.** Paige plans each first message before writing it, so each one is a different way in, not the same scene reworded. They start mid-scene, give your character a sentence or two of footing from your persona (never what you do, never a backstory recap), keep to two or three named people, skip head-to-toe looks, and end on two or three lanes inside the scene: someone talking to you, something to look into, a pressure. She checks each one before showing it. Light thinking steps up to Medium while she writes them. The Scenario gets a Threads in motion section so the story keeps bringing you things after the opening. Secrets are labeled so the narrator keeps them until they're found.

**Only new looks go to LumiCast.** Paige remembers what she last sent LumiCast for each character. Saving or updating a card sends only people LumiCast hasn't seen; a changed look (new clothes, a new age) is listed with its own checkbox, off by default, since LumiCast makes a second profile rather than touch one you may have tweaked. Changing someone's role or attitude doesn't count as a new look. Each look carries the card it belongs to (id and name) and a role (main characters are leads, side characters regulars), so Lumi Studio can file faces under the right story.

**Push-back and names.** Paige treats a question as a question, not an order: she keeps an idea when it's good and says why, names the cost of your ideas before agreeing, finds the cause of a problem before offering fixes, and checks her own work before showing it. For new names she thinks of five and offers the last, and skips a list of names every model overuses.

**Looks for LumiCast.** Every character (main, side and persona) gets one full Appearance section: age and height, body, skin, hair and bangs, face, nose, eyes, eyebrows, mouth, and outfit, in plain facts. Paige fills in anything you didn't decide, so faces stay the same from picture to picture. No moods, metaphors or anime terms in a look. Everyone gets a specific hairstyle and a signature detail, and nobody in the cast is described with the same body words or hair and eyes as someone else, so pictures don't blend them.

**Short looks for the story, full looks for pictures.** Each person also gets a two-sentence Look. The story model reads only that; the full Appearance goes to LumiCast and sits on the card in one switched-off entry, "Looks for pictures", which the story never reads. Bringing the card back to Paige puts the full looks back in her notebook. (LumiCast 0.25.5 or newer also reads that entry when you use its card reader.) Narrator-card leads stay about half the length of a full main character, and the Make section and Paige's hand-off say roughly how many tokens the card puts in front of the model each turn.

**Warns when the cast gets big.** Cards play best with one lead and a couple of side characters. When the notebook goes past that, or a narrator card's people plus what's always on come past about 6k tokens, the Make section says so and names who to cut or fold into someone else first: the people the other pieces mention least, and the bigger one on a tie. Paige says the same at the hand-off, and checks a pasted plan's cast before building anyone. She never cuts anyone on her own.

**Card rules.** Each fact lives in one piece (Paige checks for copies at the hand-off), pieces say what's true instead of "don't" lines, every character says where they stand with you right now so relationships don't rush, characters get a home outfit, shared things (an oath, a power) live in one lorebook entry, and trigger words include nicknames and descriptions but not everyday words. In fixing mode Paige has a list of common problems and where they come from.

**Reading the roleplay with trackers.** If your preset has regex scripts that keep trackers and status boxes out of the main chat's prompt, Paige runs the same ones over the roleplay she reads, so she gets the story and can read further back. Next to the switch, **How far back** picks Recent, More, A lot or Whole chat; further back costs more on every message. It needs the regex_scripts permission; scripts that use macros are skipped.

**Plans from a planning chat.** Paste a plan that starts with "PLAN FOR PAIGE" (from a cheaper planning chat with another AI) and Paige saves it to the notebook, treats what you and the planner decided (cuts and renames included) as settled, drafts what it settles, and asks only about the gaps. Bring back a card with a plan and she skips "what went wrong": the plan is the target. She says what each cut touches on the card and how she'd rework it, and asks once about anything on the card the plan never mentions. On an NSFW card she knows the planner leaves the sexual side to her on purpose (the [detail for Paige] markers), digs into it before writing sheets without remarking on the gaps, and says what it changes in the plan. If the plan's Pitch line names a mystery, she sets it up for Grimoire's mystery mode without asking, and flags any clue, answer or line that clears someone that slipped into the plan, keeping it off the card. **Copy planning brief** (Settings) copies what to tell that planning chat first: where the card gets played (Lumiverse, a small cast, few invented terms, Grimoire doing the plotting, a signature detail for each person's pictures, nothing tied to one model) and the exact plan format Paige reads, including Decided and Changes from the card lines so settled choices stay settled. Your lines from What Paige knows about you ride along.

**Long sessions.** For ordinary authoring requests Paige keeps every message you wrote. In the copy sent to the model, she replaces earlier saved drafts with brief markers and includes the current notebook. When chat text exceeds about 120,000 characters, Paige shortens older replies in steps of about 30,000 characters, keeping the beginning and end when possible. She protects the latest reply and up to 30,000 characters of recent unsaved replies since the last card piece was saved. In very long chats some older replies can drop out entirely. Your words and protected replies can exceed that budget. The transcript and backups keep the full conversation. Attached images and model previews still follow their own rules.

**Caching and token counts.** The session starts with creation or repair rules. Attaching a picture or roleplay, using a review or changing perspective leaves those rules stable. Changing interview mode or saved preferences can change the prefix. On Claude through OpenRouter or Anthropic, Paige marks the rules, optional roleplay and earlier chat separately for caching. Adding or changing the roleplay can invalidate the following chat cache. GPT models save the cache at the end of your newest message, so for them the notebook goes after it and the chat above can be reused. Cache hits depend on the provider. Reported token counts survive a reload. If the provider omits counts or an older backup lacks them, the panel shows “Token counts unavailable” only for the latest reply.

**NanoGPT and HTTP 503.** Lumi controls NanoGPT caching. If **Sticky Provider** is enabled, the service may return a 503 when the previous provider is unavailable. In **Connections**, turn off **Sticky Provider**, save, then use **Retry** in Paige. Prompt caching and the existing TTL can stay on. Leave **Force Cache-Capable Routing** off to avoid possible pay-as-you-go charges. A 503 can also indicate a temporary outage. Paige never changes routing or automatically resends a failed request.

**Delete a message.** Each message has a small × (it shows on hover, or faintly on a phone). Press it twice to take that message out of the chat, so Paige stops seeing it. Handy for a refusal, since one left in the chat makes more likely. Your notebook keeps any pieces the message saved.

**Pictures.** Send a picture with a message (the picture button, paste, or drop it on the chat): a character, a place or a mood. Paige writes the look straight from it, so LumiCast's pictures match your art. She sees each picture once, with its message, and writes down what she needs, so it doesn't cost more on every turn. Pictures are shrunk before sending and kept in Paige's storage. When you make the card you can pick one as the card's picture. Paige's model connection has to be one that can see pictures.

**What Paige knows about you** (Settings) is a short note of your tastes, one per line. Paige starts every card from it, so she asks less about things she already knows. When she learns a lasting taste, she suggests a line under her reply with **Add** and **No thanks**; nothing is added without your yes. She's told to keep card details out of it and not to make every card alike.

**Start over** is at the top of the panel. Press it twice to clear the chat and notebook; the old chat stays in Paige's storage, and cards you made stay in Lumiverse.

**Retry** takes back Paige's last reply (and anything it put in the notebook) and asks again.

## Surprise me

For when you want to make the characters and still get to know them by playing.

1. Pick **Surprise me** in Chat and tell Paige the idea, who's in it, how they look and what's off limits. She asks three questions at most.
2. She writes **What you know on day one**: where you are, who you know, what has already happened between you and who else knows. It uses plain words, sexual ones included, and says how far things have gone. Correct it in Chat until it's right.
3. **Build the rest** writes everything else out of sight, a few pieces at a time. It usually takes six to eight Paige calls. Each step is saved, so you can stop and press **Finish building** later.
4. A separate check then compares every piece to day one and fixes anything that treats something as already happened when it hasn't. It gets the page and the pieces, not the chat. It checks a second time if it changed something. Pieces you edited yourself are left alone, and you're told if one may not match.
5. **Make my card** as usual.

Covered pieces show a name only if day one mentions it, plus the person's Look. Reviews, tests and the wording scan are hidden while anything is covered, because they quote the pieces. **Open it anyway** shows one piece, and **Uncover everything** shows them all.

If something plays wrong, tell Paige what happened. She fixes it out of sight and says what will feel different, not why, unless you ask. Then press **Check it against day one** and update the card. Bringing a covered card back later keeps it covered.

## Finding a premise and writing openings

Open **Chat → Brainstorm** even with an empty notebook. Choose who takes the lead, mix any of six play styles, and set content and plot separately. Leave the optional starting point blank for a surprise. **Pitch three ideas** uses one Paige call. Retry rerolls the pitches. Tell Paige which parts to develop in a normal message. Brainstorming leaves the notebook, Grimoire and your preset alone.

Once you have a premise, **Notebook → Draft four openings** asks Paige for a direct opportunity, an unexpected personal encounter, something suspicious to investigate and an ordinary day. It can append up to four new greetings. Existing openings and other pieces stay intact. New greetings start checked for export. Open any greeting and choose **Test this opening** to try it without changing which ones are kept.

## Review with Paige

Open **Notebook** and choose a check. Paige replies in Chat. These buttons leave your dossiers and card alone, even if the model returns a replacement piece. Ask Paige to apply any edits you like in a normal message.

- **Playtest the opening** uses two calls. The story model tries waiting, refusing and focusing on someone or asking for context. Paige reviews those replies on her own connection and reports where the scene works or stalls. Chat keeps her review and the settings label. Simulated replies are only passed to the review call.
- **Check the cast** looks for people who react alike, conflicts that never lead to action and characters who drop their goals too easily.
- **Slim this card down** proposes specific cuts to repetition and estimates the savings. Paige is instructed to keep your cast, explicit details, language, limits and mechanics intact. She uses your chosen balance of plot and intimacy.
- **Learn from this chat** appears after you bring a card back and enable **Let Paige read the roleplay**. It uses the selected chat and reading range. Paige can suggest one lasting preference. **Add** puts it in About me for future cards. **No thanks** leaves it out.

Cast, slimming and learning use one model call apiece. Retry repeats the whole check.

### Starting state and continuity

In **Notebook → Paige’s notes → Starting state**, keep a short account of what already happened, what happens for the first time in each opening, who knows what, and what could change later. For example, two regulars have been meeting at the ferry for months. The captain sees them together for the first time today. She can suspect a deal without knowing its terms. A later confrontation depends on what they say.

Paige is asked to maintain this note as decisions change. You can correct it directly or clear and save it. It travels with the notebook, backups and authoring requests. Paige excludes the note from card exports and story simulations. On an existing draft, start by recording the agreed facts. Saving the note leaves the playable text alone.

- **Continuity** runs locally in the notebook and beside the save button. Expand it for possible timing problems, missing Short cues, repeated words, rigid instructions and ambiguous openings. Check the default by its text. An ambiguous greeting revision goes into a separate entry. Flags can be intentional and a clean scan can miss conflicts.
- **Check continuity** uses one Paige call to compare kept openings, character knowledge, lore, examples and Short entries against the premise. **Check flexibility** uses one call to look for scripts that crowd out character choices. Both reviews allow more notebook text than normal chat. Large notebooks can still be abbreviated.
- **Test different moments** tries one to five independent situations with the playtest settings. Select an opening or start without one. Give each case a player turn and optionally describe what has happened so far. Blank turns are skipped. Only the reviewer receives your expected behavior. Allow one story call per case plus one Paige review. An unusable reply stops the run. With no usable replies the review is skipped. Retry repeats the run. Inputs stay in chat and backups. The story requests use estimated lore without live history or Grimoire.
- A public **At start** line in **In play** can carry the opening relationship into Short. Use at most 120 characters. Include any conditions in the same **Wants** field. Paige omits oversized or private-marked wants from Short. Check the preview before saving.

### Test this character

Open a lead or side character in **Notebook**. **Test this character** uses three calls. Two separate story requests get the same preset settings and five situations, once with just the Short profile and once with the full story profile. The situations cover a costly favor, refusal, a challenge to a boundary, unexpected affection and time alone. Paige compares the responses in a third call. The report separates story and review calls, token counts where provided, and how many numbered replies came back. Those counts measure coverage, not character quality. No live chat, other cast or Grimoire is supplied to the simulations. A character who always gets a full description has a hypothetical Short for this test.

Paige is asked to give characters three public cues in an **In play** section. Voice describes how they speak, Boundary describes a priority or limit and any defining exception. Fallback captures their characteristic response to refusal. Each labeled value is one line of up to 120 characters. Longer values stay in the full profile. **Story text preview** shows the actual Short. Keep private facts out of these lines.

An existing draft stays as written. For someone without an In play section, open **Review suggested cues** if the comparison offers all three. Check the wording before choosing **Add cues**. This appends the lines to the notebook only. You can edit them there, test again and save the card when ready.

**What would they do?** lets you set expectations for either test before the run. Only Paige’s reviewer sees that note. For example, one character might leave someone alone when asked. An obsessive character might follow them or try to block the door. Paige checks both against the written motives, circumstances and exceptions, including what could change their minds. The player controls their own reaction. Creator limits and out-of-character stops still apply. Adult detail, intensity and plot balance remain author choices.

### Test a sequence

Expand **Test a sequence** in the same dossier. Choose **Privacy and departure**, **After intimacy**, **Renewed interest** or **Pressure and affection**, or write your own. Add an optional recap and 2–4 player turns, one per line. Each turn is a separate story call capped at 600 output tokens or the preset’s lower limit. Previous replies carry forward within that version only. A single preset snapshot is shared across versions.

| Profiles | Story calls | Paige reviews |
| --- | ---: | ---: |
| Full only | 2–4 | 1 |
| Short vs Full | 4–8 | 1 |
| Full vs temporary change | 4–8 | 1 |

The temporary change is appended to the second Full profile for the test. It never edits the dossier. **Retry** repeats the whole test with the current saved settings and dossier. The script, expected behavior, temporary change, report and review stay in Paige’s chat and session backups. Paige discards the simulated replies after review. Tests send the relevant text to your selected providers.

An empty, filtered or cut-off reply stops that branch. If no replies can be evaluated, Paige skips the review. Incomplete comparisons cannot offer **Add cues**. For a mismatch, look for the specific behavior, a possible cause and a suggested follow-up test. Try changing one thing at a time.

### Testing with your Lumi preset

1. In Lumi, open the chat you play in, select your preset and save your choices in **Configure Prompt Variables**. Keep that chat open for chat or character profiles. Grant Paige **presets** and **chats** access to read those settings.
2. In Paige → **Settings** → **Opening playtest**, choose **Follow the active Lumi preset** or **Use story preset** to pin a specific preset. Follow uses the default connection’s preset if Lumi has no active selection. Existing explicit preset selections carry over. **Quick** skips presets and uses Paige’s connection for all calls.
3. Pick a **Playtest connection** if the story model differs from Paige’s. **View active settings** shows the connection, preset, profile source, variable choices, enabled blocks and warnings without a model call. Save settings, then run an opening, character or sequence test in Notebook.

Each playtest and retry reads fresh saved settings. Paige uses Lumi’s same-origin profile API to check for matching overrides. If profile lookup fails or the profile belongs to a different preset, the result flags that Paige used the preset’s own values. If the selected preset itself is unreadable, the test stops. Paige never changes your preset, profile or chat.

This is a draft simulation. Paige builds the opening from your first kept greeting or scenario and estimates which entries fire using whole-word matches. She applies readable preset blocks, saved switches and other prompt variables, common sampler settings and a 1,800-token response cap. Lumi resolves remaining macros in a dry pass. Live history, Grimoire, recursive lore activation, sealed blocks, character tag filters and custom provider request bodies are outside the simulation. Chat-dependent macros and message placement can differ from live play.

In **Notebook → Paige’s notes**, open **Decisions for this card** to review or edit choices Paige records during the interview. **Keep the full cast when trimming** replaces suggestions to cut people with a reminder to keep them. Decisions stay in this session and its backup. Saving a card or a fix leaves them out of the story.

Open **Story text preview** in a character or place dossier to see what Paige prepares for the story. A paired character’s Short can include a brief want and public behavior cues. Paige adds a first-name trigger when the name appears on its own in playable text and passes checks for titles and collisions. Check the trigger list for ambiguous names. Explicit aliases still work.

The Relationship map and Notebook estimate a quiet scene, a scene with the two largest increases when there are more than two paired people, and the full cast. Each active Long replaces its Short. These are rough text estimates before extra lore, chat history and preset costs. Use **What the model sees** on an existing chat to inspect a Lumiverse dry run.

**Check lore** is available after **Bring a card** → **Let Paige read the roleplay**. Select the matching chat and press **Check lore**. Lumi builds a dry run without a model call. Paige checks saved character pairs against the lore breakdown and assembled prompt. She reports Short, Long, both, neither found or unverified. Unsaved edits, custom macros, ambiguous labels and role placement can limit matching. Budget drop counts are global. A missing match alone cannot establish why an entry disappeared. This check returns the summary only. **What the model sees** includes the summary with its full report.

## Fixing a card you've played

**Bring a card** (top of the panel) lists your cards. Pick one, any card, not just ones Paige made, and she reads the whole card and its lorebook into a fresh notebook. What was open before is kept in her storage. She starts by asking what you wanted from playing it and what happened instead. Then she finds the causes, says honestly how big the fix is (a tweak, a reworked piece, or rethinking the premise), tests her own ideas before offering them, and rebuilds pieces with her normal section-by-section flow when they need it. While fixing, Light thinking steps up to Medium, since diagnosing a whole card takes more thought than building one section.

- **Let Paige read the roleplay**: switch it on and pick one of the card's chats. Paige reads the end of it (about the last 24,000 characters) with every message you send her, so she can see the problem herself. It costs more per message, so switch it off once she's seen enough.
- **Update "card name"** saves only the pieces that changed, back where they came from: the description, scenario and other card fields, the greetings, and each lorebook entry in its own lorebook. A piece you delete from the notebook is switched off in the lorebook, not deleted, in case another card shares it. New pieces go into a "· Paige" lorebook attached to the card.
- **Save as a copy instead** leaves the original card exactly as it is (for chats you don't want changed) and makes a new card with its own copy of the lorebook. The copy has no picture; add one in Lumiverse. After that, Update saves to the copy.
- A very big lorebook (over 300 active entries) only brings its first 300 into the notebook; the rest stay as they are.

### Retheme a card

Import the card into Lumi, then choose **Bring a card → Notebook → Retheme a card**. Use the most complete export you have. Paige can flag a listing repeated as the description, embedded scene instructions, private viewpoints and freeform starts. She can only see what Lumi imported. **Find mentions** checks literal words across the kept pieces for free. Try it before and after editing. Open the individual results to read excerpts.

1. **Understand**. Choose Remove, Replace, Reinterpret or Reconstruct. Say what should change, what must survive and what you want to discuss. Protect exact passages by pasting one excerpt per line. Analyze asks Paige for evidence, gaps and a plan. You can save a plan without calling a model. Creator notes and tags are editorial references. Saving or loading a separate preference for a named creator is opt-in.
2. **Audition**. Compare three treatments of one moment before committing to a direction. Add feedback and use Discuss to refine the plan. For instance, keep the same teasing rhythm and the reason one person feels left out, even if the recurring object of attention changes.
3. **Rework**. Preview free HTML cleanup, optionally cutting a recognized intro menu and everything after it or normalizing triple-brace names. Check what would be lost. AI edits use the plain text of illustrated descriptions. You can focus on a single piece. Review the proposed text, edit it or skip individual pieces. Paige checks protected excerpts, name macros, trigger headers, recognized scene instructions and freeform periods. Apply changes the notebook only.
4. **Compare with original** before saving. Choose a matching opening and give both versions the same one to four player turns. Each version keeps its own history unless you choose fresh starts. Vote to reveal which was the original. You can feed your verdict back into the plan. The comparison uses your playtest settings, including the selected story preset and saved variables when available. Lore activation is approximate. Live chat history and Grimoire are absent.
5. **Save the copy** is selected after applying. Untick it only if you want to update the original. Saving establishes a new baseline and clears the plan, so export a notebook backup first if you want to revisit the analysis.

Analysis, discussion, auditions and AI previews each use one Paige call. These calls include your plan, About me, card context and available creator reference. Paige flags pieces omitted from the 100,000-character editorial view and requires a narrower edit for large cards. Blind testing uses two story calls per player turn. Optional assessment adds a Paige call with both runs and your plan. Samples stay out of notebook backups. One comparison is a spot check. Try a different opening if the voices sound right but the relationship feels off.

On original cards, Paige can use short first-person passages, conflicting accounts of the same event, private beliefs, practical schedules and ordinary routines that change meaning. These are options for writing fresh characters. Your chosen intensity and plot balance still guide the card.

## LumiCast and Lumi Studio

Tick "Also send everyone's looks to LumiCast" before Make my card. Paige sends each character's look (and your persona's) to LumiCast 0.14.1 or newer, which translates them in the background with its own settings. Each one lands in Lumi Studio 1.13.1 or newer as a new reusable character or persona. Nobody already in Lumi Studio is ever replaced: a taken name is saved as "Vesper 2", Paige tells you, and Lumi Studio marks it **needs a new name** until you rename it. Progress shows under the button: who's done, who LumiCast is on and which step, a running clock, and a warning if it goes quiet. If the provider rate-limits, LumiCast waits and tries again twice before giving up. **Choose who to send** opens a list to tick; only the ticked ones are sent, and anyone who didn't make it last time is ticked for you. (LumiCast 0.14.3 or newer shows the steps.)

## What changed from the card

Only what running inside an extension needed:

- Finished pieces go into the notebook instead of being copied by hand, and the hand-off tells you to check it.
- Paige uses her own prompt for writing and reviews. She can read your preset for first-message perspective and use it for the playtest simulation.
- First messages and the new optional persona step come out as pieces the app can pick up.
- The pointer to the single-character version of Paige is gone from her greeting.
- The quoted song lyric in her sign-off is now a short reference to it.

## Build

```
bun install
bun test
bun run build
```

`dev/preview.html` runs the real panel and backend against a pretend Lumiverse (`bun build dev/preview.ts --outdir dev/build --target browser` first).
