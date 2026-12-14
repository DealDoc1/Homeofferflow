export function createAuthSessionRestoreGate() {
  let revision = 0;

  return {
    snapshot() {
      return revision;
    },
    observe(event) {
      if (event !== 'INITIAL_SESSION') revision += 1;
    },
    isCurrent(snapshot) {
      return snapshot === revision;
    }
  };
}
