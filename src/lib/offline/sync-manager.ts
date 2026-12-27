"use client";

import type { SyncQueueItem } from "../types";
import { getOfflineDb } from "./db";

/**
 * Enqueues a mutation into the durable FIFO IndexedDB `sync_queue`.
 * If online, immediately triggers a FIFO drain; otherwise persists until reconnect.
 */
export async function enqueueSyncMutation(
  mutationType: SyncQueueItem["mutationType"],
  payload: Record<string, unknown>
): Promise<string> {
  const clientEventId = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const db = getOfflineDb();
  if (!db) return clientEventId;

  await db.sync_queue.add({
    clientEventId,
    mutationType,
    payload,
    createdAt: new Date().toISOString(),
    retries: 0,
    status: "pending",
  });

  // Request Background Sync API if registered
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    try {
      const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
        sync?: { register: (tag: string) => Promise<void> };
      };
      if (reg.sync) {
        await reg.sync.register("proofgrid-sync-queue");
      }
    } catch {
      // ignore on browsers without BackgroundSync
    }
  }

  if (typeof navigator !== "undefined" && navigator.onLine) {
    void drainSyncQueue();
  }

  return clientEventId;
}

let draining = false;

/**
 * Processes `sync_queue` strictly in FIFO order (`orderBy("id")`).
 * Uses idempotency key `clientEventId` on `/api/sync` and deletes synced items.
 */
export async function drainSyncQueue(): Promise<{ synced: number; remaining: number }> {
  const db = getOfflineDb();
  if (!db || draining || (typeof navigator !== "undefined" && !navigator.onLine)) {
    const remaining = db ? await db.sync_queue.count() : 0;
    return { synced: 0, remaining };
  }

  draining = true;
  let synced = 0;

  try {
    const items = await db.sync_queue.orderBy("id").toArray();
    for (const item of items) {
      if (!item.id) continue;
      if (item.retries >= 5) continue;

      await db.sync_queue.update(item.id, { status: "syncing" });

      try {
        const res = await fetch("/api/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientEventId: item.clientEventId,
            mutationType: item.mutationType,
            payload: item.payload,
            clientTime: item.createdAt,
          }),
        });

        if (res.ok) {
          await db.sync_queue.delete(item.id);
          synced += 1;
        } else {
          await db.sync_queue.update(item.id, {
            status: "failed",
            retries: item.retries + 1,
          });
          // Stop FIFO drain to preserve strict ordering
          break;
        }
      } catch {
        await db.sync_queue.update(item.id, {
          status: "pending",
          retries: item.retries + 1,
        });
        break;
      }
    }
  } finally {
    draining = false;
  }

  const remaining = await db.sync_queue.count();
  return { synced, remaining };
}
