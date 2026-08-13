import { LEGACY_DEVICE_ID, resolveDeviceId } from "../lib/device-id.ts";

export const ONBOARDING_KEY = "research-book:onboarding:v1";
export const ONBOARDING_STEP_KEY = "research-book:onboarding-step:v1";

export type OnboardingStep = 1 | 2 | 3 | 4;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function onboardingStorageKey(baseKey: string, deviceId = LEGACY_DEVICE_ID) {
  const resolved = resolveDeviceId(deviceId);
  return resolved === LEGACY_DEVICE_ID ? baseKey : `${baseKey}:${resolved}`;
}

export function readOnboardingStep(storage: StorageLike, deviceId = LEGACY_DEVICE_ID): OnboardingStep {
  const savedStep = Number(storage.getItem(onboardingStorageKey(ONBOARDING_STEP_KEY, deviceId)));
  return savedStep >= 1 && savedStep <= 3 ? savedStep as OnboardingStep : 1;
}

export function writeOnboardingStep(storage: StorageLike, step: OnboardingStep, deviceId = LEGACY_DEVICE_ID) {
  const key = onboardingStorageKey(ONBOARDING_STEP_KEY, deviceId);
  if (step === 4) storage.removeItem(key);
  else storage.setItem(key, String(step));
}

export function completeOnboarding(localStorage: StorageLike, sessionStorage: StorageLike, deviceId = LEGACY_DEVICE_ID) {
  localStorage.setItem(onboardingStorageKey(ONBOARDING_KEY, deviceId), "complete");
  sessionStorage.removeItem(onboardingStorageKey(ONBOARDING_STEP_KEY, deviceId));
}

export function clearOnboarding(localStorage: StorageLike, sessionStorage: StorageLike, deviceId = LEGACY_DEVICE_ID) {
  localStorage.removeItem(onboardingStorageKey(ONBOARDING_KEY, deviceId));
  sessionStorage.removeItem(onboardingStorageKey(ONBOARDING_STEP_KEY, deviceId));
}
