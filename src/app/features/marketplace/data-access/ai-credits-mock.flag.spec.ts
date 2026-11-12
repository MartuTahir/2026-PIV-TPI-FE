import { AI_CREDITS_MOCK_TEMPLATE, withAiCreditsMock } from './ai-credits-mock.flag';
import { BaseTemplate } from './catalog-manage.models';

const BOOST: BaseTemplate = {
  templateId: 'tpl-boost-xp',
  itemType: 'BOOST_XP',
  name: 'Boost de XP',
  defaultCoinPrice: 200,
  parameters: [],
  defaultConfiguration: {},
};

describe('withAiCreditsMock', () => {
  it('adds nothing while the mock is off', () => {
    expect(withAiCreditsMock([BOOST], false)).toEqual([BOOST]);
  });

  it('adds the mock template when tpi-market lists no AI credits template', () => {
    expect(withAiCreditsMock([BOOST], true)).toEqual([BOOST, AI_CREDITS_MOCK_TEMPLATE]);
  });

  it('keeps the template of tpi-market when it lists one', () => {
    const real: BaseTemplate = { ...AI_CREDITS_MOCK_TEMPLATE, name: 'From tpi-market' };

    expect(withAiCreditsMock([BOOST, real], true)).toEqual([BOOST, real]);
  });
});
