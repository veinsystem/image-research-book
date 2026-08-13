"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Compass,
  Copy,
  ExternalLink,
  Hand,
  Plus,
  Settings2,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import { LEGACY_DEVICE_ID } from "../lib/device-id";
import { inviteOwnerLabel } from "../lib/invite";
import {
  clearOnboarding,
  completeOnboarding,
  ONBOARDING_KEY,
  onboardingStorageKey,
  type OnboardingStep,
  readOnboardingStep,
  writeOnboardingStep,
} from "./onboarding-state";

type OnboardingProps = {
  shortcutUrl: string;
  shortcutEndpoint: string;
  inviteUrl: string;
  deviceId: string;
  inviteName: string;
  accessMode: "owner" | "invite";
  onClose: () => void;
  onComplete: () => void;
};

export function hasCompletedOnboarding(deviceId = LEGACY_DEVICE_ID) {
  return window.localStorage.getItem(onboardingStorageKey(ONBOARDING_KEY, deviceId)) === "complete";
}

export function resetOnboarding(deviceId = LEGACY_DEVICE_ID) {
  clearOnboarding(window.localStorage, window.sessionStorage, deviceId);
}

export function Onboarding({ shortcutUrl, shortcutEndpoint, inviteUrl, deviceId, inviteName, accessMode, onClose, onComplete }: OnboardingProps) {
  const [step, setStep] = useState<OnboardingStep>(() => readOnboardingStep(window.sessionStorage, deviceId));
  const [trigger, setTrigger] = useState<"action" | "back">("action");
  const [copied, setCopied] = useState<"link" | "shortcut" | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const primaryRef = useRef<HTMLElement>(null);
  const dedicated = accessMode === "invite";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    window.requestAnimationFrame(() => primaryRef.current?.focus());
  }, [step]);

  function goToStep(nextStep: OnboardingStep) {
    writeOnboardingStep(window.sessionStorage, nextStep, deviceId);
    setStep(nextStep);
  }

  function confirmComplete() {
    completeOnboarding(window.localStorage, window.sessionStorage, deviceId);
    setStep(4);
  }

  function enterLibrary() {
    onComplete();
  }

  async function copyValue(value: string, kind: "link" | "shortcut") {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
    } catch {
      setCopied(null);
    }
  }

  const progress = Math.min(step, 3);

  return (
    <dialog
      ref={dialogRef}
      className="setup-dialog"
      aria-labelledby="setup-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="setup-shell">
        <header className="setup-header">
          {step > 1 && step < 4 ? (
            <button className="setup-icon-button" aria-label="Back" onClick={() => goToStep((step - 1) as OnboardingStep)}>
              <ArrowLeft size={19} strokeWidth={1.6} />
            </button>
          ) : <span className="setup-icon-spacer" />}
          {step < 4 && (
            <div className="setup-progress" aria-label={`Step ${progress} of 3`}>
              {[1, 2, 3].map((item) => <span className={item <= progress ? "is-active" : ""} key={item} />)}
            </div>
          )}
          <button className="setup-icon-button" aria-label="Close setup" onClick={onClose}>
            <X size={19} strokeWidth={1.6} />
          </button>
        </header>

        {step === 1 && (
          <section className={`setup-step ${dedicated ? "setup-step-dedicated" : ""}`}>
            <div className="setup-mark"><Sparkles size={34} strokeWidth={1.35} /></div>
            <div className="setup-copy">
              <span>1 / 3</span>
              <h1 id="setup-title">{dedicated ? "専用Library" : "shortcut"}</h1>
              <p>{dedicated ? `このリンクは${inviteOwnerLabel(inviteName)}専用です。` : "add “スクショをLibraryに保存”"}</p>
            </div>
            {dedicated && (
              <div className="dedicated-setup-card">
                <strong>まず、このリンクを保存</strong>
                <p>「写真」「カメラ」追加は今すぐ使え、画像はこの専用Libraryにだけ入ります。</p>
                <button type="button" onClick={() => copyValue(inviteUrl, "link")}><Copy size={17} />{copied === "link" ? "コピーしました" : "このリンクを保存"}</button>
              </div>
            )}
            <a
              ref={(node) => { primaryRef.current = node; }}
              className="setup-cta"
              href={shortcutUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => { if (!dedicated) goToStep(2); }}
            >
              <span>{dedicated ? "ショートカットを追加" : "add shortcut"}</span><ExternalLink size={18} strokeWidth={1.6} />
            </a>
            {dedicated ? (
              <div className="shortcut-pair-guide">
                <strong>専用保存先の設定は2操作・初回1回だけ</strong>
                <ol>
                  <li><button type="button" onClick={() => copyValue(shortcutEndpoint, "shortcut")}><Copy size={16} />{copied === "shortcut" ? "専用保存URLをコピーしました" : "専用保存URLをコピー"}</button></li>
                  <li>Shortcutsで「スクショをLibraryに保存」を開き、URL欄を1回置換</li>
                </ol>
                <p>Appleの共有ショートカットは相手ごとにURLを自動変更できないため、この1回だけ貼り付けます。</p>
              </div>
            ) : null}
            <button className="setup-text-button" onClick={() => goToStep(2)}>{dedicated ? "設定できた → 次へ" : "already added"} <ChevronRight size={15} /></button>
          </section>
        )}

        {step === 2 && (
          <section className="setup-step setup-step-trigger">
            <div className="setup-copy">
              <span>手順 2 / 3</span>
              <h1 id="setup-title">スクショの撮り方を設定</h1>
              <p>側面にアクションボタンがある方は、こちらがおすすめです。ない場合は「背面タップ」を選んでください。</p>
            </div>
            <div className="setup-trigger-choice" aria-label="スクショの撮り方">
              <button className={trigger === "action" ? "is-active" : ""} aria-pressed={trigger === "action"} onClick={() => setTrigger("action")}><Settings2 size={18} strokeWidth={1.5} /><span>アクションボタン（おすすめ）</span></button>
              <button className={trigger === "back" ? "is-active" : ""} aria-pressed={trigger === "back"} onClick={() => setTrigger("back")}><Hand size={18} strokeWidth={1.5} /><span>背面タップ</span></button>
            </div>
            <h2 className="setup-path-title">この順番で設定</h2>
            <ol className="setup-path" aria-label={trigger === "action" ? "アクションボタンの設定手順" : "背面タップの設定手順"}>
              {trigger === "action" ? (
                <>
                  <li><span>iPhoneの「設定」を開く</span></li>
                  <li><span>「アクションボタン」を選ぶ</span></li>
                  <li><span>「ショートカット」を選ぶ</span></li>
                  <li><span>「スクショをLibraryに保存」を選ぶ</span></li>
                </>
              ) : (
                <>
                  <li><span>iPhoneの「設定」を開く</span></li>
                  <li><span>「アクセシビリティ」→「タッチ」を選ぶ</span></li>
                  <li><span>「背面タップ」→「ダブルタップ」を選ぶ</span></li>
                  <li><span>「スクショをLibraryに保存」を選ぶ</span></li>
                </>
              )}
            </ol>
            <button ref={(node) => { primaryRef.current = node; }} className="setup-cta" onClick={() => goToStep(3)}>
              <span>設定できた → 次へ</span>
            </button>
          </section>
        )}

        {step === 3 && (
          <section className="setup-step">
            <div className="setup-copy">
              <span>3 / 3</span>
              <h1 id="setup-title">home screen</h1>
            </div>
            <div className="setup-home-flow" aria-label="Add to Home Screen steps">
              <span><Compass size={22} strokeWidth={1.5} /><small>Safari</small></span>
              <ChevronRight size={16} />
              <span><Share2 size={22} strokeWidth={1.5} /><small>Share</small></span>
              <ChevronRight size={16} />
              <span><Plus size={22} strokeWidth={1.5} /><small>Add to Home Screen</small></span>
            </div>
            <button ref={(node) => { primaryRef.current = node; }} className="setup-cta" onClick={confirmComplete}>
              <span>done</span><Check size={18} strokeWidth={1.6} />
            </button>
          </section>
        )}

        {step === 4 && (
          <section className="setup-step setup-complete">
            <div className="setup-complete-mark"><Check size={42} strokeWidth={1.35} /></div>
            <div className="setup-copy">
              <h1 id="setup-title">ready</h1>
              <p>press. capture. saved.</p>
            </div>
            <button ref={(node) => { primaryRef.current = node; }} className="setup-cta" data-state="success" onClick={enterLibrary}>
              <span>open library</span><ArrowRight size={18} strokeWidth={1.6} />
            </button>
          </section>
        )}
      </div>
    </dialog>
  );
}
