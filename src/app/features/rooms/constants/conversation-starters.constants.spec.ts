import { activitySuggestionFor, conversationStarterFor, dailyExpressionFor } from './conversation-starters.constants';

describe('banner content catalogue', () => {
  const date = new Date(2026, 11, 13);
  it('is deterministic and interest-aware', () => {
    const a = conversationStarterFor('en', date, 0, { interests: ['TRAVEL'] });
    expect(a).toEqual(conversationStarterFor('en', date, 0, { interests: ['TRAVEL'] }));
    expect(a.category).toBe('travel');
  });
  it('uses saved technology and work picks instead of silently falling back to the general pool', () => {
    expect(conversationStarterFor('en', date, 0, { interests: ['TECHNOLOGY'] }).category)
      .toBe('technology');
    expect(conversationStarterFor('ar', date, 0, { objectives: ['WORK'] }).category).toBe('career');
  });
  it('keeps beginner prompts simple on every rotation', () => {
    const beginner = { interests: ['TECHNOLOGY'], proficiency: 'BEGINNER' };
    expect(conversationStarterFor('en', date, 0, beginner).topic)
      .toBe('What app do you use every day?');
    expect(conversationStarterFor('en', date, 1, beginner).topic)
      .toBe('What app do you use every day?');
    expect(conversationStarterFor('de', date, 0, beginner).language).toBe('en');
  });
  it('refresh changes topic within pool', () => {
    expect(conversationStarterFor('en', date, 1).topic).not.toBe(conversationStarterFor('en', date, 0).topic);
  });
  it('daily expression and activity rotate deterministically', () => {
    expect(dailyExpressionFor('fr', date).language).toBe('fr');
    expect(activitySuggestionFor(date).name).toBeTruthy();
  });
});
