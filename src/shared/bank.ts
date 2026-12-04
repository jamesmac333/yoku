// The task bank, from James's "Better Catagories and Tasks" sheet (Task bank tab).
// Personal ideas sit under themes; household chores sit under categories.
import type { ColourKey, Frequency, Level, Side } from "./model.ts";

export interface BankTask {
  side: Side;
  category: string;
  name: string;
  level: Level;
  frequency: Frequency;
}

const L: Record<string, Level> = { E: 0, M: 1, H: 2, X: 3 };
const F: Record<string, Frequency> = { d: "daily", w: "weekly", f: "fortnightly", m: "monthly", a: "adhoc" };

// [category, name, level E/M/H/X, frequency d/w/f/m/a]
const PERSONAL: [string, string, string, string][] = [
  ["Creative", "Paint trees", "M", "w"], ["Creative", "Draw for 10 minutes", "E", "d"], ["Creative", "Photography walk", "M", "w"],
  ["Creative", "Start a painting", "M", "a"], ["Creative", "Finish a painting", "H", "a"], ["Creative", "Sketch something in front of you", "E", "a"],
  ["Creative", "Write a page (journal or story)", "E", "a"], ["Creative", "Practise an instrument for 15 minutes", "M", "w"],
  ["Creative", "Edit and share a photo", "E", "a"], ["Creative", "Make something by hand", "M", "a"], ["Creative", "A whole afternoon of painting or making", "X", "m"],
  ["Health", "Meditate for 10 minutes", "E", "d"], ["Health", "Eat 3 vegetables", "E", "d"], ["Health", "Eat a piece of fruit", "E", "d"],
  ["Health", "Slept 7+ hours last night", "M", "d"], ["Health", "Phone away 30 minutes before bed", "E", "d"],
  ["Health", "20 minutes outside in nature", "E", "d"], ["Health", "Write down three good things", "E", "d"], ["Health", "5-minute mindful pause", "E", "d"], ["Health", "A screen-free evening", "H", "w"], ["Health", "A full week of early nights", "X", "w"],
  ["Fitness", "40 push-ups", "M", "d"], ["Fitness", "Stretch for 5 minutes", "E", "d"], ["Fitness", "Go to the gym", "H", "w"],
  ["Fitness", "Follow a yoga tutorial", "M", "w"], ["Fitness", "1-minute plank", "E", "d"], ["Fitness", "Go for a run", "H", "w"],
  ["Fitness", "Nature walk", "M", "w"], ["Fitness", "30-minute walk or bike ride", "M", "d"], ["Fitness", "10-minute brisk walk", "E", "d"],
  ["Fitness", "Reach 7,000 steps", "M", "d"], ["Fitness", "Bodyweight strength session", "M", "w"], ["Fitness", "Swim", "H", "a"], ["Fitness", "Play a sport", "H", "a"], ["Fitness", "Long hike or bike ride", "X", "m"],
  ["Hobby", "Read 20 pages", "E", "d"], ["Hobby", "Play a game of Magic", "M", "a"], ["Hobby", "Work on a puzzle", "E", "a"],
  ["Hobby", "Cook a new recipe", "M", "a"], ["Hobby", "Plant something new", "M", "a"], ["Hobby", "20 minutes on a hobby project", "M", "w"], ["Hobby", "An hour on a hobby project", "H", "w"], ["Hobby", "Finish a book", "X", "m"],
  ["Learning", "20 minutes on a course or skill", "M", "w"], ["Learning", "Language practice for 10 minutes", "E", "d"],
  ["Learning", "Listen to an educational podcast", "E", "a"], ["Learning", "Read about something new", "E", "a"], ["Learning", "Finish a lesson or module", "H", "w"], ["Learning", "Complete a course", "X", "a"],
  ["Social", "Call or message a friend", "E", "w"], ["Social", "Catch up with family", "E", "w"], ["Social", "Share a meal with someone", "M", "w"],
  ["Social", "Do something kind for someone", "E", "w"], ["Social", "Plan a social outing", "M", "a"], ["Social", "Volunteer", "H", "m"], ["Social", "Host a dinner", "H", "m"], ["Social", "Plan a weekend away with friends", "X", "a"],
];

const HOUSEHOLD: [string, string, string, string][] = [
  ["Cleaning", "Reset the kitchen", "M", "d"], ["Cleaning", "Clean the bathroom", "H", "w"], ["Cleaning", "Vacuum", "M", "w"],
  ["Cleaning", "Mop", "M", "f"], ["Cleaning", "Take out recycling", "E", "w"], ["Cleaning", "Take out rubbish", "E", "w"],
  ["Cleaning", "Dust surfaces", "E", "w"], ["Cleaning", "Change the bed sheets", "M", "w"], ["Cleaning", "Clean the microwave", "E", "m"],
  ["Cleaning", "Clean the windows", "H", "m"], ["Cleaning", "Clean the oven", "X", "a"],
  ["Garden", "Mow the lawns", "H", "w"], ["Garden", "Pull weeds", "M", "f"], ["Garden", "Edge the lawn", "M", "f"], ["Garden", "Spray weeds", "M", "m"],
  ["Garden", "Prune trees and hedges", "H", "m"], ["Garden", "Water the plants", "E", "a"], ["Garden", "Sweep the deck and paths", "E", "w"],
  ["Garden", "Rake leaves", "M", "a"], ["Garden", "Mulch the garden beds", "H", "a"], ["Garden", "Clean the gutters", "X", "a"],
  ["Cooking", "Grocery shopping", "M", "w"], ["Cooking", "Cook a hard dinner", "H", "a"], ["Cooking", "Cook an easy dinner", "E", "a"],
  ["Cooking", "Dishes or unload the dishwasher", "E", "d"], ["Cooking", "Plan the week's meals", "E", "w"], ["Cooking", "Meal prep for the week", "H", "w"],
  ["Cooking", "Pack lunches", "E", "a"], ["Cooking", "Bake something", "M", "a"],
  ["Laundry", "Wash a load", "E", "a"], ["Laundry", "Hang out or dry a load", "E", "a"], ["Laundry", "Fold and put away", "M", "a"], ["Laundry", "Ironing", "M", "w"],
  ["Pets", "Feed the pets", "E", "d"], ["Pets", "Walk the dog", "M", "d"], ["Pets", "Clean the litter box or cage", "E", "w"],
  ["Pets", "Give pet medication", "E", "a"], ["Pets", "Groom the pet", "M", "m"],
  ["Organising", "Clear out the fridge", "M", "w"], ["Organising", "Clear out the pantry", "M", "m"], ["Organising", "Reset desks", "E", "w"],
  ["Organising", "Declutter a drawer or cupboard", "M", "m"], ["Organising", "Bag up donations", "M", "a"], ["Organising", "Tidy the wardrobe", "H", "a"],
  ["Organising", "Tidy the garage", "X", "a"],
  ["Admin and errands", "Pay the bills", "E", "m"], ["Admin and errands", "Run an errand", "E", "a"], ["Admin and errands", "Wash the car", "M", "m"],
  ["Admin and errands", "Clean out the car", "M", "m"],
];

const toTask = (side: Side) => ([category, name, l, f]: [string, string, string, string]): BankTask => ({ side, category, name, level: L[l], frequency: F[f] });

export const PERSONAL_BANK: BankTask[] = PERSONAL.map(toTask("personal"));
export const CHORE_BANK: BankTask[] = HOUSEHOLD.map(toTask("household"));

/** Starter habits offered when setting up: personal, specific, each with ideas from rough days to best days */
type Idea = [name: string, level: Level, frequency: Frequency];
export const STARTER_HABITS: { name: string; keywords: RegExp; category: string; ideas: Idea[] }[] = [
  { name: "Get fitter", keywords: /fit|gym|strong|run|5k|10k|marathon|exercise|workout|train|muscle|weight|push.?up|cardio|active/, category: "Fitness", ideas: [["Stretch for 2 minutes", 0, "daily"], ["10 push-ups", 0, "daily"], ["20-minute walk", 1, "daily"], ["30-minute run", 2, "weekly"], ["Full gym session", 3, "weekly"]] },
  { name: "Sleep better", keywords: /sleep|bed ?time|tired|rest|insomnia|early night/, category: "Health", ideas: [["Phone away by 10pm", 0, "daily"], ["In bed by 10:30", 0, "daily"], ["No coffee after 2pm", 1, "daily"], ["Wind-down routine, no screens", 1, "daily"], ["A whole week of early nights", 3, "weekly"]] },
  { name: "Eat better", keywords: /eat|food|diet|nutrition|cook healthy|veg|sugar|snack|takeaway|\bwater\b|hydrat/, category: "Health", ideas: [["Drink a big glass of water", 0, "daily"], ["Add a piece of fruit", 0, "daily"], ["Cook instead of takeaways", 1, "daily"], ["Plan the week's meals", 2, "weekly"], ["Try a new healthy recipe", 2, "weekly"]] },
  { name: "Be more creative", keywords: /creativ|make things|craft|design|write|writing/, category: "Creative", ideas: [["Doodle for 5 minutes", 0, "daily"], ["Write down one idea", 0, "daily"], ["Make something for 30 minutes", 1, "daily"], ["Finish a small project", 2, "weekly"], ["A whole afternoon of making", 3, "monthly"]] },
  { name: "Learn to paint", keywords: /paint|draw|sketch|art|illustrat|watercolou?r/, category: "Creative", ideas: [["Watch a 5-minute tutorial", 0, "daily"], ["Paint one small swatch", 0, "daily"], ["Practise for 20 minutes", 1, "daily"], ["Finish a small painting", 2, "weekly"], ["Paint something you're proud of", 3, "monthly"]] },
  { name: "Learn an instrument", keywords: /guitar|piano|instrument|ukulele|drum|violin|bass|sing|music|keyboard/, category: "Creative", ideas: [["Play for 5 minutes", 0, "daily"], ["Learn one new chord or scale", 0, "daily"], ["Practise for 20 minutes", 1, "daily"], ["Learn a whole song", 2, "weekly"], ["Play for someone", 3, "monthly"]] },
  { name: "Read more", keywords: /read|book/, category: "Hobby", ideas: [["Read one page", 0, "daily"], ["Read for 10 minutes before bed", 0, "daily"], ["Read a chapter", 1, "daily"], ["An hour with a book, no phone", 2, "weekly"], ["Finish a book", 3, "monthly"]] },
  { name: "Socialise more", keywords: /social|friend|people|connect|lonely|family|catch up|go out/, category: "Social", ideas: [["Text a friend", 0, "daily"], ["Reply to that message", 0, "adhoc"], ["Call someone you miss", 1, "weekly"], ["Catch up for a coffee", 2, "weekly"], ["Host a dinner or plan an outing", 3, "monthly"]] },
  { name: "Feel calmer", keywords: /calm|stress|anxi|meditat|mindful|relax|breath|grateful|gratitude|journal/, category: "Health", ideas: [["Three slow breaths", 0, "daily"], ["Write one thing you're grateful for", 0, "daily"], ["10-minute walk without your phone", 1, "daily"], ["15 minutes of meditation", 1, "daily"], ["A screen-free evening", 2, "weekly"]] },
  { name: "Learn a language", keywords: /language|spanish|french|japanese|german|italian|māori|maori|mandarin|duolingo/, category: "Learning", ideas: [["Learn 3 new words", 0, "daily"], ["One app lesson", 0, "daily"], ["20 minutes of practice", 1, "daily"], ["Watch a show in that language", 2, "weekly"], ["Have a real conversation", 3, "monthly"]] },
  { name: "Spend less time on my phone", keywords: /phone|screen|scroll|social media|instagram|tiktok|doomscroll|digital/, category: "Health", ideas: [["Phone out of the bedroom", 0, "daily"], ["No phone at meals", 0, "daily"], ["An hour with it in another room", 1, "daily"], ["Delete one app for the week", 2, "weekly"], ["A phone-free day", 3, "monthly"]] },
];
/** The starter habit a habit name matches: exactly, or by its words ("go to the gym" → Get fitter) */
const starterFor = (name: string) => {
  const n = name.trim().toLowerCase();
  return STARTER_HABITS.find((h) => h.name.toLowerCase() === n) ?? STARTER_HABITS.find((h) => h.keywords.test(n));
};

/** Starter theme chips on the "What are you working on?" screen */
export const STARTER_THEMES = ["Fitness", "Creative", "Health", "Hobby", "Learning", "Social"] as const;
export const CHORE_CATEGORIES = ["Cleaning", "Garden", "Cooking", "Laundry", "Pets", "Organising", "Admin and errands"] as const;

export const CATEGORY_COLOUR: Record<string, ColourKey> = {
  Fitness: "fitness", Creative: "creative", Health: "health", Hobby: "hobby", Learning: "learning", Social: "social",
  Garden: "garden", Cleaning: "cleaning", Cooking: "cooking", Laundry: "laundry", Pets: "pets", Organising: "organising",
  "Admin and errands": "organising", "Other chores": "organising", "My tasks": "learning",
};

// Words that point a custom theme at a bank theme, for colour and ideas ("rock climbing" → Fitness)
const KEYWORDS: [string, RegExp][] = [
  ["Fitness", /climb|run|gym|fit|yoga|swim|walk|bike|cycl|sport|strength|lift|hike|tramp|surf|ski|box|dance|pilates|steps|exercise|train/],
  ["Creative", /paint|draw|art|sketch|photo|music|guitar|piano|sing|writ|craft|knit|sew|pott|design|creat|instrument/],
  ["Health", /sleep|meditat|mind|health|eat|food|diet|\bwater\b|calm|stress|breath|journal|gratitude|wellbeing/],
  ["Learning", /learn|study|language|japanese|spanish|french|maori|māori|course|read about|podcast|code|skill|class/],
  ["Social", /friend|family|social|people|kind|volunteer|call|catch up|date|connect/],
  ["Hobby", /read|book|game|magic|puzzle|garden|plant|cook|bake|hobby|collect|fish|lego|model/],
];

/** The bank theme a custom theme most likely belongs to, or null */
export function matchTheme(name: string): string | null {
  const n = name.toLowerCase();
  const exact = STARTER_THEMES.find((t) => t.toLowerCase() === n);
  if (exact) return exact;
  const starter = starterFor(n);
  if (starter) return starter.category;
  return KEYWORDS.find(([, re]) => re.test(n))?.[0] ?? null;
}

const PALETTE: ColourKey[] = ["fitness", "creative", "health", "hobby", "learning", "social"];

/** A colour for a theme: its matched bank theme's colour, else the next unused one */
export function colourFor(name: string, used: ColourKey[] = []): ColourKey {
  const m = matchTheme(name);
  if (m) return CATEGORY_COLOUR[m];
  return PALETTE.find((c) => !used.includes(c)) ?? PALETTE[used.length % PALETTE.length];
}

/** Order ideas so the first few cover every difficulty, easiest first */
function spread(tasks: BankTask[]): BankTask[] {
  const byLevel = [0, 1, 2, 3].map((l) => tasks.filter((t) => t.level === l));
  const out: BankTask[] = [];
  while (out.length < tasks.length) for (const group of byLevel) { const t = group.shift(); if (t) out.push(t); }
  return out;
}

/** Ideas for a theme: matching bank tasks, or general ones for a theme the app doesn't recognise */
export function ideasFor(theme: string): BankTask[] {
  const starter = starterFor(theme);
  if (starter) return starter.ideas.map(([name, level, frequency]) => ({ side: "personal", category: starter.category, name, level, frequency }));
  const m = matchTheme(theme);
  if (m) return spread(PERSONAL_BANK.filter((t) => t.category === m));
  return [
    { side: "personal", category: theme, name: "Watch a short video lesson", level: 0, frequency: "adhoc" },
    { side: "personal", category: theme, name: `5 minutes of ${theme.toLowerCase()}`, level: 0, frequency: "daily" },
    { side: "personal", category: theme, name: `20 minutes of ${theme.toLowerCase()}`, level: 1, frequency: "daily" },
    { side: "personal", category: theme, name: `A proper ${theme.toLowerCase()} session`, level: 2, frequency: "weekly" },
    { side: "personal", category: theme, name: "Do something you'd be proud to show someone", level: 3, frequency: "monthly" },
  ];
}
