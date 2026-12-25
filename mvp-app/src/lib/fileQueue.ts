// Cards picked in search, waiting to be filed binder by binder
export type QueuedCard = { cardId: string; variant: string; condition: string; qty: number };
type QueuedSet = { setId: string; cards: QueuedCard[] };

let sets: QueuedSet[] = [];

// Start a new queue; returns the first set to open
export function startFileQueue(groups: QueuedSet[]): string | null {
  sets = groups.filter((g) => g.cards.length > 0);
  return sets[0]?.setId ?? null;
}

// The cards waiting for this set (doesn't remove them)
export function peekQueuedSet(setId: string): QueuedCard[] {
  return sets.find((s) => s.setId === setId)?.cards ?? [];
}

// The next set after this one, if any
export function nextQueuedSetId(afterSetId: string): string | null {
  return sets.find((s) => s.setId !== afterSetId)?.setId ?? null;
}

// This set is done: take it off the queue
export function finishQueuedSet(setId: string) {
  sets = sets.filter((s) => s.setId !== setId);
}