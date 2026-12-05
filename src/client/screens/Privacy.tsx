import type { ReactNode } from "react";
import { Wordmark } from "../components/Logo.tsx";

const CONTACT = "james.mac333@gmail.com";
const UPDATED = "4 December 2026";

function H({ children }: { children: ReactNode }) {
  return <h2 className="m-0 mt-4 text-lg font-extrabold">{children}</h2>;
}
function P({ children }: { children: ReactNode }) {
  return <p className="m-0 text-[15px] font-medium leading-relaxed text-[#46425A]">{children}</p>;
}

/** Privacy policy and terms, readable without signing in (Google links to it from the sign-in screen) */
export function Privacy({ onBack }: { onBack: () => void }) {
  return (
    <main className="mx-auto flex min-h-full max-w-[640px] flex-col gap-3 px-5 pb-16 pt-8">
      <div className="flex items-center justify-between">
        <a href="/" onClick={(e) => { e.preventDefault(); onBack(); }} aria-label="Yoku home" className="no-underline"><Wordmark size={34} /></a>
        <a href="/" onClick={(e) => { e.preventDefault(); onBack(); }} className="text-sm font-extrabold text-ink">Open Yoku</a>
      </div>
      <h1 className="m-0 mt-4 text-[32px] font-extrabold leading-tight tracking-[-0.02em]">Privacy and terms</h1>
      <span className="text-[13px] font-semibold text-quiet">Last updated {UPDATED}</span>

      <P>
        Yoku is a tracker for personal and household habits, made in Christchurch, New Zealand. This page explains what it keeps about you, why,
        and what you can do about it. The short version: only what the app needs to work, never sold, never used for ads.
      </P>

      <H>What Yoku keeps</H>
      <P>
        <b>From Google, when you sign in:</b> your name, your email address and Google's ID number for your account. Yoku never sees your Google
        password and asks Google for nothing else.
      </P>
      <P>
        <b>What you put in:</b> your personal and household habits and their tasks; each pill you pop and when; your daily goal; the treats you stock in your shop, what
        you buy with points and when you use them; and, if you used pocket money before the shop, your old pay settings and paydays. Points
        and pocket money in Yoku are numbers you set for yourself. Yoku never touches real money or bank details.
      </P>

      <H>Why</H>
      <P>Only to run the app for you: to sign you in, show your day, work out your points and treat prices, and show your stats. Nothing is used for advertising, profiling or training AI models, and nothing is sold or shared with anyone for their own use.</P>

      <H>Where it's kept</H>
      <P>
        Your data is stored in Google Cloud (Firestore) in Sydney, Australia, and the app runs on Google Cloud Run and Vercel. Those
        companies host it for Yoku and don't use it for themselves. The app's font is loaded from Google Fonts, which sees your device's
        internet address like any website request.
      </P>
      <P>
        On your device, Yoku sets one sign-in cookie (it lasts up to 180 days) and keeps a few things in your browser's storage so the app
        opens quickly and works without signal: your last Today screen, pops waiting to be sent, and small settings like a dismissed hint.
        There are no tracking or advertising cookies and no analytics.
      </P>

      <H>How long</H>
      <P>
        Your data stays until you remove it. Backups are kept for up to 14 days to recover from mistakes, then deleted, so anything you
        remove is gone from backups within 14 days too.
      </P>

      <H>Your choices</H>
      <P>
        In Settings you can <b>download all your data</b> as a file at any time, <b>Start over</b> to delete everything you've put in, or
        <b> Delete my account</b> to remove your account completely, including your name and email. If you'd rather, email{" "}
        <a href={`mailto:${CONTACT}`} className="font-bold text-ink">{CONTACT}</a> and it will be done within 30 days. You can also ask what's held about you or have it corrected, as the New Zealand Privacy Act 2020 allows.
        You can remove Yoku's access to your Google account at any time from your Google Account settings.
      </P>

      <H>Security</H>
      <P>Everything travels over encrypted connections. Your data is kept under your own account and can only be reached when you're signed in. If something ever went wrong that put your information at risk, you'd be told.</P>

      <H>Terms of use</H>
      <P>
        Yoku is offered free and as is, for personal use. It's a small personal project, so it may change, have bugs, or stop one day; if
        it's ever going to close, you'll get notice and the chance to download your data. Please don't misuse it or try to get at other
        people's data. Yoku isn't medical, financial or professional advice.
      </P>

      <H>Changes and contact</H>
      <P>
        If this page changes, the date at the top will change with it. Questions or requests: <a href={`mailto:${CONTACT}`} className="font-bold text-ink">{CONTACT}</a>.
      </P>
    </main>
  );
}
