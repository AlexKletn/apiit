export function createPublicationQueue() {
    const pending = [];
    let publishing = false;
    return (publish) => {
        pending.push(publish);
        if (publishing)
            return;
        publishing = true;
        try {
            while (pending.length)
                pending.shift()?.();
        }
        finally {
            publishing = false;
        }
    };
}
//# sourceMappingURL=publication-queue.js.map