// The Season Lab's share image: the projected field by seed and the title favourite, from `labCard`.
import { ImageResponse } from "next/og";
import type { LabCard, LabCardGame, LabCardSlot } from "@/core";
import { DEEP, INK, LAMP, LINE, MUTED, NUMBERS, READING, frame, imageOptions, logoData, masthead } from "@/app/og";

export { contentType, size } from "@/app/og";
export const alt = "Season Lab: the projected College Football Playoff field";


/**
 * The games by round, each round in the order that sets every game level with the games feeding it: walked from the
 * final, a game's feeders in the order of its sides. Round names in play order.
 */
function columns(games: LabCardGame[]): LabCardGame[][] {
  const byIndex = new Map(games.map((g) => [g.index, g]));
  const rounds = new Map<string, LabCardGame[]>();
  for (const g of games) if (!rounds.has(g.round)) rounds.set(g.round, []);
  const walk = (g: LabCardGame) => {
    rounds.get(g.round)!.push(g);
    for (const f of g.feeders) walk(byIndex.get(f)!);
  };
  walk(games[games.length - 1]);
  return [...rounds.values()];
}

/** A filled-in bracket: a column per round, the pick in amber, then my champion. */
async function bracketImage(card: LabCard, through: string): Promise<ImageResponse> {
  const b = card.bracket!;
  const teams = new Map<number, LabCardSlot>();
  for (const g of b.games) for (const s of [g.a, g.b]) if (s) teams.set(s.teamId, s);
  const winners = new Set(b.games.flatMap((g) => (g.winner !== null ? [g.winner] : [])));
  const [dark, light] = await Promise.all([
    Promise.all([...teams.keys()].map(async (id) => [id, await logoData(id)] as const)).then((x) => new Map(x)),
    Promise.all([...winners].map(async (id) => [id, await logoData(id, false)] as const)).then((x) => new Map(x)),
  ]);
  const cols = columns(b.games);
  // A 24-team bracket has eight games in each of its first two rounds: smaller slots so all sixteen rows fit.
  const z = cols.some((c) => c.length > 4)
    ? { h: 21, pad: "0 7px", gap: 6, seed: 13, seedW: 18, logo: 16, abbr: 16, pair: 1 }
    : { h: 34, pad: "0 10px", gap: 8, seed: 18, seedW: 22, logo: 24, abbr: 22, pair: 4 };
  const slot = (s: LabCardSlot | null, g: LabCardGame) => {
    const on = s !== null && g.winner === s.teamId;
    const off = s !== null && g.winner !== null && !on;
    const src = s && (on ? light.get(s.teamId) : dark.get(s.teamId));
    return (
      <div style={{
        display: "flex", alignItems: "center", gap: z.gap, height: z.h, padding: z.pad, borderRadius: 3,
        background: on ? LAMP : s ? DEEP : "transparent", border: s ? "none" : `1px dashed ${LINE}`, opacity: off ? 0.45 : 1,
      }}>
        {s && <div style={{ display: "flex", width: z.seedW, justifyContent: "center", fontSize: z.seed, fontWeight: 700, color: on ? INK : MUTED }}>{s.seed}</div>}
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain img only */}
        {s && (src ? <img src={src} width={z.logo} height={z.logo} alt="" /> : <div style={{ display: "flex", width: z.logo }} />)}
        {s && <div style={{ display: "flex", fontSize: z.abbr, fontWeight: 700, color: on ? INK : "#FFFFFF", whiteSpace: "nowrap" }}>{s.abbr}</div>}
      </div>
    );
  };
  const champ = b.champion;
  return new ImageResponse(
    (
      <div style={frame}>
        {masthead(`Season Lab · ${through}`)}
        <div style={{ display: "flex", alignItems: "flex-end", gap: 20, marginTop: 14 }}>
          <div style={{ display: "flex", fontSize: 46, fontWeight: 700, color: "#FFFFFF", lineHeight: 1 }}>{card.heading}</div>
          <div style={{ display: "flex", fontSize: 26, color: MUTED, lineHeight: 1, paddingBottom: 3 }}>{b.picked}</div>
        </div>
        <div style={{ display: "flex", flex: 1, gap: 14, marginTop: 14 }}>
          {cols.map((games) => (
            <div key={games[0].round} style={{ display: "flex", flexDirection: "column", flex: 1 }}>
              <div style={{ display: "flex", fontSize: 16, fontWeight: 700, color: MUTED, marginBottom: 6 }}>{games[0].round}</div>
              <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-around", flex: 1 }}>
                {games.map((g) => (
                  <div key={g.index} style={{ display: "flex", flexDirection: "column", gap: z.pair }}>
                    {slot(g.a, g)}
                    {slot(g.b, g)}
                  </div>
                ))}
              </div>
            </div>
          ))}
          <div style={{ display: "flex", flexDirection: "column", flex: 1.15, justifyContent: "center", alignItems: "center", gap: 10, borderLeft: `1px solid ${LINE}`, paddingLeft: 14 }}>
            <div style={{ display: "flex", fontSize: 18, fontWeight: 700, color: MUTED }}>{champ ? "My champion" : "No champion yet"}</div>
            {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain img only */}
            {champ && dark.get(champ.teamId) && <img src={dark.get(champ.teamId)!} width={96} height={96} alt="" />}
            <div style={{ display: "flex", textAlign: "center", fontSize: champ ? 34 : 22, fontWeight: 700, color: champ ? LAMP : "#D8E4DE", lineHeight: 1.1 }}>
              {champ ? champ.name : card.champion}
            </div>
            {champ && <div style={{ display: "flex", fontSize: 20, color: MUTED }}>{`Seed ${champ.seed}`}</div>}
          </div>
        </div>
      </div>
    ),
    await imageOptions(),
  );
}

export async function cardImage(card: LabCard | null, through: string): Promise<ImageResponse> {
  if (card?.bracket) return bracketImage(card, through);
  const field = card?.field ?? [];
  const logos = new Map(await Promise.all(field.map(async (s) => [s.teamId, await logoData(s.teamId)] as const)));
  // Twelve seeds fit two columns of six; a 24-team field takes three columns of eight in smaller rows. The seeds with
  // a first-round bye (the top 4 of 12, the top 8 of 24) are lit.
  const big = field.length > 12;
  const perColumn = big ? 8 : 6;
  const byes = big ? 8 : 4;
  const z = big
    ? { h: 38, gap: 6, pad: "0 10px", seed: 22, seedW: 28, logo: 26, name: 22, tag: 13, inner: 10 }
    : { h: 48, gap: 8, pad: "0 16px", seed: 32, seedW: 36, logo: 36, name: 28, tag: 16, inner: 14 };
  const columns = Array.from({ length: Math.ceil(field.length / perColumn) }, (_, i) => field.slice(i * perColumn, (i + 1) * perColumn));
  const column = (seeds: LabCard["field"]) => (
    <div key={seeds[0]?.seed} style={{ display: "flex", flexDirection: "column", gap: z.gap, flex: 1, minWidth: 0 }}>
      {seeds.map((s) => (
        <div key={s.seed} style={{ display: "flex", alignItems: "center", gap: z.inner, height: z.h, padding: z.pad, background: DEEP, borderRadius: 3 }}>
          <div style={{ display: "flex", width: z.seedW, justifyContent: "center", fontFamily: NUMBERS, fontSize: z.seed, fontWeight: 700, color: s.seed <= byes ? "#FFFFFF" : MUTED }}>{s.seed}</div>
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain img only */}
          {logos.get(s.teamId) ? <img src={logos.get(s.teamId)!} width={z.logo} height={z.logo} alt="" /> : <div style={{ display: "flex", width: z.logo, flexShrink: 0 }} />}
          <div style={{ display: "block", flex: 1, minWidth: 0, fontSize: z.name, fontWeight: 700, color: "#FFFFFF", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.name}</div>
          {s.tag && <div style={{ display: "flex", flexShrink: 0, padding: "2px 6px", border: `1px solid ${MUTED}`, borderRadius: 2, fontSize: z.tag, fontWeight: 700, color: MUTED, whiteSpace: "nowrap" }}>{s.tag}</div>}
        </div>
      ))}
    </div>
  );
  return new ImageResponse(
    (
      <div style={frame}>
        {masthead(`Season Lab · ${through}`)}
        <div style={{ display: "flex", alignItems: "flex-end", gap: 20, marginTop: 30 }}>
          <div style={{ display: "flex", fontSize: 46, fontWeight: 700, color: "#FFFFFF", lineHeight: 1 }}>{card?.heading ?? "Season Lab"}</div>
          {card && <div style={{ display: "flex", fontSize: 26, color: MUTED, lineHeight: 1, paddingBottom: 3 }}>{card.picks}</div>}
        </div>
        {!card && (
          <div style={{ display: "flex", flex: 1, fontFamily: READING, fontSize: 32, color: "#D8E4DE", marginTop: 12 }}>
            Pick any game left and watch the playoff field, bracket and ranking follow.
          </div>
        )}
        <div style={{ display: card ? "flex" : "none", gap: big ? 16 : 24, marginTop: big ? 20 : 30, flex: 1 }}>
          {columns.map(column)}
        </div>
        {card && (
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 14 }}>
            <div style={{ display: "flex", borderRadius: 3, background: LAMP, color: INK, fontSize: 28, fontWeight: 700, padding: "8px 22px" }}>
              {card.champion}
            </div>
            <div style={{ display: "flex", fontFamily: READING, fontSize: 22, color: MUTED }}>Our model, not the committee.</div>
          </div>
        )}
      </div>
    ),
    await imageOptions(),
  );
}
