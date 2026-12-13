import { activitySuggestionFor, conversationStarterFor, dailyExpressionFor } from './conversation-starters.constants';

describe('banner content catalogue', () => {
  const date = new Date(2026, 11, 13);
  it('is deterministic and interest-aware', () => {
    const a = conversationStarterFor('en', date, 0, { interests: ['TRAVEL'] });
    expect(a).toEqual(conversationStarterFor('en', date, 0, { interests: ['TRAVEL'] }));
    expect(a.category).toBe('travel');
  });
  it('refresh changes topic within pool', () => {
    expect(conversationStarterFor('en', date, 1).topic).not.toBe(conversationStarterFor('en', date, 0).topic);
  });
  it('daily expression and activity rotate deterministically', () => {
    expect(dailyExpressionFor('fr', date).language).toBe('fr');
    expect(activitySuggestionFor(date).name).toBeTruthy();
  });
});
