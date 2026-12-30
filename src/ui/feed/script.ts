// What gets posted, and when. A pure function of the night (engine/night.ts) and the broadcast's own
// running order (nightScript.ts), so the feed can never disagree with the count, and pausing or scrubbing
// shows the same posts. Words are chosen by key: the page writes them out in the reader's language.
import { NIGHT_END, rng, type Contest, type Night } from "../../engine/night.ts";
import type { Script } from "../nightScript.ts";
import { ACCOUNT, ACCOUNTS, type Account } from "./accounts.ts";

export interface Post {
  id: number;
  /** minutes into the night */
  at: number;
  who: string;
  key: PostKey;
  /** the contest it's about, and the party named in it */
  contest?: string;
  party?: number;
  /** the post this one answers, or digs up */
  to?: number;
  /** a result card for `contest` */
  card?: boolean;
}

/** every line anyone can post, by who says it and about what ("feed words": i18n key `fd.<this>`) */
export const POST_KEYS = [
  "desk.open", "desk.close", "desk.first", "desk.call", "desk.lead", "desk.win", "desk.none", "desk.retract",
  "nerd.open", "nerd.nail", "nerd.flip", "nerd.shock", "nerd.quiet1", "nerd.quiet2", "nerd.big",
  "pollster.open", "pollster.shock1", "pollster.shock2", "pollster.quiet", "pollster.end",
  "pundit.open", "pundit.mega", "pundit.quiet1", "pundit.quiet2", "pundit.nail", "pundit.end",
  "local.open", "local.close", "local.first", "local.quiet1", "local.quiet2",
  "loud.open", "loud.good1", "loud.good2", "loud.bad1", "loud.bad2", "loud.lead", "loud.won", "loud.lost",
  "gloomy.open", "gloomy.good1", "gloomy.good2", "gloomy.bad1", "gloomy.bad2", "gloomy.won", "gloomy.lost",
  "staff.open", "staff.good", "staff.bad", "staff.lead", "staff.won", "staff.lost",
  "third.open", "third.win", "third.quiet", "third.end",
  "crank.quiet1", "crank.quiet2", "crank.retract", "reply.crank1", "reply.crank2",
  "meme.open", "meme.call", "meme.nail", "meme.quiet", "meme.end",
  "abroad.open", "abroad.all", "abroad.quiet", "abroad.end",
  "dog.one", "dog.two", "dog.three", "dog.end", "reply.aged",
] as const;
export type PostKey = (typeof POST_KEYS)[number];

export function buildFeed(night: Night, script: Script): Post[] {
  const rand = rng((night.seed * 2654435761) >>> 0);
  const byId = new Map(night.contests.map((c) => [c.id, c]));
  const [left, right] = night.pair;
  const posts: Post[] = [];
  const lastOf = new Map<string, PostKey>();
  const chance = (p: number) => rand() < p;
  const any = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)];

  /** post one of these lines, never the account's last one again (the results account states facts: it may) */
  const say = (who: string, keys: PostKey[], at: number, more: Partial<Post> = {}): Post | null => {
    const fresh = who === "desk" ? keys : keys.filter((k) => k !== lastOf.get(who));
    if (!fresh.length || at > NIGHT_END) return null;
    const post: Post = { id: posts.length, at: Math.max(0, Math.round(at * 10) / 10), who, key: any(fresh), ...more };
    lastOf.set(who, post.key);
    posts.push(post);
    return post;
  };
  const sided = (role: Account["role"]) => ACCOUNTS.filter((a) => a.role === role);
  const mine = (a: Account) => (a.side === "left" ? left : right);
  /** the two loud or gloomy or staff accounts react to news for `party`, each from their own side */
  const sides = (role: "loud" | "gloomy" | "staff", party: number, at: number, contest?: string) => {
    for (const a of sided(role)) {
      if (!chance(role === "loud" ? 0.55 : 0.3)) continue;
      const good = party === mine(a);
      let keys: PostKey[] = role === "staff" ? [good ? "staff.good" : "staff.bad"] : good ? [`${role}.good1`, `${role}.good2`] : [`${role}.bad1`, `${role}.bad2`];
      // ("tiny state" is only funny about one)
      if (contest && (byId.get(contest)?.ev ?? 0) > 6) keys = keys.filter((k) => k !== "loud.bad1");
      say(a.id, keys, at + 0.4 + rand() * 2.5, { contest, party });
    }
  };

  // before the first polls close
  const opening: [string, PostKey][] = [["desk", "desk.open"], ["loudL", "loud.open"], ["meme", "meme.open"], ["nerd", "nerd.open"], ["loudR", "loud.open"], ["gloomL", "gloomy.open"], ["pundit", "pundit.open"], ["pollster", "pollster.open"], ["abroad", "abroad.open"], ["local", "local.open"], ["staffL", "staff.open"], ["third", "third.open"], ["staffR", "staff.open"], ["gloomR", "gloomy.open"]];
  const first = night.contests.filter((c) => c.major).reduce((a, c) => Math.min(a, c.close), NIGHT_END);
  opening.forEach(([who, key], i) => say(who, [key], (i * Math.max(8, first - 2)) / opening.length, { contest: key === "local.open" ? night.contests[0]?.id : undefined }));

  // calls, as the broadcast puts them on its cards
  for (const card of script.cards) {
    if (card.kind !== "calls") continue;
    // (a card of many: the desk posts the biggest few)
    for (const [i, id] of card.ids.slice(0, 4).entries()) {
      const c = byId.get(id)!;
      say("desk", ["desk.call"], card.start + i * 0.3, { contest: id, party: c.winner, card: true });
    }
  }

  for (const m of script.moments) {
    const id = m.ids[0];
    const c: Contest | undefined = id ? byId.get(id) : undefined;
    const at = m.start;
    const about = { contest: id, party: m.party };
    switch (m.kind) {
      case "countdown":
        say("desk", ["desk.close"], at + 3, { contest: id });
        if (chance(0.5)) say("local", ["local.close"], at + 3.5, { contest: id });
        break;
      case "first":
        say("desk", ["desk.first"], at);
        say("local", ["local.first"], at + 1);
        break;
      case "safe":
      case "mega":
      case "landslide":
      case "batch":
      case "flip24":
      case "shock":
      case "nail": {
        if (!c) break;
        const party = m.party >= 0 ? m.party : c.winner;
        const news = { contest: id, party };
        if (m.kind === "shock") {
          say("pollster", ["pollster.shock1", "pollster.shock2"], at + 2, news);
          say("nerd", ["nerd.shock"], at + 1, news);
        } else if (m.kind === "flip24") say("nerd", ["nerd.flip"], at + 1, news);
        else if (m.kind === "nail") {
          say("nerd", ["nerd.nail"], at + 1, news);
          if (chance(0.6)) {
            const w = any(["meme", "pundit"]);
            say(w, [`${w}.nail` as PostKey], at + 2, news);
          }
        } else if (m.kind === "mega") say("pundit", ["pundit.mega"], at + 1.5, news);
        else if (m.kind === "landslide" && chance(0.5)) say("nerd", ["nerd.big"], at + 1, news);
        if (chance(0.25)) say("meme", ["meme.call"], at + 1, news);
        if (chance(m.kind === "safe" ? 0.12 : 0.3)) say("abroad", ["abroad.all"], at + 2.5, news);
        sides("loud", party, at, id);
        sides("gloomy", party, at, id);
        sides("staff", party, at, id);
        break;
      }
      case "leadflip":
        if (!c) break;
        say("desk", ["desk.lead"], at, { ...about, card: true });
        for (const a of sided("loud")) if (mine(a) === m.party && chance(0.7)) say(a.id, ["loud.lead"], at + 0.8, about);
        for (const a of sided("staff")) if (mine(a) === m.party && chance(0.4)) say(a.id, ["staff.lead"], at + 1.6, about);
        break;
      case "third":
        say("third", ["third.win"], at + 0.5, about);
        break;
      case "retract": {
        say("desk", ["desk.retract"], at, about);
        const crank = say("crank", ["crank.retract"], at + 1.5, about);
        if (crank) say("nerd", ["reply.crank1"], at + 3, { to: crank.id, contest: id });
        break;
      }
      case "win":
      case "nomajority": {
        const won = m.kind === "win";
        say("desk", [won ? "desk.win" : "desk.none"], at, { party: night.winner });
        for (const a of ACCOUNTS) {
          if (!a.side) continue;
          const happy = won && night.winner === mine(a);
          say(a.id, [`${a.role}.${happy ? "won" : "lost"}` as PostKey], at + 0.8 + rand() * 4, { party: night.winner });
          // what they said on the way gets dug up
          if (!happy && a.role === "loud" && chance(0.8)) {
            const old = posts.find((p) => p.who === a.id && (p.key === "loud.open" || p.key === "loud.lead"));
            const other = ACCOUNT.get(a.side === "left" ? "loudR" : "loudL")!;
            if (old) say(other.id, ["reply.aged"], at + 6, { to: old.id });
          }
        }
        say("meme", ["meme.end"], at + 2);
        say("pundit", ["pundit.end"], at + 3);
        say("pollster", ["pollster.end"], at + 4);
        say("third", ["third.end"], at + 5);
        say("abroad", ["abroad.end"], at + 6);
        say("dog", ["dog.end"], at + 7);
        break;
      }
    }
  }

  // the quiet stretches, until it's decided
  const done = night.winAt ?? NIGHT_END;
  const closest = (t: number) => night.contests.filter((c) => c.major && c.close <= t && (c.callAt === null || c.callAt > t)).sort((a, b) => Math.abs(a.final[left] - a.final[right]) - Math.abs(b.final[left] - b.final[right]) || (a.id < b.id ? -1 : 1));
  const filler: [string, PostKey[]][] = [["nerd", ["nerd.quiet1", "nerd.quiet2"]], ["pundit", ["pundit.quiet1", "pundit.quiet2"]], ["local", ["local.quiet1", "local.quiet2"]], ["meme", ["meme.quiet"]], ["dog", ["dog.one", "dog.two", "dog.three"]], ["crank", ["crank.quiet1", "crank.quiet2"]], ["pollster", ["pollster.quiet"]], ["abroad", ["abroad.quiet"]], ["third", ["third.quiet"]]];
  let turn = Math.floor(rand() * filler.length);
  for (let t = Math.max(first + 4, 20); t < done; t += 5 + rand() * 4) {
    // (nothing names a state whose polls are still open)
    const open = closest(t);
    if (!open.length) continue;
    const c = open[Math.floor(rand() * Math.min(4, open.length))];
    const [who, keys] = filler[turn++ % filler.length];
    const post = say(who, keys, t, { contest: c.id });
    if (post && who === "crank" && chance(0.8)) say(any(["local", "nerd", "pundit"]), ["reply.crank1", "reply.crank2"], t + 1.5, { to: post.id, contest: c.id });
  }

  return posts.sort((a, b) => a.at - b.at || a.id - b.id);
}

/** likes and reposts, growing as the night goes on; loud accounts and big news draw more */
export function reactions(p: Post, t: number): { likes: number; reposts: number } {
  const r = rng((p.id + 1) * 7919 + p.key.length);
  const reach = ACCOUNT.get(p.who)?.role;
  const size = (reach === "desk" ? 4000 : reach === "meme" ? 2500 : reach === "loud" ? 900 : reach === "dog" ? 700 : 300) * (0.4 + r() * 1.6);
  const grown = Math.max(0, 1 - Math.exp(-(t - p.at) / 25));
  return { likes: Math.round(size * grown), reposts: Math.round(size * grown * (0.08 + r() * 0.2)) };
}

/** the places everyone's talking about: the closest still being counted */
export function trending(night: Night, t: number): Contest[] {
  const [left, right] = night.pair;
  return night.contests
    .filter((c) => c.major && c.close <= t && (c.callAt === null || c.callAt > t))
    .sort((a, b) => Math.abs(a.final[left] - a.final[right]) - Math.abs(b.final[left] - b.final[right]))
    .slice(0, 4);
}
