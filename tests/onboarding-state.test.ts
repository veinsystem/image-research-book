import assert from "node:assert/strict";
import test from "node:test";
import {
  clearOnboarding,
  completeOnboarding,
  ONBOARDING_KEY,
  ONBOARDING_STEP_KEY,
  onboardingStorageKey,
  readOnboardingStep,
  writeOnboardingStep,
} from "../app/onboarding-state.ts";

class MemoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

test("persists every visible onboarding step", () => {
  const storage = new MemoryStorage();
  for (const step of [1, 2, 3] as const) {
    writeOnboardingStep(storage, step);
    assert.equal(readOnboardingStep(storage), step);
  }
  writeOnboardingStep(storage, 4);
  assert.equal(storage.getItem(ONBOARDING_STEP_KEY), null);
});

test("completion and reset keep local and session state aligned", () => {
  const local = new MemoryStorage();
  const session = new MemoryStorage();
  writeOnboardingStep(session, 3);
  completeOnboarding(local, session);
  assert.equal(local.getItem(ONBOARDING_KEY), "complete");
  assert.equal(session.getItem(ONBOARDING_STEP_KEY), null);
  writeOnboardingStep(session, 2);
  clearOnboarding(local, session);
  assert.equal(local.getItem(ONBOARDING_KEY), null);
  assert.equal(session.getItem(ONBOARDING_STEP_KEY), null);
});

test("keeps completion and visible step separate for each dedicated Library", () => {
  const local = new MemoryStorage();
  const session = new MemoryStorage();
  const deviceA = "device_for_tanaka_123";
  const deviceB = "device_for_suzuki_123";
  completeOnboarding(local, session, deviceA);
  writeOnboardingStep(session, 3, deviceB);
  assert.equal(local.getItem(onboardingStorageKey(ONBOARDING_KEY, deviceA)), "complete");
  assert.equal(local.getItem(onboardingStorageKey(ONBOARDING_KEY, deviceB)), null);
  assert.equal(readOnboardingStep(session, deviceB), 3);
  assert.equal(readOnboardingStep(session, deviceA), 1);
  assert.equal(local.getItem(ONBOARDING_KEY), null);
});
