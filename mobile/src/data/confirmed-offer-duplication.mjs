export function runConfirmedOfferDuplication({ showConfirmation, createCopy, onFailure }) {
  return new Promise((resolve) => {
    let settled = false;
    let confirmed = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const performCopy = async () => {
      try {
        await createCopy();
        finish(true);
      } catch (error) {
        try {
          onFailure(error);
        } finally {
          finish(false);
        }
      }
    };

    showConfirmation({
      onCancel: () => finish(false),
      onConfirm: () => {
        if (confirmed || settled) return;
        confirmed = true;
        void performCopy();
      },
      onDismiss: () => {
        if (!confirmed) finish(false);
      }
    });
  });
}
