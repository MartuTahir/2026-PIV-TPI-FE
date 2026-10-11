import { contentActionItems } from './section-content-actions';

describe('contentActionItems', () => {
  it('offers activities and subsections on a root section', () => {
    expect(contentActionItems(true).map(item => item.id)).toEqual([
      'add-resource',
      'add-subsection',
    ]);
  });

  it('never offers a subsection inside a subsection', () => {
    expect(contentActionItems(false)).toEqual([
      { id: 'add-resource', label: 'Actividad o recurso' },
    ]);
  });
});
