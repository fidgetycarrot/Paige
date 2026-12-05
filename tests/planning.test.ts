import { expect, test } from 'bun:test';
import { PLAN_FORMAT, PLAN_HEADER, planningBrief } from '../src/planning';
import { buildMessages } from '../src/prompt';
const allText = (ms: { content: unknown }[]) => ms.map(m => typeof m.content === 'string' ? m.content : (m.content as { text?: string }[]).map(p => p.text ?? '').join('\n')).join('\n');

test('the brief says where the card gets played', () => {
  const brief = planningBrief();
  for (const rule of ['Lumiverse', 'one lead and a couple of side characters', "say what you'd cut", 'No glossaries, no lore dumps', 'Grimoire', 'not a plot outline or a reveal script', 'say so in the Pitch line', 'one signature detail', 'nothing in the plan should depend on one']) expect(brief).toContain(rule);
});

test('the brief asks for the plan in the shape Paige reads', () => {
  const brief = planningBrief();
  expect(PLAN_FORMAT.split('\n')[0]).toBe(PLAN_HEADER);
  expect(brief).toContain('```\n' + PLAN_FORMAT + '\n```');
  expect(brief).toContain(`The first line must be ${PLAN_HEADER}`);
  for (const part of ['Pitch:', 'NSFW:', '\nHow they fit\n', 'Threads in motion', '[detail for Paige]', 'Decided:', 'Changes from the card:']) expect(brief).toContain(part);
  // Paige's own prompt looks for the same header and the same "How they fit" part.
  const sys = allText(buildMessages({ mode: 'full', blocks: [], turns: [{ role: 'user', content: `${PLAN_HEADER}\nPitch: x` }] }));
  expect(sys).toContain(`starting "${PLAN_HEADER}"`);
  expect(sys).toContain('its How they fit part');
});

test('your tastes ride along when you have any', () => {
  expect(planningBrief('  \n')).not.toContain('What I like');
  const brief = planningBrief('- I like slow-burn romance\nThe world brings things to me\n');
  expect(brief).toContain('What I like\n- I like slow-burn romance\n- The world brings things to me');
  expect(brief.indexOf('What I like')).toBeLessThan(brief.indexOf(PLAN_HEADER + '\nPitch'));
});
