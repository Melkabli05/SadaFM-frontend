import { TestBed } from '@angular/core/testing';
import type { PrebuiltQuizPack } from '../../../data-access/quiz-packs';
import { EngagementStudioQuizPacks } from './engagement-studio-quiz-packs';

const pack = (id: string, title: string): PrebuiltQuizPack => ({
  id,
  seriesId: id,
  title,
  description: 'Practice questions',
  categoryLabel: 'Language',
  categoryId: 'all',
  icon: '',
  languageCode: 'en',
  items: [],
});

describe('EngagementStudioQuizPacks', () => {
  it('searches only the current catalog without changing the selection', () => {
    TestBed.configureTestingModule({ imports: [EngagementStudioQuizPacks] });
    const fixture = TestBed.createComponent(EngagementStudioQuizPacks);
    fixture.componentRef.setInput('packs', [
      pack('everyday-english', 'Everyday English'),
      pack('everyday-science', 'Everyday science'),
    ]);
    fixture.componentRef.setInput('selectedLanguage', 'en');
    fixture.componentRef.setInput('selectedPackId', 'everyday-english');
    fixture.componentInstance.query.set('  SCIENCE ');
    fixture.detectChanges();

    expect(fixture.componentInstance.visiblePacks().map(({ id }) => id)).toEqual([
      'everyday-science',
    ]);
    expect(fixture.componentInstance.selectedPack()?.id).toBe('everyday-english');
  });

  it('opens the catalog from the entire selected pack row', () => {
    TestBed.configureTestingModule({ imports: [EngagementStudioQuizPacks] });
    const fixture = TestBed.createComponent(EngagementStudioQuizPacks);
    fixture.componentRef.setInput('packs', [pack('everyday-english', 'Everyday English')]);
    fixture.componentRef.setInput('selectedLanguage', 'en');
    fixture.componentRef.setInput('selectedPackId', 'everyday-english');
    fixture.componentRef.setInput('selectedOnly', true);
    let opened = false;
    fixture.componentInstance.browseRequested.subscribe(() => (opened = true));
    fixture.detectChanges();

    const button = (fixture.nativeElement as HTMLElement).querySelector('button');
    expect(button?.textContent).toContain('Everyday English');
    button?.click();
    expect(opened).toBe(true);
  });
  it('prioritizes the room suggestion and combines catalog topics with search', () => {
    TestBed.configureTestingModule({ imports: [EngagementStudioQuizPacks] });
    const fixture = TestBed.createComponent(EngagementStudioQuizPacks);
    fixture.componentRef.setInput('packs', [
      {
        ...pack('geography', 'Flags and countries'),
        categoryId: 'geography',
        categoryLabel: 'Travel',
      },
      { ...pack('food', 'Food traditions'), categoryId: 'food', categoryLabel: 'Food' },
    ] satisfies PrebuiltQuizPack[]);
    fixture.componentRef.setInput('selectedLanguage', 'en');
    fixture.componentRef.setInput('selectedPackId', 'geography');
    fixture.componentRef.setInput('suggestedPackId', 'food');
    fixture.detectChanges();

    const picker = fixture.componentInstance;
    expect(picker.visiblePacks().map(({ id }) => id)).toEqual(['food', 'geography']);
    expect(picker.topicOptions()[0]?.label).toBe('For this room');
    picker.topic.set('geography');
    expect(picker.visiblePacks().map(({ id }) => id)).toEqual(['geography']);
    picker.query.set('food');
    expect(picker.visiblePacks()).toEqual([]);
    expect(picker.selectedPack()?.id).toBe('geography');
  });
});
