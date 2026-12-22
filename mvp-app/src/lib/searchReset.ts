// A tiny note the tab bar leaves for the search screen.
// Tapping the SEARCH tab sets it; the search screen clears itself when it sees it.
let pending = false;

export function requestSearchReset() {
  pending = true;
}

// Returns true once, then clears the note
export function takeSearchReset() {
  const wasPending = pending;
  pending = false;
  return wasPending;
}