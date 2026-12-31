"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useShop } from "./ShopProvider";
import { api } from "@/lib/client";
import { normalizeDigits } from "@/lib/format";
import { useTilt } from "./useTilt";

/**
 * NOIR access flow — a stepped sign-in / sign-up / password-recovery card.
 * Ideas borrowed from the references: a frosted-glass card, a progress ring that fills
 * as you move through the steps, password dots that turn into code boxes, soft blur
 * transitions between steps, and a check mark when it works.
 */

type Mode = "login" | "register" | "forgot";
type IconName = "user" | "mail" | "lock" | "key" | "check";

const ICONS: Record<IconName, string> = {
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c1-4 4-5 7-5s6 1 7 5",
  mail: "M3 6h18v12H3zM3.5 7l8.5 6.5L20.5 7",
  lock: "M6 11h12v9H6zm2 0V8a4 4 0 0 1 8 0v3M12 15v2",
  key: "M14.5 9.5a4 4 0 1 1-2.8 6.8L4 20v-3l1.5-1.5H7V14h2l2.2-2.2A4 4 0 0 1 14.5 9.5ZM16 11h.01",
  check: "M5 12.5l4.5 4.5L19 7.5",
};

function NxIcon({ n }: { n: IconName }) {
  return (
    <svg className="nx-ic" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[n]} />
    </svg>
  );
}

const STEPS: Record<Mode, IconName[]> = {
  login: ["user", "lock"],
  register: ["user", "mail", "lock"],
  forgot: ["mail", "key", "lock"],
};

const CODE_LENGTH = 10;
const RESEND_SECONDS = 120;
const RING = 2 * Math.PI * 44;

function passwordScore(pw: string): number {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(4, s);
}

function Field({
  icon,
  children,
  shake,
}: {
  icon: IconName;
  children: ReactNode;
  shake: number;
}) {
  return (
    <label className="nx-field" key={shake} data-shake={shake > 0 ? "1" : undefined}>
      <NxIcon n={icon} />
      {children}
    </label>
  );
}

function PasswordField({
  value,
  onChange,
  placeholder,
  autoComplete,
  show,
  onToggle,
  label,
  shake,
  hideLabel,
  showLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoComplete: string;
  show: boolean;
  onToggle: () => void;
  label: string;
  shake: number;
  hideLabel: string;
  showLabel: string;
}) {
  return (
    <Field icon="lock" shake={shake}>
      <input
        aria-label={label}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        maxLength={200}
        autoFocus
      />
      <button type="button" className="nx-eye" onClick={onToggle} aria-pressed={show} aria-label={show ? hideLabel : showLabel}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
          {show && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </Field>
  );
}

/** One hidden input, ten visual boxes. The boxes grow out of small dots, like password dots turning into a code. */
function OtpBoxes({
  value,
  onChange,
  label,
  shake,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  shake: number;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, CODE_LENGTH - 1);
  return (
    <div className="nx-otp" dir="ltr" key={shake} data-shake={shake > 0 ? "1" : undefined} onClick={() => ref.current?.focus()}>
      {Array.from({ length: CODE_LENGTH }, (_, i) => (
        <span
          key={i}
          style={{ "--i": i } as CSSProperties}
          data-on={focused && i === active ? "1" : undefined}
          data-filled={i < value.length ? "1" : undefined}
        >
          {value[i] || ""}
        </span>
      ))}
      <input
        ref={ref}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, CODE_LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoComplete="one-time-code"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={CODE_LENGTH}
        autoFocus
      />
    </div>
  );
}

export function AuthFlow({ onCelebrate }: { onCelebrate: (on: boolean) => void }) {
  const { t, lang, login, register, refreshUser, toast, user } = useShop();
  const [mode, setMode] = useState<Mode>("login");
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const cardRef = useTilt<HTMLDivElement>(6);
  const go = (n: number) => {
    setDir(n >= step ? 1 : -1);
    setStep(n);
  };
  const [ident, setIdent] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [newPw, setNewPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Mode | null>(null);
  const [shakeState, setShakeState] = useState({ n: 0, at: "" });
  const [cooldown, setCooldown] = useState(0);
  const [welcome, setWelcome] = useState("");
  const timers = useRef<number[]>([]);

  const icons = STEPS[mode];
  const total = icons.length;

  useEffect(() => {
    const list = timers.current;
    return () => list.forEach((id) => window.clearTimeout(id));
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  /** Returns an error message for the current step, or null when it is fine. */
  const check = useCallback((): string | null => {
    const key = `${mode}:${step}`;
    switch (key) {
      case "login:0":
        return ident.trim().length < 3 ? t("ایمیل یا نام کاربری را وارد کنید.", "Enter your email or username.") : null;
      case "login:1":
        return password.length < 1 ? t("رمز را وارد کنید.", "Enter your password.") : null;
      case "register:0":
        return /^[a-z0-9_.]{3,30}$/.test(username)
          ? null
          : t("۳ تا ۳۰ حرف انگلیسی، عدد، نقطه یا _", "3–30 letters, numbers, dot or underscore.");
      case "register:1":
      case "forgot:0":
        return /^\S+@\S+\.\S+$/.test(email.trim()) ? null : t("ایمیل معتبر وارد کنید.", "Enter a valid email.");
      case "register:2":
        return password.length >= 8 ? null : t("رمز حداقل ۸ حرف باشد.", "Password needs 8+ characters.");
      case "forgot:1":
        return code.length === CODE_LENGTH ? null : t("کد ۱۰ حرفی را کامل وارد کنید.", "Enter the full 10-character code.");
      case "forgot:2":
        return newPw.length >= 8 ? null : t("رمز جدید حداقل ۸ حرف باشد.", "New password needs 8+ characters.");
      default:
        return null;
    }
  }, [mode, step, ident, password, username, email, code, newPw, t]);

  const ready = check() === null;
  // Only the step that just failed shakes; moving on gives the next step a calm start.
  const shake = shakeState.at === `${mode}:${step}` ? shakeState.n : 0;
  const progress = done ? 1 : Math.min(0.97, (step + (ready ? 0.7 : 0.12)) / total);

  // Once the whole code is typed, move on by itself.
  useEffect(() => {
    if (mode !== "forgot" || step !== 1 || code.length !== CODE_LENGTH) return;
    const id = window.setTimeout(() => {
      setError("");
      go(2);
    }, 380);
    return () => window.clearTimeout(id);
  }, [mode, step, code]);

  const fail = (msg: string, at = `${mode}:${step}`) => {
    setError(msg);
    setShakeState((s) => ({ n: s.n + 1, at }));
  };

  const switchMode = (m: Mode) => {
    if (busy || done) return;
    setMode(m);
    go(0);
    setError("");
    setPassword("");
    setShowPw(false);
    setCode("");
    setNewPw("");
    if (m === "register" && !email && ident.includes("@")) setEmail(ident);
  };

  const sendCode = async () => {
    await api("/api/auth/forgot", { method: "POST", body: { email: email.trim().toLowerCase() } });
    setCooldown(RESEND_SECONDS);
  };

  const celebrate = (m: Mode, name: string) => {
    setWelcome(name);
    setDone(m);
    later(() => onCelebrate(false), 1500);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || done) return;
    const problem = check();
    if (problem) return fail(problem);
    setError("");

    if (mode === "forgot" && step === 0) {
      setBusy(true);
      try {
        await sendCode();
        go(1);
      } catch (err) {
        fail(err instanceof Error ? err.message : t("خطا", "Error"));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (step < total - 1) {
      go(step + 1);
      return;
    }

    setBusy(true);
    onCelebrate(true); // keep this card on screen while the success animation plays
    try {
      if (mode === "login") {
        await login(ident.trim(), password);
        celebrate("login", ident.trim().split("@")[0]);
      } else if (mode === "register") {
        await register(email.trim().toLowerCase(), password, username);
        celebrate("register", username);
      } else {
        await api("/api/auth/reset", {
          method: "POST",
          body: { email: email.trim().toLowerCase(), code: normalizeDigits(code), password: newPw },
        });
        await refreshUser();
        celebrate("forgot", "");
      }
      toast(lang === 0 ? "خوش آمدید!" : "Welcome!");
    } catch (err) {
      onCelebrate(false);
      if (mode === "forgot") {
        fail(err instanceof Error ? err.message : t("خطا", "Error"), "forgot:1");
        setCode("");
        go(1);
      } else {
        fail(err instanceof Error ? err.message : t("خطا", "Error"));
        if (mode === "login") setPassword("");
      }
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (cooldown > 0 || busy) return;
    setBusy(true);
    setError("");
    try {
      await sendCode();
      toast(t("رمز موقت دوباره ارسال شد.", "A new code was sent."));
    } catch (err) {
      fail(err instanceof Error ? err.message : t("خطا", "Error"));
    } finally {
      setBusy(false);
    }
  };

  const copy = useMemo(() => {
    const k = `${mode}:${step}`;
    const map: Record<string, [string, string, string, string]> = {
      "login:0": ["خوش برگشتی", "Welcome back", "با ایمیل یا نام کاربری وارد شو", "Sign in with your email or username"],
      "login:1": ["رمزت را وارد کن", "Enter your password", "برای امنیت، رمز را فقط خودت می‌دانی", "Only you should know this one"],
      "register:0": ["ساخت حساب NOIR", "Create your NOIR account", "اول یک نام کاربری انتخاب کن", "First, pick a username"],
      "register:1": ["ایمیلت چیست؟", "What is your email?", "برای پیگیری سفارش و بازیابی رمز", "For order updates and password recovery"],
      "register:2": ["یک رمز امن بساز", "Make it a strong one", "حداقل ۸ حرف؛ هرچه بلندتر، بهتر", "At least 8 characters; longer is better"],
      "forgot:0": ["بازیابی رمز", "Recover access", "ایمیل حساب را بنویس تا رمز موقت بفرستیم", "We will email you a temporary code"],
      "forgot:1": ["کد را وارد کن", "Enter the code", "رمز موقت ۱۰ حرفی که ایمیل شد", "The 10-character code we emailed you"],
      "forgot:2": ["رمز جدید انتخاب کن", "Choose a new password", "با همین رمز از این به بعد وارد می‌شوی", "You will use it to sign in from now on"],
    };
    const row = map[k] ?? map["login:0"];
    return { title: lang === 0 ? row[0] : row[1], sub: lang === 0 ? row[2] : row[3] };
  }, [mode, step, lang]);

  const doneName = user?.name || user?.username || welcome;
  const doneCopy = useMemo(() => {
    const welcome = doneName;
    if (done === "register") return { title: t("حساب ساخته شد", "Account created"), sub: t(`خوش آمدی ${welcome}`, `Welcome, ${welcome}`) };
    if (done === "forgot") return { title: t("رمز تغییر کرد", "Password updated"), sub: t("وارد حساب شدی", "You are signed in") };
    return { title: t("وارد شدی", "You are in"), sub: t(`خوش برگشتی ${welcome}`, `Good to see you, ${welcome}`) };
  }, [done, doneName, t]);

  const strength = passwordScore(mode === "forgot" ? newPw : password);
  const strengthLabels = [
    t("خیلی ضعیف", "Very weak"),
    t("ضعیف", "Weak"),
    t("قابل قبول", "Okay"),
    t("خوب", "Good"),
    t("عالی", "Excellent"),
  ];

  const pwProps = {
    show: showPw,
    onToggle: () => setShowPw((s) => !s),
    hideLabel: t("پنهان کردن رمز", "Hide password"),
    showLabel: t("نمایش رمز", "Show password"),
    shake,
  };

  const field = (() => {
    const k = `${mode}:${step}`;
    switch (k) {
      case "login:0":
        return (
          <Field icon="user" shake={shake}>
            <input
              aria-label={t("ایمیل یا نام کاربری", "Email or username")}
              value={ident}
              onChange={(e) => setIdent(e.target.value)}
              placeholder={t("ایمیل یا نام کاربری", "Email or username")}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
          </Field>
        );
      case "login:1":
        return (
          <PasswordField
            {...pwProps}
            value={password}
            onChange={setPassword}
            label={t("رمز عبور", "Password")}
            placeholder={t("رمز عبور", "Password")}
            autoComplete="current-password"
          />
        );
      case "register:0":
        return (
          <Field icon="user" shake={shake}>
            <input
              aria-label={t("نام کاربری", "Username")}
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ""))}
              placeholder={t("نام کاربری (انگلیسی)", "Username")}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={30}
              autoFocus
            />
          </Field>
        );
      case "register:1":
      case "forgot:0":
        return (
          <Field icon="mail" shake={shake}>
            <input
              aria-label={t("ایمیل", "Email")}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("ایمیل", "Email")}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
            />
          </Field>
        );
      case "register:2":
        return (
          <>
            <PasswordField
              {...pwProps}
              value={password}
              onChange={setPassword}
              label={t("رمز عبور", "Password")}
              placeholder={t("رمز (۸ حرف یا بیشتر)", "Password (8+ characters)")}
              autoComplete="new-password"
            />
            <div className="nx-meter" data-level={strength} aria-live="polite">
              <i />
              <i />
              <i />
              <i />
              <small>{password ? strengthLabels[strength] : "\u00a0"}</small>
            </div>
          </>
        );
      case "forgot:1":
        return <OtpBoxes value={code} onChange={setCode} shake={shake} label={t("رمز موقت", "Temporary code")} />;
      case "forgot:2":
        return (
          <>
            <PasswordField
              {...pwProps}
              value={newPw}
              onChange={setNewPw}
              label={t("رمز جدید", "New password")}
              placeholder={t("رمز جدید (۸ حرف یا بیشتر)", "New password (8+ characters)")}
              autoComplete="new-password"
            />
            <div className="nx-meter" data-level={strength} aria-live="polite">
              <i />
              <i />
              <i />
              <i />
              <small>{newPw ? strengthLabels[strength] : "\u00a0"}</small>
            </div>
          </>
        );
      default:
        return null;
    }
  })();

  const lastStep = step === total - 1;
  const goLabel = busy
    ? t("لطفاً صبر کنید…", "Please wait…")
    : mode === "forgot" && step === 0
      ? t("ارسال رمز موقت", "Send code")
      : lastStep
        ? mode === "login"
          ? t("ورود", "Sign in")
          : mode === "register"
            ? t("ساخت حساب", "Create account")
            : t("ثبت رمز و ورود", "Save and sign in")
        : t("ادامه", "Continue");

  const iconNow: IconName = done ? "check" : icons[step];

  return (
    <div className="nx" data-mode={mode} data-done={done ? "1" : undefined}>
      <div className="nx-card" ref={cardRef}>
        <span className="nx-edge" aria-hidden="true" />
        <span className="nx-sparks" aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => (
            <i key={i} style={{ "--i": i } as CSSProperties} />
          ))}
        </span>
        <span className="nx-orb" aria-hidden="true" />

        {done ? null : mode !== "forgot" ? (
          <div className="nx-tabs" role="tablist" data-pos={mode === "login" ? "0" : "1"}>
            <i aria-hidden="true" />
            <button type="button" role="tab" aria-selected={mode === "login"} onClick={() => switchMode("login")}>
              {t("ورود", "Sign in")}
            </button>
            <button type="button" role="tab" aria-selected={mode === "register"} onClick={() => switchMode("register")}>
              {t("ثبت‌نام", "Join")}
            </button>
          </div>
        ) : (
          <button type="button" className="nx-back-link" onClick={() => switchMode("login")} disabled={busy || !!done}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
            {t("بازگشت به ورود", "Back to sign in")}
          </button>
        )}

        <div className="nx-medal" data-done={done ? "1" : undefined}>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle className="nx-ring-bg" cx="50" cy="50" r="44" />
            <circle
              className="nx-ring"
              cx="50"
              cy="50"
              r="44"
              strokeDasharray={RING}
              strokeDashoffset={RING * (1 - progress)}
              transform="rotate(-90 50 50)"
            />
          </svg>
          <span key={iconNow} className="nx-medal-ic">
            <NxIcon n={iconNow} />
          </span>
        </div>

        <div className="nx-head" data-dir={dir} key={done ? "done" : `${mode}${step}`}>
          <h3>{done ? doneCopy.title : copy.title}</h3>
          <p>{done ? doneCopy.sub : copy.sub}</p>
        </div>

        {!done && (
          <form className="nx-form" data-dir={dir} key={`${mode}-${step}`} onSubmit={submit} noValidate>
            {field}

            <p className="nx-error" role="alert" data-show={error ? "1" : undefined}>
              {error}
            </p>

            {mode === "forgot" && step === 1 && (
              <div className="nx-resend">
                <span>{t("کد نرسید؟", "No code?")}</span>
                <button type="button" onClick={resend} disabled={cooldown > 0 || busy}>
                  {cooldown > 0
                    ? t(`ارسال دوباره تا ${Math.floor(cooldown / 60)}:${String(cooldown % 60).padStart(2, "0")}`, `Resend in ${Math.floor(cooldown / 60)}:${String(cooldown % 60).padStart(2, "0")}`)
                    : t("ارسال دوباره", "Resend")}
                </button>
              </div>
            )}

            <div className="nx-actions">
              {step > 0 && (
                <button
                  type="button"
                  className="nx-prev"
                  onClick={() => {
                    setError("");
                    go(step - 1);
                  }}
                  aria-label={t("مرحله قبل", "Previous step")}
                  disabled={busy}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12h14M13 5l7 7-7 7" />
                  </svg>
                </button>
              )}
              <button className="buy nx-go" disabled={busy} data-ready={ready ? "1" : undefined}>
                <span>{goLabel}</span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 12h14M13 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            {mode === "login" && step === 1 && (
              <button type="button" className="nx-link" onClick={() => switchMode("forgot")}>
                {t("رمزم را فراموش کرده‌ام", "Forgot password?")}
              </button>
            )}
          </form>
        )}

        {!done && (
          <div className="nx-dots" aria-hidden="true">
            {icons.map((_, i) => (
              <i key={i} data-on={i === step ? "1" : undefined} data-past={i < step ? "1" : undefined} />
            ))}
          </div>
        )}
      </div>

      {!done && mode !== "forgot" && step === 0 && (
        <a className="nx-google" href="/api/auth/google">
          <b>G</b>
          {t("ادامه با گوگل", "Continue with Google")}
        </a>
      )}
    </div>
  );
}
