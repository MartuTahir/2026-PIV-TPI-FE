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

  it('offers both challenge entries, after the resource, only where the roadmap is edited', () => {
    expect(contentActionItems(true, translate, true)).toEqual([
      { id: 'add-resource', label: 'Actividad o recurso' },
      { id: 'create-challenge', label: 'Crear desafío' },
      { id: 'add-challenge', label: 'Agregar desafío' },
      { id: 'add-subsection', label: 'Subsección' },
    ]);
    expect(contentActionItems(true, translate).some(item => item.id === 'add-challenge')).toBe(
      false,
    );
  });

  it('offers both challenge entries inside a subsection, without another subsection', () => {
    expect(contentActionItems(false, translate, true).map(item => item.id)).toEqual([
      'add-resource',
      'create-challenge',
      'add-challenge',
    ]);
  });

  it('never offers a subsection inside a subsection', () => {
    expect(contentActionItems(false, translate)).toEqual([
      { id: 'add-resource', label: 'Actividad o recurso' },
    ]);
  });
});
