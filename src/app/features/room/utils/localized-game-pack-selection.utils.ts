import { computed, signal } from '@angular/core';
import type { Signal } from '@angular/core';
import type { QuizPackLanguageCode } from '../data-access/quiz-packs';
import { selectGamePacks, suggestGamePackIdForRoom } from '../data-access/game-packs';
import type { AnyGamePack } from '../data-access/game-packs';

export interface GamePackRoomContext {
  readonly languageCode: Signal<QuizPackLanguageCode>;
  readonly roomTitle: Signal<string>;
  readonly roomTopic: Signal<string>;
  readonly practiseLang: Signal<string>;
}

export interface LocalizedGamePackSelection<TPack extends AnyGamePack> {
  readonly packs: Signal<readonly TPack[]>;
  readonly suggestedPackId: Signal<string | null>;
  readonly selectedPackId: Signal<string | null>;
  readonly selectedPack: Signal<TPack | null>;
  setSelectedPackId(packId: string | null): void;
}

export function createLocalizedGamePackSelection<TPack extends AnyGamePack>(
  source: readonly TPack[],
  context: GamePackRoomContext,
): LocalizedGamePackSelection<TPack> {
  const packs = computed(() => selectGamePacks(source, context.languageCode()));
  const suggestedPackId = computed(() =>
    suggestGamePackIdForRoom(
      source,
      context.languageCode(),
      context.roomTitle(),
      context.roomTopic(),
      context.practiseLang(),
    ),
  );
  const selectedPackIdOverride = signal<string | null>(null);
  const selectedPackId = computed(
    () => selectedPackIdOverride() ?? suggestedPackId() ?? packs()[0]?.id ?? null,
  );
  const selectedPack = computed(() => packs().find((pack) => pack.id === selectedPackId()) ?? null);

  return {
    packs,
    suggestedPackId,
    selectedPackId,
    selectedPack,
    setSelectedPackId: (packId) => selectedPackIdOverride.set(packId),
  };
}
