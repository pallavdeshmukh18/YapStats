import fixedFieldsJSON from "../../../../../backend/evaluation/fixtures/roast-fixed-fields-120b.json?raw";
import capturedJSON from "../../../../../backend/evaluation/fixtures/roast-fiction.json?raw";
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { redactExcerpt } from '../excerpts';
import { validOutput } from '../contracts';
import { prepare, useAIStore } from '../state';
import { useAppStore } from '../../../app/store';
import { sample, request, caps, capabilityEnvelope, jsonResponse, reportOutput } from './fixtures';
const names = { a: 'Aster', b: 'Birch', c: 'मित्र Alias' }, mapping = { a: 'p1', b: 'p2', c: 'p3' };
function requestFixture() {
  return { ...structuredClone(request), consent: { aiProcessing: true as const, shareExcerpts: false }, options: { intensity: 'gentle' as const, format: 'report' as const }, conversation: { ...structuredClone(request.conversation), statistics: { totalMessages: 40, participantCounts: [{ participantId: 'p1', messageCount: 22 }, { participantId: 'p2', messageCount: 18 }], mediaMessages: 0, linkMessages: 0 }, excerpts: [] as { id: string; participantId: string; text: string }[] } };
}
beforeEach(() => { useAppStore.getState().reset(); useAIStore.setState({ capabilities: null }); });
afterEach(() => { useAIStore.getState().clear(); vi.unstubAllGlobals(); });
describe('local excerpt review and strict developed-report contracts', () => {
  it('redacts known Unicode display names, contacts and links locally, including longest matches', () => {
    expect(redactExcerpt('Aster and Birch with मित्र Alias: a@example.com +91 98765 43210 https://private.invalid/x', names, mapping)).toBe('p1 and p2 with p3: [email] [phone] [link]');
    expect(redactExcerpt('Ann Smith / Ann', { a: 'Ann', b: 'Ann Smith' }, { a: 'p1', b: 'p2' })).toBe('p2 / p1');
    expect(redactExcerpt('a+b', { a: 'a+b' }, { a: 'p1' })).toBe('p1');
  });
  it('trims padded names, respects word boundaries, and prevents aliases from bypassing contact redaction', () => {
    expect(redactExcerpt('Alice said hi', { a: ' Alice ' }, { a: 'p1' })).toBe('p1 said hi');
    expect(redactExcerpt('always talking really loudly with Al', { a: 'al' }, { a: 'p1' })).toBe('always talking really loudly with p1');
    expect(redactExcerpt('reach me at alice@example.com', { a: 'com' }, { a: 'p1' })).toBe('reach me at [email]');
    expect(redactExcerpt('visit https://secret.example.com/private and www.secret.example.com/x', { a: 'https', b: 'www', c: 'link' }, { a: 'p1', b: 'p2', c: 'p3' })).toBe('visit [link] and [link]');
  });
  it('keeps drafts out of ordinary requests and requires separate opt-in for roast reports', () => {
    const r = sample(), id = r.participants[0].participantId;
    useAppStore.setState({ report: r, participantDisplay: { [id]: 'Aster' } });
    const excerpts = [{ participantId: id, text: 'Aster sent this synthetic sample.' }];
    const off = prepare('roast', { format: 'report' }, r, excerpts, false);
    const other = prepare('summary', {}, r, excerpts, true);
    const brief = prepare('roast', { format: 'brief' }, r, excerpts, true);
    for (const result of [off, other, brief]) {
      expect(result.status).toBe('ready');
      if (result.status === 'ready') { expect(result.request.conversation.excerpts).toEqual([]); expect(result.request.consent.shareExcerpts).toBe(false); }
    }
    const on = prepare('roast', { format: 'report' }, r, excerpts, true);
    expect(on.status).toBe('ready');
    if (on.status === 'ready') { expect(on.request.conversation.excerpts[0].text).toBe('p1 sent this synthetic sample.'); expect(on.request.consent.shareExcerpts).toBe(true); }
  });
  it('revokes consent, clears cache and drops samples on report reset', async () => {
    const r = sample(); useAppStore.setState({ report: r });
    useAIStore.getState().editExcerpts([{ participantId: r.participants[0].participantId, text: 'Synthetic sample.' }]);
    useAIStore.getState().allowExcerpts(true); useAIStore.getState().allow(true);
    useAIStore.getState().editExcerpts([{ participantId: r.participants[0].participantId, text: 'Edited sample.' }]);
    expect(useAIStore.getState()).toMatchObject({ consent: false, shareExcerpts: false, cacheSize: 0, entries: {} });
    expect(useAIStore.getState().excerpts[0].text).toBe('Edited sample.');
    useAppStore.getState().reset(); expect(useAIStore.getState().excerpts).toEqual([]);
  });
  it('revokes excerpt consent on capability refresh without sending samples', async () => {
    const r = sample(); useAppStore.setState({ report: r });
    useAIStore.getState().editExcerpts([{ participantId: r.participants[0].participantId, text: 'Synthetic sample.' }]); useAIStore.getState().allowExcerpts(true);
    const fetcher = vi.fn(async () => jsonResponse(capabilityEnvelope())); vi.stubGlobal('fetch', fetcher);
    await useAIStore.getState().check();
    expect(useAIStore.getState().shareExcerpts).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1); expect(fetcher.mock.calls[0]).not.toContain('Synthetic sample.');
    expect(useAIStore.getState().capabilities?.promptVersion).toBe(caps.promptVersion);
  });
  it('accepts long paragraphs with programmatic facts and exact multiline quotes containing numerical text', () => {
    const req = requestFixture(); req.conversation.excerpts = [{ id: 'e1', participantId: 'p1', text: '100% synthetic sample\n\nwith a photo reference.' }];
    req.consent.shareExcerpts = true;
    expect(validOutput('roast', reportOutput(req), req)).toBe(true);
  });
  it.each(['wrong number', 'wrong quote', 'wrong reference', 'unknown person', 'numerical prose', 'invented real event', 'duplicate paragraph', 'missing subject'])('rejects %s in the frontend mirror', reason => {
    const req = requestFixture(); req.conversation.excerpts = [{ id: 'e1', participantId: 'p1', text: 'Synthetic excerpt.' }];
    const output = reportOutput(req);
    switch (reason) {
      case 'wrong number': output.lines[1].text = output.lines[1].text.replace('22 messages', '999 messages'); break;
      case 'wrong quote': output.lines[1].text = output.lines[1].text.replace('Synthetic excerpt.', 'Invented excerpt.'); break;
      case 'wrong reference': output.lines[1].evidence = ['stats.participantCounts.p2']; break;
      case 'unknown person': output.lines[1].text = output.lines[1].text.replace('Imagine p1', 'Imagine p99'); break;
      case 'numerical prose': output.lines[1].text += ' There were 99 shows.'; break;
      case 'invented real event': output.lines[1].text = output.lines[1].text.replace('Imagine p1', 'p1 actually booked a theatre'); break;
      case 'duplicate paragraph': output.lines[2].text = output.lines[2].text.split('\n\n').slice(0, -1).join('\n\n') + '\n\n' + output.lines[1].text.split('\n\n').at(-1); break;
      case 'missing subject': output.lines.splice(2, 1); break;
    }
    expect(validOutput('roast', output, req)).toBe(false);
  });
});

it('accepts captured provider fiction while independently binding all numerical facts', async () => {
  const captured = JSON.parse(capturedJSON) as { sections: { paragraphs: string[] }[] };
  const req = requestFixture(), output = reportOutput(req);
  output.lines.forEach((line, i) => { line.text = [line.text.split('\n\n')[0], ...captured.sections[i].paragraphs].join('\n\n'); });
  expect(validOutput('roast', output, req)).toBe(true);
  output.lines[1].text += ' You always ignore replies.';
  expect(validOutput('roast', output, req)).toBe(false);
});

it("validates fixed-field provider prose without global fictional-word false positives", () => {
  const req = requestFixture(), output = reportOutput(req);
  const captured = JSON.parse(fixedFieldsJSON) as Record<string, { setup: string; callback: string }>;
  const keys = ["opening", "participant_1", "participant_2", "closing"];
  output.lines.forEach((line, i) => { line.text = [line.text.split("\n\n")[0], captured[keys[i]].setup, captured[keys[i]].callback].join("\n\n"); });
  expect(validOutput("roast", output, req)).toBe(true);
  output.lines[0].text += " Every message doubles the count.";
  expect(validOutput("roast", output, req)).toBe(false);
});
