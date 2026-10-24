import { NODE_DRAFT_KEY, NodeDraftStorage, type NodeDraft } from './node-draft.storage';

const DRAFT: NodeDraft = {
  unitId: 'unit-1',
  courseSectionId: 'section-1',
  intent: 'challenge',
  knownIds: ['material-1'],
  savedAt: Date.now(),
  form: {
    heading: 'roadmapNodes.newChallengeHeading',
    title: 'Bucles',
    description: 'Practicar for',
    url: '',
    isMandatory: false,
    nodeType: 'theoretical-challenge',
    challengeId: 'challenge-1',
    difficulty: 'BASIC',
    livesPolicy: 'RECOVERY',
    available: false,
    iconKey: 'generic_star',
    usesAi: true,
  },
};

describe('NodeDraftStorage', () => {
  let storage: NodeDraftStorage;

  beforeEach(() => {
    sessionStorage.clear();
    storage = new NodeDraftStorage();
  });

  afterEach(() => sessionStorage.clear());

  it('hands over the draft of its unit once', () => {
    storage.save(DRAFT);

    expect(storage.take(DRAFT.unitId)).toEqual(DRAFT);
    expect(storage.take(DRAFT.unitId)).toBeNull();
  });

  it('says which course section waits for the draft', () => {
    storage.save(DRAFT);

    expect(storage.waitingCourseSectionId()).toBe(DRAFT.courseSectionId);
  });

  it('drops a draft whose node type is not one the editor knows', () => {
    sessionStorage.setItem(
      NODE_DRAFT_KEY,
      JSON.stringify({ ...DRAFT, form: { ...DRAFT.form, nodeType: 'not-a-node' } }),
    );

    expect(storage.take(DRAFT.unitId)).toBeNull();
  });

  it('drops a draft whose difficulty is not one the editor knows', () => {
    sessionStorage.setItem(
      NODE_DRAFT_KEY,
      JSON.stringify({ ...DRAFT, form: { ...DRAFT.form, difficulty: 'IMPOSSIBLE' } }),
    );

    expect(storage.take(DRAFT.unitId)).toBeNull();
  });

  it('keeps whether the node uses the AI, and accepts a draft saved before that field', () => {
    storage.save(DRAFT);
    expect(storage.take(DRAFT.unitId)?.form.usesAi).toBe(true);

    const { usesAi: _dropped, ...withoutAi } = DRAFT.form;
    storage.save({ ...DRAFT, form: withoutAi });
    expect(storage.take(DRAFT.unitId)?.form.usesAi).toBeUndefined();
  });
});
