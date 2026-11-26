export function createPublicationQueue() {
  const pending: Array<() => void> = [];
  let publishing = false;

  return (publish: () => void) => {
    pending.push(publish);
    if (publishing) return;
    publishing = true;
    try {
      while (pending.length) pending.shift()?.();
    } finally {
      publishing = false;
    }
  };
}
