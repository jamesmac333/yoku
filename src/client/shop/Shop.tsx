import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { COLOURS, TREAT_ICONS, TREAT_TIERS, TREATS_PER_TIER, type ColourKey, type Me, type ShopView, type Treat, type TreatIcon as Icon, type TreatTicket, type TreatTier } from "../../shared/model.ts";
import { formatCents, treatPrice } from "../../shared/rules.ts";
import { api, peek, remember } from "../api.ts";
import { COLOUR } from "../components/Pill.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { BottomBar, CloseIcon, EditIcon, FIELD, MinusIcon, PlusIcon, PrimaryButton, SheetHeader } from "../components/ui.tsx";
import { Gumball, Jar, TreatIcon } from "./Jar.tsx";

type Priced = Treat & { price: number };
type Basket = Record<string, number>;
const BASKET = "yoku.basket";
const HOLD_MS = 450;

const loadBasket = (): Basket => { try { return JSON.parse(localStorage.getItem(BASKET) || "{}") as Basket; } catch { return {}; } };
const saveBasket = (b: Basket) => { try { localStorage.setItem(BASKET, JSON.stringify(b)); } catch { /* storage unavailable */ } };
const pts = (n: number) => `${n.toLocaleString("en-NZ")} pts`;
const firstName = (n: string) => n.trim().split(/\s+/)[0] || "Your";

/** The treat shop: personal and household habits earn points; spend them on treats you've stocked yourself */
export function Shop({ me, nav }: { me: Me; nav: ReactNode }) {
  const [shop, setShop] = useState<ShopView | null>(() => peek<ShopView>("/shop") ?? null);
  useEffect(() => { remember("/shop", shop); }, [shop]);
  const [error, setError] = useState("");
  const [basket, setBasketState] = useState<Basket>(loadBasket);
  const [sheet, setSheet] = useState<null | { kind: "stock"; tier: TreatTier } | { kind: "edit" | "hold"; treat: Priced } | { kind: "checkout" } | { kind: "treats" }>(null);
  const [note, setNote] = useState<string | null>(null);
  // The note about pocket money turned into points shows until it's closed
  const [convertSeen, setConvertSeen] = useState(() => { try { return localStorage.getItem("yoku.convertSeen") === "1"; } catch { return false; } });
  const seeConvert = () => { setConvertSeen(true); try { localStorage.setItem("yoku.convertSeen", "1"); } catch { /* storage unavailable */ } };
  // First time in the shop: a nudge to add treats of their own, until they do or close it
  const [customSeen, setCustomSeen] = useState(() => { try { return localStorage.getItem("yoku.customSeen") === "1"; } catch { return false; } });
  const seeCustom = () => { setCustomSeen(true); try { localStorage.setItem("yoku.customSeen", "1"); } catch { /* storage unavailable */ } };
  const noteTimer = useRef<number | null>(null);
  const say = (t: string) => { setNote(t); if (noteTimer.current) window.clearTimeout(noteTimer.current); noteTimer.current = window.setTimeout(() => setNote(null), 3200); };

  const load = useCallback(() => api.shop().then(setShop).catch((e) => setError((e as Error).message)), []);
  useEffect(() => { load(); }, [load]);
  // Back in view or focus: points may have changed on another device
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", onVisible); };
  }, [load]);
  const setBasket = (b: Basket) => { setBasketState(b); saveBasket(b); };

  const byId = useMemo(() => new Map((shop?.treats ?? []).map((t) => [t.id, t])), [shop]);
  // Drop anything no longer on the shelf
  const lines = Object.entries(basket).filter(([id, q]) => byId.has(id) && q > 0).map(([id, qty]) => ({ treat: byId.get(id)!, qty }));
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const total = lines.reduce((n, l) => n + l.treat.price * l.qty, 0);

  if (!shop) return <main className="min-h-full" aria-busy="true">{error && <p role="alert" className="p-6 font-bold">{error}</p>}{nav}</main>;

  const add = (t: Priced) => {
    if (total + t.price > shop.balance) {
      const short = total + t.price - shop.balance;
      return say(count ? `That would be ${pts(short)} more than you have.` : `${pts(short)} to go for ${t.name}.`);
    }
    setBasket({ ...basket, [t.id]: (basket[t.id] ?? 0) + 1 });
  };
  const unused = shop.tickets.filter((t) => !t.usedAt);

  return (
    <main className="mx-auto flex min-h-full max-w-[560px] flex-col gap-4 px-5 pb-[var(--nav-h,0px)] lg:max-w-[760px] lg:px-10 lg:pb-0">
      <Awning />
      {/* the shop sign, hanging from the awning on two strings */}
      <div className="relative -mt-4 self-start pt-6">
        <span aria-hidden="true" className="absolute left-[18%] top-0 h-6 w-0.5 rounded-full bg-ink/45" />
        <span aria-hidden="true" className="absolute right-[18%] top-0 h-6 w-0.5 rounded-full bg-ink/45" />
        <h1 className="m-0 rounded-[14px] border-[3px] border-ink bg-white px-4 py-1.5 text-xl font-extrabold tracking-[-0.01em] shadow-[3px_3px_0_#1E1B2E]">
          {firstName(me.user.name)}'s Treat Shop
        </h1>
      </div>
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => setSheet({ kind: "treats" })} aria-label={`My treats, ${unused.length} to enjoy`}
          className="flex items-center gap-1.5 rounded-full border-0 bg-white py-1 pl-1.5 pr-3 text-sm font-extrabold text-ink shadow-[0_1px_3px_rgba(30,27,46,0.1)]">
          <PaperBag /> My treats · {unused.length}
        </button>
        <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-extrabold shadow-[0_1px_3px_rgba(30,27,46,0.1)]" aria-label={`${shop.balance} points to spend`}>
          <span className="h-3.5 w-3.5 rounded-full bg-accent shadow-[inset_0_-2px_0_rgba(0,0,0,.15)]" />{pts(shop.balance)}
        </span>
      </div>

      {shop.converted && !convertSeen && (
        <section className="added-pop flex flex-col gap-2 rounded-[22px] border-2 border-ink bg-white p-4" aria-label="Pocket money turned into points">
          <span className="flex items-start justify-between gap-3">
            <span className="text-[15px] font-extrabold">Your pocket money is now points</span>
            <button type="button" aria-label="Got it" onClick={seeConvert} className="flex h-8 w-8 flex-none items-center justify-center rounded-full border-0 bg-card text-ink"><CloseIcon /></button>
          </span>
          <span className="text-sm font-semibold leading-relaxed text-quiet">
            The {formatCents(shop.converted.cents)} you earned from {shop.converted.pops} household task{shop.converted.pops === 1 ? "" : "s"} became <b className="text-ink">{shop.converted.points.toLocaleString("en-NZ")} points</b>, as if household habits had always earned 1.5× points. They're ready to spend.
          </span>
        </section>
      )}

      {!customSeen && shop.treats.length > 0 && shop.treats.length < TREAT_TIERS.length * TREATS_PER_TIER && (() => {
        // Offer the size with the most room
        const roomy = [...TREAT_TIERS].sort((a, b) => shop.treats.filter((t) => t.tier === a.key).length - shop.treats.filter((t) => t.tier === b.key).length)[0];
        return (
          <section className="added-pop flex flex-col gap-3 rounded-[22px] bg-[#FFDB94] p-4" aria-label="Make it yours">
            <span className="flex items-start justify-between gap-3">
              <span className="flex flex-col gap-1">
                <span className="text-[17px] font-extrabold">Make it yours</span>
                <span className="text-sm font-semibold leading-snug text-[#7A5207]">Add treats only you would pick: your favourite café, a hobby, a day out.</span>
              </span>
              <button type="button" aria-label="Not now" onClick={seeCustom} className="flex h-8 w-8 flex-none items-center justify-center rounded-full border-0 bg-white/60 text-ink"><CloseIcon /></button>
            </span>
            <button type="button" onClick={() => { seeCustom(); setSheet({ kind: "stock", tier: roomy.key }); }}
              className="flex h-12 items-center justify-center gap-2 rounded-[16px] border-0 bg-ink text-[15px] font-extrabold text-white"><PlusIcon size={13} />Stock a treat of your own</button>
          </section>
        );
      })()}

      {shop.treats.length === 0 && (
        <p className="m-0 rounded-[18px] bg-white/70 px-4 py-3 text-sm font-semibold leading-relaxed text-quiet">
          Stock your shelves with treats you'd like to earn. Prices are set from your usual day, so they're always within reach.
        </p>
      )}

      <div className="flex flex-col gap-1 rounded-[24px] bg-white/75 p-4">
        {TREAT_TIERS.map((tier) => (
          <Shelf key={tier.key} title={tier.title} about={tier.about} treats={shop.treats.filter((t) => t.tier === tier.key)}
            balance={shop.balance} basket={basket}
            onTap={add} onHold={(t) => setSheet({ kind: "hold", treat: t })} onStock={() => setSheet({ kind: "stock", tier: tier.key })} />
        ))}
      </div>
      <span className="text-center text-xs font-semibold text-quiet">
        {shop.dayIsEstimate ? `Prices are a guess until you've had a week of pops: about ${shop.day} points a day.` : `Prices follow your usual pace: about ${shop.day} points a day.`}
      </span>

      <Counter count={count} total={total} onCheckout={() => (count ? setSheet({ kind: "checkout" }) : say("Tap a jar to put it in your basket."))} />

      {note && (
        <div role="status" className="added-pop fixed inset-x-0 top-[max(env(safe-area-inset-top),16px)] z-50 mx-auto w-fit max-w-[90%] rounded-2xl bg-ink px-4 py-2.5 text-center text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(30,27,46,.25)]">{note}</div>
      )}

      {sheet?.kind === "hold" && (
        <HoldSheet treat={sheet.treat} canAfford={total + sheet.treat.price <= shop.balance} onClose={() => setSheet(null)}
          onEdit={() => setSheet({ kind: "edit", treat: sheet.treat })}
          onAdd={() => { add(sheet.treat); setSheet(null); }}
          onRemove={async () => {
            setSheet(null);
            try { setShop(await api.removeTreat(sheet.treat.id)); const { [sheet.treat.id]: _, ...rest } = basket; setBasket(rest); say(`${sheet.treat.name} is off the shelf.`); } catch (e) { say((e as Error).message); }
          }} />
      )}
      {(sheet?.kind === "stock" || sheet?.kind === "edit") && (
        <StockSheet shop={shop} tier={sheet.kind === "stock" ? sheet.tier : sheet.treat.tier} treat={sheet.kind === "edit" ? sheet.treat : undefined}
          onClose={() => setSheet(null)}
          onSaved={(s, name) => { setShop(s); setSheet(null); say(sheet.kind === "edit" ? "Saved." : `${name} is on the shelf.`); }} />
      )}
      {sheet?.kind === "checkout" && (
        <CheckoutSheet name={firstName(me.user.name)} lines={lines} total={total} balance={shop.balance}
          onQty={(id, qty) => {
            const t = byId.get(id)!;
            if (qty > (basket[id] ?? 0) && total + t.price > shop.balance) return say(`That would be ${pts(total + t.price - shop.balance)} more than you have.`);
            const next = { ...basket, [id]: qty };
            if (qty <= 0) delete next[id];
            setBasket(next);
            if (!Object.keys(next).length) setSheet(null);
          }}
          onClose={() => setSheet(null)}
          onPaid={(s, made) => { setShop(s); setBasket({}); setSheet(null); say(`Paid! ${made.length} treat${made.length === 1 ? "" : "s"} in My treats.`); }}
          onStale={(s, msg) => { if (s) setShop(s); say(msg); }} />
      )}
      {sheet?.kind === "treats" && <TreatsSheet tickets={shop.tickets} onClose={() => setSheet(null)} onUse={async (t) => {
        try { setShop(await api.useTicket(t.id)); say(`Enjoy your ${t.name.toLowerCase()}!`); } catch (e) { say((e as Error).message); }
      }} />}
      {nav}
    </main>
  );
}

/* ---------- the shopfront ---------- */

function Awning() {
  const n = 9;
  return (
    <div className="relative -mx-5 lg:-mx-10" aria-hidden="true">
      {/* the sloped top of the canopy, seen from below: each stripe leans back, a shade darker than the front */}
      <div className="relative h-[22px] overflow-hidden bg-[#C98A1C]">
        {/* one extra stripe each side, so each sloped stripe starts exactly over its front stripe */}
        <div className="absolute inset-y-0 flex" style={{ left: `${-100 / n}%`, width: `${((n + 2) * 100) / n}%` }}>
          {Array.from({ length: n + 2 }, (_, j) => (
            <span key={j} className={`h-full flex-1 origin-bottom -skew-x-[38deg] ${j % 2 ? "bg-[#D99A26]" : "bg-[#ECE5D6]"}`} />
          ))}
        </div>
      </div>
      {/* the front: each stripe is one piece with a rounded bottom, so there's no seam across it */}
      <div className="flex">{Array.from({ length: n }, (_, i) => <span key={i} className={`h-[56px] flex-1 rounded-b-full ${i % 2 ? "bg-white" : "bg-[#F2B53C]"}`} />)}</div>
      {/* OPEN sign hanging on a string from a hook under the awning */}
      <span className="absolute right-7 top-[70px] flex flex-col items-center">
        <svg width="48" height="22" viewBox="0 0 48 22" fill="none" className="-mb-px">
          <path d="M24 4 7 21M24 4l17 17" stroke="#1E1B2E" strokeOpacity=".55" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="24" cy="4" r="3" fill="#C98A1C" stroke="#1E1B2E" strokeOpacity=".55" strokeWidth="1.4" />
        </svg>
        <span className="-rotate-3 rounded-lg border-2 border-ink bg-[#CFE5C3] px-2 py-0.5 text-[11px] font-extrabold tracking-[0.08em]">OPEN</span>
      </span>
    </div>
  );
}

const PaperBag = () => (
  <span aria-hidden="true" className="relative flex h-6 w-5 items-end justify-center rounded-b-[3px] rounded-t-[2px] bg-[#E8D3B5]">
    <span className="absolute top-0 h-[5px] w-full bg-[repeating-linear-gradient(90deg,#D9BE98_0_3px,#E8D3B5_3px_6px)]" />
  </span>
);

/** Press and hold for the jar's menu; a tap puts it in the basket */
function JarButton({ treat, dim, count, onTap, onHold }: { treat: Priced; dim: boolean; count: number; onTap: () => void; onHold: () => void }) {
  const timer = useRef<number | null>(null);
  const held = useRef(false);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  const cancel = () => { if (timer.current) window.clearTimeout(timer.current); timer.current = null; };
  return (
    <button type="button" className="shop-jar flex w-[96px] flex-none select-none justify-center border-0 bg-transparent p-0"
      aria-label={`${treat.name}, ${treat.price} points${count ? `, ${count} in your basket` : ""}. Tap to add, hold for options`}
      onPointerDown={() => { held.current = false; timer.current = window.setTimeout(() => { held.current = true; onHold(); }, HOLD_MS); }}
      onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
      onContextMenu={(e) => { e.preventDefault(); onHold(); }}
      onKeyDown={(e) => { if ((e.key === "F10" && e.shiftKey) || e.key === "ContextMenu") { e.preventDefault(); onHold(); } }}
      onClick={(e) => {
        if (held.current) { held.current = false; return; }
        const el = e.currentTarget; el.classList.remove("shop-jar--wobble"); void el.offsetWidth; el.classList.add("shop-jar--wobble");
        onTap();
      }}>
      <Jar icon={treat.icon} colour={treat.colour} dim={dim} count={count} />
    </button>
  );
}

function Shelf({ title, about, treats, balance, basket, onTap, onHold, onStock }: {
  title: string; about: string; treats: Priced[]; balance: number; basket: Basket;
  onTap: (t: Priced) => void; onHold: (t: Priced) => void; onStock: () => void;
}) {
  const empty = TREATS_PER_TIER - treats.length;
  return (
    <section className="flex flex-col pb-3 [contain-intrinsic-size:auto_200px] [content-visibility:auto]" aria-label={title}>
      <span className="mb-2 flex items-baseline justify-between px-1"><h2 className="m-0 text-[15px] font-extrabold">{title}</h2><span className="text-xs font-bold text-quiet">{about}</span></span>
      <div className="relative -mx-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex w-max flex-col">
          <div className="flex items-end gap-2">
            {treats.map((t, i) => (
              <span key={t.id} className="relative flex" style={{ zIndex: 10 - i }}>
                <JarButton treat={t} dim={t.price > balance} count={basket[t.id] ?? 0} onTap={() => onTap(t)} onHold={() => onHold(t)} />
              </span>
            ))}
            {Array.from({ length: empty }, (_, i) => (
              <span key={i} className="flex w-[96px] flex-none justify-center">
                {i === 0 ? (
                  <button type="button" onClick={onStock} aria-label={`Stock a treat on ${title}`}
                    className="flex h-[94px] w-[84px] items-center justify-center rounded-t-[16px] rounded-b-[20px] border-[2.5px] border-dashed border-accent bg-white/40 p-0">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-white"><PlusIcon size={13} /></span>
                  </button>
                ) : <span aria-hidden="true" className="h-[94px] w-[84px] rounded-t-[16px] rounded-b-[20px] border-[2.5px] border-dashed border-[#E3DCCB]" />}
              </span>
            ))}
          </div>
          <span aria-hidden="true" className="relative z-10 -mx-1 block h-3.5 rounded-[4px] bg-[#D9B48A] shadow-[0_6px_0_#B98F62,0_10px_14px_rgba(30,27,46,.14)]" />
          <div aria-hidden="true" className="relative z-20 -mt-[11px] flex min-h-[18px] gap-2">
            {treats.map((t) => <span key={t.id} className="flex w-[96px] flex-none justify-center"><span className={`rounded-[5px] px-1.5 py-px text-[11px] font-extrabold shadow-[0_1px_2px_rgba(30,27,46,.25)] ${t.price <= balance ? "bg-white text-ink" : "bg-[#EDEBF2] text-quiet"}`}>{t.price.toLocaleString("en-NZ")}<span className="text-[9px]"> pts</span></span></span>)}
          </div>
          <div className="mt-2 flex gap-2">
            {treats.map((t) => (
              <span key={t.id} className="flex w-[96px] flex-none flex-col items-center">
                <span className="text-center text-[13px] font-extrabold leading-tight">{t.name}</span>
                {t.price > balance && <span className="text-[11px] font-bold text-quiet">{(t.price - balance).toLocaleString("en-NZ")} to go</span>}
              </span>
            ))}
            {empty > 0 && <span className="w-[96px] flex-none text-center text-[13px] font-extrabold text-quiet">Stock a treat</span>}
          </div>
        </div>
      </div>
    </section>
  );
}

/** A wicker basket on the counter */
function BasketArt({ n }: { n: number }) {
  return (
    <span className="relative block h-[52px] w-[74px] flex-none" aria-hidden="true">
      <span className="absolute left-[10%] top-0 h-[34px] w-[80%] rounded-t-full border-[4px] border-b-0 border-[#B98F62]" />
      {n > 0 && <><span className="absolute left-[18%] top-[12px] h-5 w-4 rounded-t-[4px] bg-[#F6B7D2] shadow-[inset_0_3px_0_#E58FB5]" /><span className="absolute left-[44%] top-[9px] h-6 w-[18px] rounded-t-[4px] bg-[#FFCBB0] shadow-[inset_0_3px_0_#FF9F6E]" /></>}
      <span className="absolute bottom-0 h-[30px] w-full rounded-b-[12px] rounded-t-[6px] bg-[repeating-linear-gradient(90deg,#D9B48A_0_7px,#C99E70_7px_9px)] shadow-[inset_0_-4px_0_rgba(0,0,0,.08)]" />
      {n > 0 && <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-[#FF7FA3] px-1 text-xs font-extrabold text-white shadow-[0_0_0_2px_white]">{n}</span>}
    </span>
  );
}

/** The counter, stuck above the tab bar: basket on the left, the till on the right */
function Counter({ count, total, onCheckout }: { count: number; total: number; onCheckout: () => void }) {
  return (
    <div className="sticky bottom-[calc(var(--nav-h,0px)-1px)] z-30 -mx-5 mt-auto bg-[linear-gradient(to_top,var(--color-page)_0,var(--color-page)_70%,transparent_100%)] pt-6 lg:-mx-10 lg:bottom-0">
      <div className="relative z-10 flex items-end justify-between px-5 lg:px-10">
        <span className="mb-[-2px] flex items-end gap-2.5">
          <BasketArt n={count} />
          <span className="mb-1.5 flex flex-col" aria-live="polite">
            <span className="text-[13px] font-extrabold">{count ? `${count} in your basket` : "Your basket's empty"}</span>
            <span className="text-xs font-bold text-ink/55">Tap a jar to add</span>
          </span>
        </span>
        <span className="flex flex-col items-end">
          <span className="mr-3 flex h-[26px] min-w-[92px] items-center justify-end rounded-t-[8px] bg-[#2B2440] px-2 font-mono text-[13px] font-bold text-[#B9F6C9] shadow-[inset_0_0_0_2px_#3D3457]" aria-hidden="true">{total} PTS</span>
          <span className="flex w-[128px] flex-col gap-1.5 rounded-t-[14px] bg-[#E3A52E] p-2 pb-2.5 shadow-[inset_0_4px_0_#F2C060]">
            <span className="grid grid-cols-4 gap-1" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <span key={i} className="h-2 rounded-[3px] bg-white/80" />)}</span>
            <button type="button" onClick={onCheckout} aria-label={count ? `Checkout, ${total} points` : "Checkout"}
              className="flex h-9 items-center justify-center rounded-[10px] border-0 bg-ink text-sm font-extrabold text-white shadow-[0_3px_0_#000] active:translate-y-[2px] active:shadow-[0_1px_0_#000]">Checkout</button>
          </span>
        </span>
      </div>
      <div aria-hidden="true" className="h-[30px] rounded-t-[10px] bg-[#D9B48A] shadow-[inset_0_5px_0_#E6C49C,0_-6px_16px_rgba(30,27,46,.08)]" />
    </div>
  );
}

/* ---------- pop-ups ---------- */

function HoldSheet({ treat, canAfford, onClose, onEdit, onAdd, onRemove }: { treat: Priced; canAfford: boolean; onClose: () => void; onEdit: () => void; onAdd: () => void; onRemove: () => void }) {
  const [light, deep] = COLOUR[treat.colour];
  const tier = TREAT_TIERS.find((t) => t.key === treat.tier)!;
  const opts: { icon: ReactNode; t: string; d: string; act: () => void; danger?: boolean }[] = [
    { icon: <EditIcon size={16} />, t: "Edit", d: "Name, size, price, label, colour", act: onEdit },
    { icon: <PlusIcon size={14} />, t: "Add to basket", d: canAfford ? pts(treat.price) : "Not enough points yet", act: onAdd },
    { icon: <MinusIcon size={14} />, t: "Take off the shelf", d: "Frees up a space. Treats you've bought stay in My treats.", act: onRemove, danger: true },
  ];
  return (
    <Sheet title={treat.name} onClose={onClose}>
      <div className="flex items-center gap-4 rounded-[22px] p-4" style={{ background: light }}>
        <Jar icon={treat.icon} colour={treat.colour} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs font-extrabold uppercase tracking-[0.06em] text-ink/60">{tier.title.replace(/s$/, "")} · {tier.about}</span>
          <span className="text-lg font-extrabold leading-tight">{treat.name}</span>
          <span className="text-sm font-bold text-ink/60">{pts(treat.price)}{treat.bought ? ` · bought ${treat.bought === 1 ? "once" : `${treat.bought} times`}` : ""}</span>
        </span>
        <button type="button" aria-label="Close" onClick={onClose} className="flex h-9 w-9 flex-none items-center justify-center self-start rounded-full border-0 bg-white/70 text-ink"><CloseIcon /></button>
      </div>
      {opts.map((o) => (
        <button key={o.t} type="button" onClick={o.act} className="flex items-center gap-3.5 rounded-[18px] border-0 bg-card p-3.5 text-left">
          <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-full" style={o.danger ? { background: "#FDE4E4", color: "#C4363B" } : { background: light, color: "#1E1B2E", boxShadow: `inset 0 0 0 1.5px ${deep}` }}>{o.icon}</span>
          <span className="flex flex-col gap-0.5"><span className="text-[15px] font-extrabold" style={o.danger ? { color: "#C4363B" } : undefined}>{o.t}</span><span className="text-xs font-semibold text-quiet">{o.d}</span></span>
        </button>
      ))}
    </Sheet>
  );
}

const SWATCHES: readonly ColourKey[] = COLOURS;

/** New treat, or changing one: size cards, a gentle price nudge, a label and a gumball colour */
function StockSheet({ shop, tier: startTier, treat, onClose, onSaved }: { shop: ShopView; tier: TreatTier; treat?: Priced; onClose: () => void; onSaved: (s: ShopView, name: string) => void }) {
  const [name, setName] = useState(treat?.name ?? "");
  const [tier, setTier] = useState<TreatTier>(startTier);
  const [nudge, setNudge] = useState(treat?.nudge ?? 0);
  const [icon, setIcon] = useState<Icon>(treat?.icon ?? "gift");
  const [colour, setColour] = useState<ColourKey>(treat?.colour ?? "creative");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const left = (k: TreatTier) => TREATS_PER_TIER - shop.treats.filter((t) => t.tier === k && t.id !== treat?.id).length;
  const price = treatPrice(shop.day, tier, nudge);
  const days = TREAT_TIERS.find((t) => t.key === tier)!;
  const save = async () => {
    setBusy(true); setError("");
    try {
      const body = { name: name.trim(), tier, nudge, icon, colour };
      onSaved(treat ? await api.updateTreat(treat.id, body) : await api.stockTreat(body), body.name);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Sheet title={treat ? "Edit treat" : "Stock a treat"} onClose={onClose} tall>
      <SheetHeader title={treat ? "Edit treat" : "Stock a treat"} onClose={onClose} />
      <div className="flex items-center gap-4">
        <Jar icon={icon} colour={colour} />
        <label className="flex flex-1 flex-col gap-1.5">
          <span className="text-sm font-extrabold">What's the treat?</span>
          <input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. Takeaway night" />
        </label>
      </div>
      <span className="text-lg font-extrabold">How big a treat?</span>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Size">
        {TREAT_TIERS.map((t) => {
          const on = t.key === tier, room = left(t.key);
          return (
            <button key={t.key} type="button" role="radio" aria-checked={on} disabled={room <= 0 && !on} onClick={() => setTier(t.key)}
              className={`flex flex-col items-start gap-0.5 rounded-[18px] border-0 p-3 text-left text-ink disabled:opacity-40 ${on ? "bg-hero shadow-[inset_0_0_0_2px_var(--color-accent)]" : "bg-card"}`}>
              <span className="text-sm font-extrabold">{t.title === "Treats" ? "Treat" : t.title.replace(" treats", "")}</span>
              <span className="text-[15px] font-extrabold">{treatPrice(shop.day, t.key, 0).toLocaleString("en-NZ")}</span>
              <span className="text-[11px] font-bold text-quiet">{t.about}</span>
              <span className="text-[11px] font-bold text-quiet">{room <= 0 ? "Shelf full" : `${room} space${room === 1 ? "" : "s"} left`}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-2 rounded-[20px] bg-card p-4">
        <span className="flex items-center justify-between"><span className="text-[15px] font-extrabold">Price</span><span className="text-[17px] font-extrabold">{pts(price)}</span></span>
        <input type="range" min={-0.25} max={0.25} step={0.05} value={nudge} onChange={(e) => setNudge(Number(e.target.value))} aria-label="Nudge the price" className="shop-range w-full" />
        <span className="flex justify-between text-[11px] font-bold text-quiet"><span>A bit less</span><span>Just right</span><span>A bit more</span></span>
        <span className="text-xs font-semibold text-quiet">{days.about[0].toUpperCase() + days.about.slice(1)} of your usual days. You can nudge it by up to a quarter either way.</span>
      </div>
      <span className="text-lg font-extrabold">Label</span>
      <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="Label">
        {TREAT_ICONS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={k === icon} aria-label={k} onClick={() => setIcon(k)}
            className={`flex aspect-square items-center justify-center rounded-2xl border-0 ${k === icon ? "bg-ink" : "bg-card"}`}>
            <TreatIcon name={k} size={26} colour={k === icon ? "#fff" : "#1E1B2E"} />
          </button>
        ))}
      </div>
      <span className="text-lg font-extrabold">Colour</span>
      <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Colour">
        {SWATCHES.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={c === colour} aria-label={c} onClick={() => setColour(c)}
            className={`rounded-full border-0 bg-transparent p-0.5 ${c === colour ? "ring-[3px] ring-ink" : ""}`}><Gumball colour={c} size={36} /></button>
        ))}
      </div>
      {error && <p role="alert" className="m-0 text-sm font-bold text-[#B4235A]">{error}</p>}
      <BottomBar><PrimaryButton disabled={!name.trim() || busy} onClick={save}>{busy ? "Saving…" : treat ? "Save changes" : "Put it on the shelf"}</PrimaryButton></BottomBar>
    </Sheet>
  );
}

/** A torn bottom edge: little teeth pointing down, like paper ripped off a till roll */
const TORN_MASK = "linear-gradient(#000, #000) top / 100% calc(100% - 8px) no-repeat, conic-gradient(from -45deg at 50% 100%, #000 90deg, transparent 0) bottom / 16px 8px repeat-x";
const TORN = { mask: TORN_MASK, WebkitMask: TORN_MASK } as const;

/** Checkout: the till, with a receipt printing out of it */
function CheckoutSheet({ name, lines, total, balance, onQty, onClose, onPaid, onStale }: {
  name: string; lines: { treat: Priced; qty: number }[]; total: number; balance: number;
  onQty: (id: string, qty: number) => void; onClose: () => void;
  onPaid: (s: ShopView, made: TreatTicket[]) => void; onStale: (s: ShopView | null, msg: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const when = new Date().toLocaleString("en-NZ", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const pay = async () => {
    setBusy(true);
    try {
      const r = await api.checkout(lines.map((l) => ({ treatId: l.treat.id, qty: l.qty })), total);
      onPaid(r.shop, r.tickets);
    } catch (e) {
      setBusy(false);
      onStale(await api.shop().catch(() => null), (e as Error).message);
    }
  };
  return (
    <Sheet title="Checkout" onClose={onClose} tall bare>
      <div className="relative flex flex-col items-center bg-[#E3A52E] px-5 pt-3 shadow-[inset_0_-6px_0_rgba(0,0,0,.12)]">
        <span aria-hidden="true" className="mb-2 h-[5px] w-10 rounded-full bg-white/50" />
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border-0 bg-white/85 text-ink"><CloseIcon /></button>
        <span className="flex w-[78%] items-center justify-between rounded-[12px] bg-[#2B2440] px-4 py-2.5 font-mono text-[#B9F6C9] shadow-[inset_0_0_0_3px_#3D3457]">
          <span className="text-xs font-bold tracking-[0.15em]">TOTAL</span><span className="text-2xl font-bold">{total} PTS</span>
        </span>
        <span aria-hidden="true" className="mt-3 grid w-[78%] grid-cols-6 gap-1.5">{Array.from({ length: 12 }, (_, i) => <span key={i} className="h-3 rounded-[4px] bg-white/75 shadow-[0_2px_0_rgba(0,0,0,.15)]" />)}</span>
        {/* the paper slot along the till's bottom edge; the receipt comes out just under it */}
        <span aria-hidden="true" className="-mx-5 mt-4 flex self-stretch justify-center"><span className="h-3 w-[calc(82%+16px)] rounded-t-[6px] bg-[#2B2440]" /></span>
      </div>
      <div className="flex flex-1 flex-col bg-page">
        <div className="receipt-in relative -mt-1 mx-auto w-[82%] bg-white px-5 pb-8 pt-5 font-mono text-[13px] text-ink shadow-[0_10px_24px_rgba(30,27,46,.12)]" style={TORN}>
          <span className="block text-center text-[15px] font-bold uppercase tracking-[0.12em]">{name}'s Treat Shop</span>
          <span className="block text-center text-[11px] text-quiet">{when} · till 1</span>
          <span aria-hidden="true" className="my-3 block border-t-2 border-dashed border-ink/25" />
          {lines.map(({ treat: t, qty }) => (
            <div key={t.id} className="flex items-center gap-2.5 py-2">
              <span aria-hidden="true" className="flex h-9 w-9 flex-none items-center justify-center rounded-full" style={{ background: COLOUR[t.colour][0], boxShadow: `inset 0 0 0 1.5px ${COLOUR[t.colour][1]}` }}><TreatIcon name={t.icon} size={18} /></span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-sans text-sm font-extrabold">{t.name}</span>
                <span className="flex items-center gap-1.5 text-[12px] text-quiet">
                  <button type="button" aria-label={`One less ${t.name}`} onClick={() => onQty(t.id, qty - 1)} className="flex h-6 w-6 items-center justify-center rounded-full border border-line bg-white p-0 font-sans text-ink"><MinusIcon size={9} /></button>
                  <span aria-label={`${qty} of ${t.name}`}>{qty}</span>
                  <button type="button" aria-label={`One more ${t.name}`} onClick={() => onQty(t.id, qty + 1)} className="flex h-6 w-6 items-center justify-center rounded-full border border-line bg-white p-0 font-sans text-ink"><PlusIcon size={9} /></button>
                  <span>× {t.price}</span>
                </span>
              </span>
              <span className="font-bold">{t.price * qty}</span>
            </div>
          ))}
          <span aria-hidden="true" className="my-3 block border-t-2 border-dashed border-ink/25" />
          <div className="flex justify-between"><span>IN YOUR JAR</span><span>{balance.toLocaleString("en-NZ")}</span></div>
          <div className="flex justify-between"><span>BASKET</span><span>−{total.toLocaleString("en-NZ")}</span></div>
          <div className="mt-2 flex justify-between border-t-2 border-ink pt-2 text-base font-bold"><span>LEFT</span><span>{(balance - total).toLocaleString("en-NZ")}</span></div>
          <span className="mt-4 block text-center text-[11px] leading-relaxed text-quiet">** THANK YOU FOR SHOPPING **<br />Your treats go in My treats.<br />Enjoy them whenever you like.</span>
          <span aria-hidden="true" className="mx-auto mt-3 flex h-8 w-[70%] gap-[2px]">{Array.from({ length: 34 }, (_, i) => <span key={i} className="h-full bg-ink" style={{ width: [1, 2, 1, 3, 1, 2][i % 6] }} />)}</span>
        </div>
        <div className="sticky bottom-0 mt-auto flex flex-col gap-1 bg-[linear-gradient(to_top,var(--color-page)_70%,transparent)] px-5 pb-8 pt-6">
          <button type="button" onClick={pay} disabled={busy || total > balance}
            className="flex h-[58px] items-center justify-center rounded-[18px] border-0 bg-ink text-[17px] font-extrabold text-white shadow-[0_5px_0_#000] active:translate-y-[3px] active:shadow-[0_2px_0_#000] disabled:opacity-40">{busy ? "Paying…" : `Pay ${pts(total)}`}</button>
          <button type="button" onClick={onClose} className="border-0 bg-transparent p-2 text-sm font-extrabold text-quiet">Keep shopping</button>
        </div>
      </div>
    </Sheet>
  );
}

/** Treats you've bought: tear one off when you enjoy it */
function TreatsSheet({ tickets, onClose, onUse }: { tickets: TreatTicket[]; onClose: () => void; onUse: (t: TreatTicket) => void }) {
  const unused = tickets.filter((t) => !t.usedAt), used = tickets.filter((t) => t.usedAt);
  return (
    <Sheet title="My treats" onClose={onClose} tall>
      <SheetHeader title="My treats" sub={unused.length ? `${unused.length} to enjoy, whenever you like` : "Nothing waiting. Pop some pills and go shopping."} onClose={onClose} />
      {unused.map((t) => <Ticket key={t.id} t={t} onUse={() => onUse(t)} />)}
      {used.length > 0 && <span className="mt-2 text-xs font-extrabold uppercase tracking-[0.06em] text-quiet">Enjoyed</span>}
      {used.map((t) => <Ticket key={t.id} t={t} />)}
    </Sheet>
  );
}

function Ticket({ t, onUse }: { t: TreatTicket; onUse?: () => void }) {
  const [light, deep] = COLOUR[t.colour];
  const used = t.usedAt ? new Date(t.usedAt).toLocaleDateString("en-NZ", { day: "numeric", month: "short" }) : null;
  return (
    <div className={`relative flex flex-none items-stretch overflow-hidden rounded-[18px] ${used ? "opacity-55" : ""}`} style={{ background: light }}>
      <span aria-hidden="true" className="flex w-[64px] flex-none items-center justify-center border-r-2 border-dashed" style={{ borderColor: deep }}><TreatIcon name={t.icon} size={28} /></span>
      <span className="flex flex-1 flex-col justify-center px-3.5 py-3"><span className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-ink/55">Treat ticket · {t.cost} pts</span><span className="text-[15px] font-extrabold">{t.name}</span></span>
      <span className="flex items-center pr-3.5">
        {used ? <span className="text-xs font-extrabold text-ink/60">Enjoyed {used}</span>
          : <button type="button" onClick={onUse} className="rounded-full border-0 bg-ink px-3.5 py-2 text-[13px] font-extrabold text-white">Use it</button>}
      </span>
      <span aria-hidden="true" className="absolute -top-2 left-[56px] h-4 w-4 rounded-full bg-white" />
      <span aria-hidden="true" className="absolute -bottom-2 left-[56px] h-4 w-4 rounded-full bg-white" />
    </div>
  );
}
