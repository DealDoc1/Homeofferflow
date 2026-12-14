// Closing a review or opening another offer invalidates all older responses.
export function createOfferReviewRequestGate() {
  let generation = 0;
  return {
    begin() { return ++generation; },
    close() { generation += 1; },
    isCurrent(request) { return request === generation; }
  };
}
