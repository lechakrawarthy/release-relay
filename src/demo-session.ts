export const demoStorageKey = 'release-relay-sandbox-v1';

export function resetDemo() {
  sessionStorage.removeItem(demoStorageKey);
  window.history.replaceState(null, '', '#demo-checkout');
  window.location.reload();
}
