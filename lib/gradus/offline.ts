import { GRADUS_PATH, GRADUS_WORKER_PATH } from '@/lib/constant';

export async function enableOffline() {
  try {
    await navigator.serviceWorker.register(GRADUS_WORKER_PATH, {
      scope: GRADUS_PATH,
    });

    return true;
  } catch {
    return false;
  }
}
