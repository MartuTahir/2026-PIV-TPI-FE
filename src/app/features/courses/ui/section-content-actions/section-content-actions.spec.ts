import { spanishI18n } from '../../../../core/i18n/i18n-testing';
import { contentActionItems } from './section-content-actions';

const i18n = spanishI18n();
const translate = (key: string): string => i18n.t(key);

describe('contentActionItems', () => {
  it('offers activities and subsections on a root section', () => {
    expect(contentActionItems(true, translate).map(item => item.id)).toEqual([
      'add-resource',
      'add-subsection',
    ]);
  });

  it('never offers a subsection inside a subsection', () => {
    expect(contentActionItems(false, translate)).toEqual([
      { id: 'add-resource', label: 'Actividad o recurso' },
    ]);
  });
});
