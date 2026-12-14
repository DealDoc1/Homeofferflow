export function createWorkspaceReturnRefreshGate() {
  let waitingForReturn = false;
  let leftApp = false;

  return {
    arm() {
      waitingForReturn = true;
      leftApp = false;
    },
    cancel() {
      waitingForReturn = false;
      leftApp = false;
    },
    onAppStateChange(state) {
      if (!waitingForReturn) return false;
      if (state !== 'active') {
        leftApp = true;
        return false;
      }
      if (!leftApp) return false;
      waitingForReturn = false;
      leftApp = false;
      return true;
    }
  };
}
