/**
 * The brief you paste into a cheaper planning chat (usually Claude) before building with Paige.
 * It says where the card gets played, and asks for the plan in the shape Paige's prompt expects:
 * first line "PLAN FOR PAIGE", a Pitch line (naming a mystery if there is one), a "How they fit"
 * part that Paige saves as its own note, and "[detail for Paige]" where the NSFW side is left to her.
 */

export const PLAN_HEADER = 'PLAN FOR PAIGE';

export const PLAN_FORMAT = `${PLAN_HEADER}
Pitch: two or three sentences: who, where, what's going on. If there's a mystery, say "Mystery:" and the question, with no answer or clues.
Card: character card (the story is about one person) or narrator card (a world, a group or a journey, and the card is the narrator)
NSFW: on or off
My character: who I play and why they're in this, in a line or two. Never what they do.

Lead
Name:
Who: role, age, one line
Signature detail: the one thing a picture should always show
Wants: their one main want, why now, and what's in the way
Won't give up: the one thing they keep, even for me
Where they stand with me: right now, at the start

Side characters (two at most, unless we agreed more)
- Name: role. Wants: what they want from me. Signature detail: ...

Places and lore (only what scenes need)
- Name: one line

How they fit
- Each person: their one main want, because ...
- Collisions: who wants the same thing, who stands in whose way, who needs me for what
- Where I sit: the two or more wants that pull on me
- Connections: Name -> You : what they want [want], Name <-> Other : where they collide [clash]

Starting state (when it matters)
- Already true, happening for the first time, and not yet true
- Who witnessed what, who suspects, and who has no way to know
- Important pairs on an ordinary day and under pressure, in private and in company
- What might change later and what could enable it, without scripting an outcome

Threads in motion (two or three)
- The pressure, and the visible steps it takes if nobody steps in. No endings.

Ways in: one or two places the first scene could start (optional)
Decided: choices we made that Paige shouldn't reopen (who or what we cut, renames, ideas we turned down), each with a short why
Changes from the card: only when reworking a card I already have: who or what is cut, renamed, merged or reworked. Paige asks about anything on the card this doesn't mention
Open questions: what we didn't settle`;

const RULES = `Where the card gets played
- I play in Lumiverse (it's like SillyTavern). The main character goes in the card; side characters, places and lore are lorebook entries that load when their names come up. On a narrator card every person is an entry and loads most turns, so a big cast gets heavy. My best cards were small: one lead and a couple of side characters. If the plan grows past that, say what you'd cut.
- My chat preset coins its own lore as we play. Keep invented terms few and plainly named. No glossaries, no lore dumps.
- My story extension, Grimoire, does the plotting during play: it tracks threads, keeps secrets, paces reveals, and can run a mystery with a locked answer. So plan pressures and who wants what, not a plot outline or a reveal script, and don't decide how anything ends. If there's a mystery, say so in the Pitch line.
- Pictures get made of everyone who recurs. Give each person a distinct look with one signature detail; Paige fills in the full look.
- I switch models and presets often, so nothing in the plan should depend on one.`;

/** The whole brief, ready to paste. `aboutMe` is "What Paige knows about you", added when it has anything in it. */
export function planningBrief(aboutMe = ''): string {
  const tastes = aboutMe.split('\n').map(l => l.trim()).filter(Boolean);
  return [
    "I'm planning a roleplay character card with you. When we're done, I'll paste your plan into Paige, a card-building assistant that writes the actual card, lorebook and first messages from it. Your job is the plan, not the card: talk it through with me a few questions at a time, push back when something's weak or generic, and keep it short.",
    RULES,
    ...(tastes.length ? [`What I like\n${tastes.map(l => (l.startsWith('-') ? l : `- ${l}`)).join('\n')}`] : []),
    `When the plan is settled
Write it out once, in one code block, in exactly this shape. The first line must be ${PLAN_HEADER}. Keep each line short, since Paige drafts the full pieces, and leave out any section with nothing in it.
If NSFW is on, keep the sexual side to the dynamics (who's drawn to whom, and what makes it complicated). Paige works out the details with me, so put [detail for Paige] where they'd go.
If I'm reworking a card I already have, fill in Changes from the card, and check the card for anything the plan quietly drops (a person, a rule, an exception) so it's either listed there or kept on purpose.

\`\`\`
${PLAN_FORMAT}
\`\`\``,
  ].join('\n\n');
}
