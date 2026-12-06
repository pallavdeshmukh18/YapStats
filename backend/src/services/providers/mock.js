import { mockRoastReport, writerOutput } from '../roast-report.js';
/** Deterministic development output; no model, network, persistence or fabricated events. */
export function createMockProvider() {
  return {
    async generate({ feature, request, catalog, planCatalog }) {
      if (planCatalog?.report) return JSON.stringify(writerOutput(mockRoastReport(planCatalog, request), planCatalog, request));
      if (planCatalog) return JSON.stringify(mockEvidencePlan(planCatalog));
      const limitations = ['Mock development output; no external AI was called. Only supplied aggregate facts are represented.'];
      const evidence = [catalog[0].id];
      const participants = request.conversation.participants;
      const observation = { text: 'The supplied aggregate snapshot provides recorded message activity.', evidence };
      const perParticipant = id => [`stats.participantCounts.${id}`];
      const outputs = {
        summary: () => ({ overview: 'A supplied conversation snapshot is ready for aggregate-based insights.', highlights: [observation], limitations }),
        participants: () => ({ participants: participants.map(({ id }) => ({ participantId: id, observations: [{ text: 'A message count is supplied for this participant.', evidence: perParticipant(id) }] })), limitations }),
        awards: () => ({ awards: participants.slice(0, request.options.count).map(({ id }) => ({ participantId: id, title: 'Chat Contributor', description: 'An example award tied to the supplied message count.', evidence: perParticipant(id) })), limitations }),
        roast: () => ({ intro: 'A tiny, friendly roast of the supplied chat snapshot.', lines: participants.slice(0, 3).map(({ id }) => ({ participantId: id, text: 'Your keyboard is auditioning for a tiny desk trophy.', evidence: perParticipant(id) })), limitations }),
        lore: () => ({ themes: [{ title: 'Recorded activity', description: 'Only aggregate activity is established here; message themes need approved supporting evidence.', evidence }], limitations }),
        wrapped: () => ({ headline: 'Your supplied chat snapshot', slides: [{ title: 'Recorded activity', body: 'This snapshot contains supplied message totals.', participantId: null, evidence }], limitations }),
      };
      return JSON.stringify(outputs[feature]());
    },
  };
}

export function mockEvidencePlan(catalogue) {
  const used = new Set();
  return { items: catalogue.claims.slice(0, catalogue.maximum).flatMap(c => {
    const style = Object.keys(c.styles).find(s => !['roast', 'awards'].includes(catalogue.feature) || !used.has(s));
    if (!style) return [];
    used.add(style); return [{ claimId: c.id, style }];
  }) };
}
