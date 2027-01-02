# Design guide

How Mathematically Alive looks and behaves, written from what ships in `src/app`. Follow it when you build or change
UI. When this guide and the code disagree, the code is the source of truth: fix whichever is wrong in the same change.

The design is **the vitals monitor**: a near-black header with a faint mint grid and a mint lamp, over light
green-gray grounds with light cards; one emerald marks what's picked or yours. Product context is in `PRODUCT.md`.

**See it:** [`docs/style-guide.html`](style-guide.html) is the visual companion to this guide. Open it in a browser.
Update both in the same change when the design moves.

The site is **light-only for now**. Every color is a token, and the board tokens are already set twice (page and
header), so a dark theme can be added later by setting them a third time.

## Contents

1. [Principles](#principles)
2. [Color](#color)
3. [Type](#type)
4. [Numbers and wording](#numbers-and-wording)
5. [Surfaces, shape and depth](#surfaces-shape-and-depth)
6. [Components](#components)
7. [Layout](#layout)
8. [Motion](#motion)
9. [Accessibility](#accessibility)
10. [The mark](#the-mark)
11. [Do and don't](#do-and-dont)
12. [Known drift](#known-drift)

## Principles

- **Two surfaces.** The *header* (`.board-dots`, near-black) carries the site bar, the team or Lab identity, the odds
  tiles and the pinned team. The *page* (light `ground`, `paper` panes, near-white cards) carries game boards, races,
  lists and reading.
- **One meaning per color.** Emerald (`lamp`) is a pick, a lit Reset, and your team (its row, its odds). Green
  (`root`) is only a gain: the +N next to a number, a ▲ move, Clinched. Red (`drop`) is a loss. Ranks, seeds, bid
  tags, cut lines, carets and "All N ▾" links stay neutral ink.
- **Color the change, not the number.** A percentage stays ink (or bright on the header); only its +N or −N delta is
  green or red.
- **A pick fills emerald.** A pressed result fills the whole button with `lamp` and light `plate-ink` text; its team
  logo switches to the dark-ground version.
- **Names never take two lines.** A row whose name, record and tag would wrap shows the team's abbreviation instead
  (measured, not guessed: `FitName` in the Lab and team races).
- **The core writes the words.** Every odds string and path sentence a user sees comes from `@/core`. The app lays it
  out.

## Color

All colors are Tailwind v4 tokens in the `@theme` block of `src/app/globals.css`. Use the token (`bg-board-deep`,
`text-lamp`), never a hex value in a component. The `board-*`, `btn*`, `me`, `lamp*`, `plate*`, `root` and `drop`
tokens are **set again inside `.board-dots`**, so one class reads right on the page and in the header: `bg-btn` is a
pale green button on the page and a faint white wash on the header.

### Board tokens (cards on the page / the header)

| Token | Page | Header | Use |
| --- | --- | --- | --- |
| `board` | `#F2F7F4` | `#131C19` | Header ground (with the mint grid); game-slate cards in the Lab. |
| `board-deep` | `#FAFDFB` | `#0B1210` | Cards: week-by-week, help, races, the field, the bracket, menus; the pin strip and team sheet on the header. |
| `board-deeper` | `#E2ECE6` | `#1B2723` | Bar tracks. |
| `board-line` | `#C4D4CA` | `#314A41` | Card borders, row dividers, button borders. |
| `board-bright` | `#0E1A15` | `#F4F8F6` | Primary text and lead numbers (team names, odds). Use it instead of `white`. |
| `board-text` | `#23332C` | `#D8E4DE` | Body text on a card. |
| `board-muted` | `#465B51` | `#9DB5AA` | Labels, dates, column headings, teams that are out, ranks, records. |
| `btn` / `btn-hover` | `#ECF4EF` / `#E0ECE5` | white 5% / 9% | A button, game side or tile at rest, and hovered. |
| `me` | `#DCF1E6` | mint 12% | Your team's row (with a 3px `lamp` left edge). |

### Lamp, plate and the odds colors

| Token | Page | Header | Use |
| --- | --- | --- | --- |
| `lamp` | `#076E4D` | `#2EDBA0` | Emerald on the page, the logo's mint on the header. A pick (fill), your team (edge, name, odds), a selected phone tab's underline, the focus ring, text selection. |
| `lamp-ink` | `#076E4D` | `#2EDBA0` | The lamp as text (notes like "title pick cleared"). |
| `emerald` / `emerald-hover` | `#076E4D` / `#055A3E` | same | Reset when it has something to reset, on either surface. |
| `plate` | `#12241D` | `#F2F6F3` | The cream plate on the header: the current nav item, Share. |
| `plate-ink` | `#FAFDFB` | `#091410` | Text on `plate` and on `lamp`. |
| `root` | `#0B7D57` | `#2EDBA0` | A gain in odds: "+5", "▲3". |
| `drop` | `#BD242A` | `#FF8378` | A loss in odds: "−2", "▼1". |

### The ground

| Token | Hex | Use |
| --- | --- | --- |
| `ground` | `#E8EFEA` | Page background (set on `body`), the Lab's right pane. |
| `paper` | `#F2F7F4` | Rails and side panes: the team page's summary column, the Lab's left pane. |
| `rule` | `#C4D4CA` | Borders and dividers on the ground; inputs and selects. |
| `ink` | `#0E1A15` | Text on the ground. |
| `ink-soft` | `#2A3C34` | Sub-heading lines, group labels. |
| `ink-muted` | `#465B51` | Footnotes, notes, empty states, placeholders. |
| `hurt` | `#BD242A` | Errors on the ground ("Couldn't update"), a best-shot step a pick has broken. |
| `help` | `#0B7D57` | Defined; not used by the current UI. |

`navy`, `turf`, `turf-ink`, `marker`, `marker-text`, `mist`, `teal` and `teal-ink` are **legacy aliases**, remapped onto
this palette so old class names still render. Don't use them in new code.

## Type

Three families, loaded in `src/app/layout.tsx` with `next/font/google`:

- **Sofia Sans Semi Condensed** 500–800 (`--font-sofia`, Tailwind `font-display`). Lettering: headings, team names,
  labels, buttons, tabs. Mixed case, with one exception: the page titles (`h1`), the team page's big team name and
  the bracket champion's name are uppercase.
- **DM Sans** (`--font-dm-sans`, Tailwind `font-sans`, the `body` default). Reading: notes, footnotes, chances, records.
- **JetBrains Mono** 500, 700 (`--font-jetbrains`, Tailwind `font-mono`). Numbers: odds, seeds, records on a card.

`body` sets `font-variant-numeric: tabular-nums`, so digits line up in columns everywhere.

Two classes in `globals.css` carry the display faces:

- **`.cond`**: Sofia Sans Semi Condensed, `letter-spacing: 0.01em`, mixed case. `h1.cond` and `h2.cond` track in to
  −0.015em and balance their lines. The class is unlayered, so it wins over a stray `tracking-*` utility: don't add one.
- **`.plate`**: JetBrains Mono 700, tabular, −0.015em, `line-height: 1`. A number.

Sizes come from one ladder: 12, 14, 16, 19, 22, 26, 32, 40px (with 13, 15 and 17px for in-card text one step under
its neighbor outside a card).

### Scale in use

| Role | Classes |
| --- | --- |
| Team name in the header (picker), 768px up | `cond text-[32px] lg:text-[40px] font-extrabold`; names over 18 letters stay 32px. It wraps and is never truncated. The record sits under it, `font-sans text-[13px]` in `board-muted`. |
| Odds tiles (team page header) | lead `plate text-[28px]`, one screen `text-[40px]`; others `text-[22px]` / `text-[32px]`. Labels `cond text-xs font-semibold`, the lead one `board-bright`. |
| Playoff road (under the tiles) | labels `cond text-xs` in `board-muted`, numbers `plate text-[15px]` in `board-text` |
| Name line (team page, phones and short screens) | name `cond text-xl` (15px over 12 letters, up to two lines), the record under it at 11.5px in `board-muted` |
| Section heading on the ground (`Heading`) | `cond text-2xl font-extrabold` |
| Lab pane heading (`PaneHeading`) | `cond text-[26px] font-extrabold` |
| Lab week heading | `cond text-[22px] font-extrabold`, 48px above with a top rule after the first |
| Rail heading (`RailHeading`) | `cond text-lg font-extrabold` |
| Odds on a result button | `plate text-[26px]` first number, `text-lg` second; one size down when `small` |
| Board column headings, labels under numbers | `cond text-xs font-semibold text-board-muted` |
| A rank before a name | `0.8em`, semibold, muted |
| Body on the ground | DM Sans, default size; notes `text-[13px]`, footnotes `text-xs` |

## Numbers and wording

All user-facing odds and path wording comes from `src/core` (public API `src/core/index.ts`), so black-box tests can
check it. The app never formats a probability or writes a path sentence itself. If you need new wording, add it to the
core with a black-box test, then display it.

Formatters to reach for:

| Function | What it shows |
| --- | --- |
| `formatSideOdds(p, status)` | Any odds on the board. One decimal under 1% (`"0.4%"`), whole percents otherwise. A live team never shows a flat 0% or 100%: `"<0.1%"` and `">99%"`. A team that's out can show `0%`. The Lab's text fields (`fieldTexts`, `titleGameText`, `championText`) are built from it. |
| `formatTitleOdds(p, status)` | Title-game odds: `"In"` once clinched, `"Out"` once eliminated (both proven), else `formatSideOdds`. |
| `formatFine(p)` | The same one-decimal precision, without a status. |
| `formatOdds(p)` | Whole percents only (`"<1%"`, `">99%"`), for the team list and older views. |
| `formatPlayoff`, `formatChampion`, `formatRecord`, `playoffDetail`, `oddsLabels` | The header's numbers, the record in the picker, and labels. |
| `shownChange(before, after)` | How far odds moved, **in points of the odds as shown** (`">99%"` counts as 99, `"<0.1%"` as 0.1), so the move matches the two numbers on screen: `"+4"`, `"−0.3"`, or `null` when they read the same. Uses a real minus sign (`−`). |
| `labOddsChange(before, after)` | The same move with its unit, for where the move stands alone (the Lab's pin strip and dock): `"+4 pts"`, `"+1 pt"`. |
| `winsLabel(name, abbreviation)` | A result button's label as `{ full, short }`: `"Florida International wins"` and `"FIU wins"`. The button picks one by width. |
| `titleGameOutLine(conference, outlook)` | Once the title game is proven Out: `"Out of the Big Ten title game. Playoff odds only."`; `null` while the team can still play in it. |
| `conferenceShort(c)`, `conferenceName(c)` | The short form (`"SBC"`) and the full name. |

Rules that follow from this:

- "In" and "Out" (and a flat 100% or 0%) appear only when the core has proven them. Never round your way there. Every
  live team reads `"<0.1%"` or `">99%"` on every page, the Lab's field and races and the team sheet included.
- An odds move is green (`root`) or red (`drop`) wherever it shows, the Lab's pin strip and dock too. Beside a number
  inside a result button it is a bare `+1`; where it stands alone it carries its unit, `+1 pt`.
- Conference names: the short form on board labels and tags ("Win SBC"), the full name in headings and sentences. One
  conference order everywhere, `CONFERENCE_ORDER` in `src/app/explorer/conference.tsx`: ACC, Big Ten, SEC, Big 12,
  American, Pac 12, MW, SBC, MAC, CUSA, Independents.
- Footnotes end with "Data through <date>." so the date is reachable on phones, where the site bar hides it.
- An odds change is a difference of the two numbers shown, never of the raw probabilities.
- The playoff estimate is the site's own model, not the committee. Label it: the team page marks Playoff with `*` and a
  footnote; the Lab's note reads "Our model, not the committee." There is no "Beta" tag anywhere.
- Terms: "In", "Out", "Must win [conference]", "Non-con", "likeliest way in", "help from elsewhere" (`PRODUCT.md`).

## Surfaces, shape and depth

- **Radii are soft and few.** `rounded-[10px]` for cards, boards and tiles; `rounded-[7px]` for buttons, inputs, game
  sides and segment options; `rounded-[9px]` for a segmented track; `rounded-[4px]` for tags. `rounded-full` only for
  the loading pill and list bullets.
- **Cards are flat with a hairline.** A card is `rounded-[10px] border border-board-line bg-board-deep`, no shadow.
  Rows inside are divided by `border-board-line` hairlines.
- **Shadows are for things that float**: the team sheet and search results, the phone dock, the Simulate menu, and the
  chosen option of a segmented control (a 1px lift). Nothing else at rest has a shadow.
- **Edges for emphasis.** Your team's row gets `bg-me` and an inset left bar, `shadow-[inset_3px_0_0_var(--color-lamp)]`;
  the best record tile gets an inset top bar. The pinned team's games in the Lab's slate get a 2px `ink` outline.
- **The header** is `.board-dots`: `#131C19` with a faint 18px mint grid, the dark board tokens set inside it. Sticky on
  phones, static from `md` (team page) or `lg` (Lab).

## Components

Shared building blocks live in `src/app/explorer/Board.tsx` and are reused by the Lab.

### Team logos and names

- `TeamLogo` and share images use `teamLogoSrc` for the same mark across surfaces. Use the light version on cards
  and mint share-image picks, and the dark version on headers and emerald picks. CFBD supplies the default pair.
  South Florida, Hawaiʻi and Texas State always use CFBD standard. See [local artwork sources](team-logo-sources.md)
  for approved alternatives. No added background, shadow, glow or halo. Logos are decorative (`alt=""`).
- `TeamName({ id, name, dark, abbreviate })` is logo (`gap-1`), then this week's committee rank (`#16`, from `RanksContext`, smaller and
  dimmer), then the name, truncating. Use it wherever the page names a team.

#### Team names

Full name or abbreviation depends on where the name sits. A name never ends in an ellipsis where an abbreviation can
stand in, except in race rows.

| Where | Rule |
| --- | --- |
| Team page header | Always the full name. It steps down in size and wraps; never an ellipsis. |
| Pick buttons in the Lab (`TeamButton`) | Full name when the button is about 200px or wider (the switch is at 220px), else the abbreviation, by container query. |
| Result buttons on the team page | Labels use the abbreviation ("FIU wins") below 280px (`winsLabel`). |
| Race rows in the rail | Measure the name with its rank after reserving logo and odds space. Use the abbreviation only when needed. |
| Dock | Always the abbreviation. |
| Lab bracket | Each slot and the champion use `FitName`: full name when it fits, else the abbreviation. An undecided slot always shows two abbreviations ("WAKE / FLA"), full names on hover. |
| Headings and sentences | Always the full name. |

### Result buttons (the pick)

`Outcome` (team page) and `TeamButton` (Lab) are the core interaction. Both:

- are real `<button type="button">` elements with `aria-pressed={picked}` and a `title` that says what a tap does
  ("Lock: …", "Picked. Tap again to clear.");
- rest as `border-board-line bg-btn`, hover to `border-board-muted bg-btn-hover`;
- fill when picked: `border-lamp bg-lamp text-plate-ink`, every child switching to `plate-ink`;
- are at least 44px tall below `lg` (`min-h-11`);
- use `.press` for the short color transition and a 0.97 scale on press.

`Outcome` shows the result's label (`cond`), its chance (DM Sans, `text-xs`), then one or two lit numbers, each with
a `cond` label under it. A number may carry an odds change, `plate text-[13px]`: `text-root` when it starts with `+`,
`text-drop` otherwise. Once the title game is proven Out, the buttons show only the Playoff number under the
`titleGameOutLine` sentence, and record tiles that all read the same fold into one "Any finish: <value> playoff" block
(from the core's board). On a phone's two columns, an odd last record tile spans the row, so no empty cell shows. Once the title game is proven In or Out, every title-game number on the page reads the same as the header. In the Lab, a picked `TeamButton` swaps its odds for `PickMark` (a heavy square-ended check,
`role="img" aria-label="Picked"`), and the beaten side fades to `opacity-40` (no strike-through: the fade and the emerald winner say it). A big game in the "All weeks" view gets a 2px `board-muted` border.

### Week-by-week and help cards

Hide empty schedules. Show the tap instruction only when a result is selectable.

`WeekRow`: date (`cond text-xs text-board-muted`), game (`cond text-lg font-bold text-board-bright`), an optional tag, then a
`Pair` of results: stacked on phones, two columns from `sm`, game and results side by side from `lg`
(`lg:grid-cols-[13rem_minmax(0,1fr)]`). A finished game shows "Won 31-17" in `board-bright` or "Lost …" in `board-muted`.

Tags on a row:

- `Non-con`: a solid 1px `board-muted` outline, `cond text-[11px]`.
- **Unlisted** (a game the league announced that the schedule data lacks): the same tag with a **dashed** outline, the explanation in its `title` and
  in an `sr-only` span.

`HelpElsewhere` groups games by the team to root against, one board per team, heading "Root against [team]".

### Races

- `PlayoffRaceCard` / `RaceBlock`: "Seed" and "Playoff" headings from the core (`race.columns`), then rows of seed,
  current rank and team, and playoff odds ("In"/"Out" once the field is announced). Three numbers a row, no more: the
  line under the title says what they are. With picks made, each seed they moved gets its change before the odds (`▲2` in
  `root`, `▼1` in `drop`, "New"; `raceMoves`); `#` stays the current ranking, as everywhere on the page. Rows are
  styled like the CFP seeds (34px rows, 17px names, 15px odds, a `board-line` card border). The bid tag
  stays under the seed, as the rail is too narrow for it beside the name. The last block ends in a foot bar (`FOOT_BAR`)
  linking to the Lab; an arrow on a bar leaves the page, a chevron opens in place. Lines between rows are dashed: `bye` and `bid` lines in `board-line` with a `board-muted` label, the
  **cut** line in `board-muted` with a `board-text` label (lines stay neutral). `⋯` marks a gap, "Next in line"
  introduces the teams out (dimmed to `board-muted`). The page's team is lit: `bg-me`, a `lamp` bar on the left, name
  and odds in `lamp`. A row under the line gets the
  faint wash and a `board-line` bar. A Group of Six page shows its **Group of Six block first** (its race for the bid),
  then the at-large field, each block with its own title.
- `ConferenceRace` (`teamRace` in the core): the Lab's race rows, with one odds column. The four best odds still alive or
  sure of it, plus the page's team (lit, even when out; its "Out" stays neutral); a `FoldBar` opens the rest, teams out
  below it in `board-muted`, best record first. A page's team that is out sits above the bar only while folded ("16 more
  out"); open, it moves to its place among the teams out ("17 out"), still lit, as the top 25 does with a pinned team.
- Lab `Races`: one table per conference (`labRace`), the conference name and column labels on its first line, then
  rows styled like the CFP seeds (34px, no lines between, 17px names, 15px odds): logo, rank, name and conference
  record (`FitName`), odds. No place number: it would read as the standings. The line under the pane's title says
  records are conference games, since the seeds show overall ones. Before a tap: the four best odds, plus
  the pinned team (lit, even when out; its "Out" stays neutral) and the picked winner. A `FoldBar` bar names what the tap
  adds ("3 more alive, 8 out"); open, it heads the teams proven out. Rows look the same in both states: a tap only adds.

### Best shot

`BestShotCard`: the core's headline, then a table (`role="table"`, `row`, `columnheader`, `cell` on a CSS grid) of
steps. Each step's number sits in a small square: `board-muted` fill while open, `lamp` once your picks complete it (and
for the final step), a red `hurt` ring when a pick goes against it. Gains under each number use `text-root`. The fill
button is solid `lamp`; once filled it turns to a `lamp` outline, "Undo this path".

### Buttons

| Kind | Look |
| --- | --- |
| Board action (Undo, Reset, Share) | One suite, in that order, on the team page and in the Lab. One size everywhere, `BOARD_ACTION` in `src/app/BoardButton.tsx`: `cond` 16px bold, `h-11` (`lg:h-9`), `px-3.5`, `min-w-24`, `rounded-[7px]`, 1px border, never wrapping. Filled `bg-btn border-board-line text-board-bright`, hover `bg-btn-hover`. Undo and Reset carry an icon; below `sm` they are 44px icon squares with the label kept for screen readers (Share too). Undo steps back through the last 50 changes (a Reset included). |
| Lab link on the team header | Text, not a button: "Open picks in Lab →", `cond` 15px bold `board-text`, hover `board-bright`, and "· 2 picks" in small `board-muted` sans when there are picks. |
| Share on the board | The cream plate: `bg-plate text-plate-ink`, hover `brightness-105`. With no picks it dims to `opacity-55` but stays pressable. |
| Reset with picks to clear | Lit: `bg-emerald` with light text, hover `emerald-hover` (`resetLook`), on either surface. Without: `bg-btn text-board-muted opacity-50`, disabled. |
| Button or select on the ground | `rounded-[7px] border border-rule bg-board-deep text-ink`, hover `bg-btn-hover` (Simulate, the conference select). Dropdowns use `.select`: `appearance: none` and one shared chevron at the right, `padding-right: 34px`. |
| Segmented control | `.seg` (in `globals.css`): a tinted track (`ink` 13% into `ground`), 3px padding; options in `ink` 70%; the chosen one (`aria-pressed` or `aria-selected`) a `board-deep` chip with an `ink` 22% border and a 1px shadow. The Lab's pane switches and week tabs use it. |
| Site nav | The same idea on the header: a `bg-btn` track with a `board-line` border; the current item the cream plate. |
| Icon button | A visible 32px+ hit area and an `aria-label` ("Remove …", "Unpin …", "Find a team"). |

Arrows that lead elsewhere ("Try it in the Lab →") are `aria-hidden` and take the text's color.

### Odds tiles and playoff road (team page header)

The header's main numbers are a row of tiles (`OddsBand` in `Explorer.tsx`): each `rounded-[10px] border
border-board-line bg-btn`, label over number. The lead tile (Playoff) is wider (`1.45fr` against `1fr` for the rest),
its label `board-bright` and its number a step larger; the others' labels are `board-muted`. A conference team has
three (Playoff, title game, win the conference), an independent one. Phones use the labels' short forms ("Title game").

The playoff's second tier, first-round bye and national title (`playoffDetail`, or seed and national title once the field
is announced), is a thin **playoff road** row under the tiles (`PlayoffRoad`): a `board-muted` "Playoff road" label,
then each pair as a small `cond` label and a small number in `board-text`. It is never prose, and never in a tile. No
row when there's no detail.

### Site bar and search

`SiteBar` (`src/app/SiteBar.tsx`) is the same on every page: the mark (with the name from `lg`), the nav, team search,
"Through Oct 31" (from `md`, with the as-of time in its `title`), and last the maker's lm
signature (`LmMark`, `src/app/LmMark.tsx`): a 30px `board-muted` stroke in a 44px-tall link behind a `board-line`
divider that lights `lamp` (the header's mint) and redraws itself on hover or focus (skipped under reduced motion), linking to
lukemcmeans.com in a new tab. Nav items and the date never wrap. Nav items
keep a 28px look; below `lg` an extended hit area makes them 44px. The not-found page has the bar too. The nav is a segmented track; the current item is a `span` on the cream plate with
`aria-current="page"`; the others are links in `board-muted` that light to `board-bright` on hover.

Team search is a combobox: `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, a
`role="listbox"` of `role="option"` rows; arrow keys move, Enter opens, Escape clears. On phones it starts as a 32px
search button and opens across the bar. The field's **rounded box shows the focus ring**, not the input:
`focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-lamp focus-within:border-board-muted` on the
wrapper and `outline-none` on the input. The team sheet's search and the Lab's "Find a team" field use the same
pattern (on the ground, the border goes to `ink-muted`).

### Team picker and sheet

The header's team name is a button styled like a select (name in a field, chevron in its own cell) with
`aria-expanded` and `aria-controls="team-sheet"`. The sheet floats under it (`animate-pop`), closes on Escape or a tap
outside, and returns focus to the picker. Inside, `TeamList` (`src/app/explorer/Panels.tsx`): one row with the conference
switcher (a native `<select>` laid invisibly over the short name and a muted chevron, styled as a field like the
search, so phones get the OS picker; its first choice, "All teams", lists every team, and a search spans every conference too)
and the search. With all teams listed only the Playoff column shows: title-game odds don't compare across conferences. Under it the column
labels, each a sort button: Team (A–Z) on the left, Playoff and Title game on the right (the active one in `board-bright` with a
stemmed down arrow, not the dropdown's chevron; playoff is the default, ties fall to the other odds column, then the name). Then rows of
logo, name, record and odds. The current team's row is `bg-me` with the `lamp` left bar and `aria-current="page"`.

### Your picks (rail)

`YourPicks` (`src/app/explorer/Board.tsx`): picks grouped under their game's kickoff date, Eastern (a `.cond` muted label), each a
full-width row as wide as the race cards (`rounded-[7px] border border-rule bg-board-deep`, DM Sans 13px): winner's logo,
committee rank (muted) and abbreviation, "over", the same for the loser (the name when a team has none, as FCS teams), and a × at the
right. A title-game pick reads "[logo] ALA wins SEC". No buttons under it: Share, Reset and the Lab are in the header.

### Intro, colophon and How it works

- The home page (`/`) opens on the team with the best title-game odds, with one `text-[15px] text-ink-soft` line over
  "What it takes" saying the tagline, why that team is up first, and how to switch. Team pages have no intro line.
- `Colophon` (`src/app/Colophon.tsx`) closes the last column of every page: the team page's rail (under the playoff
  footnote), the Lab's races pane and the How it works page. `text-xs text-ink-muted`: "How it works", the
  CollegeFootballData credit and "Not affiliated with the College Football Playoff or the NCAA.", links underlined in
  `ink-muted` at half strength. On How it works it leaves out its own link.
- How it works (`/about`): the site bar with nothing lit, then one reading column (`max-w-xl`, about 75 characters a line) on the ground: a `cond`
  4xl title, a 17px lead, and sections with `cond` 2xl headings over 15px DM Sans paragraphs.

### Share images

Every share image is drawn by `ImageResponse` in the site's fonts, mixed case: Sofia Sans Semi Condensed (600 to 800) for lettering, DM Sans for reading lines (the record, the data date, footnotes) and JetBrains Mono for a team card's big odds, loaded from static `.woff` files in `src/app/fonts` (`imageOptions` in `src/app/og.tsx`, which also holds the colours, mark, logos and top line). Every card sits on the header's near-black with its mint grid, drawn as a repeating 18px SVG tile at 8% (a touch stronger than the site's, since cards are mostly seen scaled down); the lamp on a card is the header's mint. They are the site card (`src/app/opengraph-image.tsx`: the mark, the name, the tagline in mint), each team's (`src/app/team/card.tsx`: the team's logo, its live rank in cream and name, its record, then the header's odds as three dark tiles, a tile lit with a mint top rule only when it reads In; an independent's single Playoff* tile keeps a third of the width with "Independent: no conference title game, so playoff odds only." beside it; then a cream "Every path to the playoff" plate, like the site's Share, and "*Our model, not the committee."), and `src/app/lab/card.tsx` (the Lab's share image: the same near-black ground and mint grid, the mint mark, seeds
  as board rows with team logos, two columns of six for 12 teams or three columns of eight for 24, the bye seeds (1 to 4 of 12, 1 to 8 of 24) in white and the rest muted, an outlined "SEC champ" tag on each projected conference champion and "G6 bid" on the Group of Six bid, the title favorite on a mint plate, the one lit thing, with "Our model, not the committee." beside it; or, for a link with a filled-in bracket, "My playoff bracket": a column per round, each game level with the games feeding it, the pick filled mint with the light logo and the beaten side faded, then "My champion" with its logo, name in mint and seed; a 24-team bracket draws smaller slots, 21px, so its two eight-game rounds fit).

The iPhone icon (`src/app/apple-icon.tsx`) is the mint ball with a near-black pulse on the header's near-black.

### Status and loading

- A what-if in flight dims the main column (`opacity-80`) and sets `aria-busy`; a `role="status"` line says
  "Updating…", or "Couldn't update. Showing the last result." in `hurt`.
- Opening another team covers the column with a white veil and a "Loading [team]…" pill (`role="status"`).
- On phones the Lab header's field-change row is a fixed 28px, one line, so the header never changes height; the full
  block shows from `md`. Opened from a link with picks, it reads "N picks loaded." (from the core).
- The Lab header's "Field change" block is `aria-live="polite"`: the core's `LabChanges.lines` as up to two short
  lines, a small label (`In`/`Up` in `root`, `Out`/`Down` in `drop`) then the teams in white, each new seed small in
  `board-muted` before the name, up to four a line then "+N". It never grows the header. A note shows in `lamp` instead; a headline with no lines shows in `board-bright`.
- The Lab's seeds list puts the seeds with a first-round bye under a "Byes" label, then a `board-line` rule and "First
  round" over the rest: seeds 1 to 4 of 12, 1 to 8 of 24 (from 2027). Seeds are neutral; only your team's row is lit.
  Rows are 34px. Each holds seed, logo, rank, name, record and, for a projected champion, a bid tag (`rounded-[4px]`
  outline, muted) right after the record; then "Chance in". A name that would wrap the row shows the abbreviation
  instead (`FitName`, a `ResizeObserver` plus a refit when the fonts load). The Top 25 shows no bid tags.
- The Lab's bracket is a column per round, each game level with the games feeding it (a first-round game beside the
  second-round game, or the 12-team quarterfinal, its winner plays in). A 24-team bracket's five rounds take short
  headings ("Round 1", "Round 2", "Quarters", "Semis", "Final"; the full name on hover); a four-round bracket's last column
  reads "National / Championship" on two lines. The bracket is the right pane's Playoff view. Its labels adapt inside each slot. The
  panes keep the same widths for both views (the left pane 380px), and switching views never shifts the layout. It
  scrolls inside its own box if it must; columns are at least 5.25rem, so a four-letter abbreviation never truncates.
  Its actions sit in the heading row, right of "Bracket", like Simulate beside "Games left": Simulate, Reset (emerald
  while the bracket has picks, disabled without) and Share bracket (`ShareButton`, the Lab link). Each game is one card
  (`rounded-[8px]`, `board-line` border) holding its two slots, split by a 1px `board-line` rule; a picked slot's edge
  turns `lamp` with its fill. Gaps are 21px both ways, and 21px down to the champion plate.
  Slots are 30px on desktop, 44px on phones, joined by lines: 1px SVG elbows (the card border's width and color), measured
  from the laid-out games, from each game's middle across half the gap and up or down to the middle of the game it
  feeds; `board-line`, and `lamp` once that game is picked. Below the final, the champion gets a dark
  header plate (`board-dots`, `rounded-[10px]`): a 44px logo, the name in caps (26px, 22px on phones), "Your champion"
  in `lamp`, then "Seed 1" in `board-muted`.
- The Lab's seeds and top 25 show each team's record (picks counted, a picked title game too) small in `board-muted`
  after the name. Rank tags are the current ranking only; the Lab shows no projected-seed tags beside names.
- The Lab's top 25 opens to every FBS team with a `FoldBar` under #25, the same bar the races use: full width,
  `btn` fill, `board-line` edges, a 15px `cond` label in `board-muted` on the left and a chevron on the right that turns
  when open; 44px on phones, 36px on desktop. It closes the card when it comes last. "All 138 (projection)" closed and
  "Top 25" open (labels from the core's `allLabel`/`topLabel`). "Projection" flags that places past 25 come from our committee stand-in. Open, a second
  toggle ends the list (named `backLabel`, "Back to top 25", for screen readers); it folds the list, focuses the
  first toggle and scrolls it into view. Both carry `aria-expanded`. The "Unranked" tag shows only inside the top 25. A pinned team ranked below the folded list shows under #25 behind a dashed rule with its place and a "Pinned" tag, as the seeds view shows it under the bubble; opening the whole ranking drops that row.

## Layout

Phone first: most use is on a phone around Saturdays. Three shapes matter.

### Phone (about 375px)

- Team page: one column. A sticky block stays: the 52px name line (the picker: name with the record under it; then
  Undo, Reset and Share, all three 44px icon squares below `sm`) over the odds band. Under it, scrolling away: the
  playoff road, then the "Open picks in Lab →" link. The rail follows the main column under a `rule` border.
- Lab: a Seeds / Top 25 / Races / Season / Playoff tab strip (`role="tablist"`) under the header; one pane and view at
  a time. A pinned team docks at the bottom as a dark ticket in thumb reach (`fixed`, above
  `env(safe-area-inset-bottom)`), opening upward, and flashes (`.bump`) when its odds change. Game rows show team abbreviations instead of full names.
- Site bar: search collapses to a button; the "Through" date and the site name hide.
- Every control is at least 44px (`min-h-11`, `h-11`) below `lg` (1024px), tablets included, not just phones; compact
  sizes (28 to 40px) start at `lg`.
- Content must fit 375px with no horizontal page scroll. Wide content scrolls inside its own box (the bracket, the
  week tabs).

### Desktop (`tall:md` for the team page, `lg:tall` for the Lab)

One screen needs width **and** 640px of height (the `tall:` variant, `min-height: 640px`, in `globals.css`). The team
page needs 768px wide, the Lab 1024px.

- The page is exactly one screen tall (`h-dvh overflow-hidden`); the header is static and **each column scrolls on its
  own** (`overflow-y-auto` with `.scroll-thin`).
- Team page: main column plus a 300px `paper` rail (`md:grid-cols-[minmax(0,1fr)_300px]`). The header is three rows:
  the identity row (the picker with the record under the name; at the row's end Undo, Reset, Share with the Lab link
  under them, right-aligned), the odds tiles, and the playoff road. No status tags: the tiles say it.
- Lab: two panes. Left (380px, `paper`): a CFP Seeds / Top 25 / Races switch over the field, the ranking or the
  conference races. Right (flexible, on the ground): a Regular season / Playoff switch; Regular season is "Games left"
  with Simulate (Favorites win, One possible season; disabled when no game is left), a conference select, Find a team,
  and week tabs (Big games, All weeks, each week, Title games, the pinned team's games). The "Season Lab" title shows
  from `lg`. Under the header, a pin strip: the pinned team's odds with the change in `root` or `drop`, its path, "Pin
  another" and an × at the far right; with no team pinned, "No team pinned. Pin one to follow its odds as you pick."
  and "Pin a team" (a native select of every team with a page).

### Short desktop and tablets

Below those sizes, or on a screen under 640px tall (a laptop window around 1280×600), the page scrolls as one. The team
page's name line (with Undo, Reset, Share, labelled from `sm`) and odds band are the only sticky part; the Lab's header is sticky. The Lab's pane tabs are the header's last
row: text tabs, `cond` 15px bold, 44px tall, `board-muted`, the selected one `board-bright` with a 3px `lamp`
underline. They show whenever the two panes aren't side by side.

Keep the header compact; don't add rows to it. On a tall screen the fixed header leaves the columns what's left, and
they scroll inside.

## Motion

Short, eased, never bouncy. Defined in `globals.css`:

- `.plate-hang`: a lit number flips once (180ms, two steps) when it changes. Use `Lit` (`src/app/Lit.tsx`), which flips
  on a change only, never when the number first appears (page load, a tab or view switch, a new team), so new content
  rises in without every digit also flipping. Every changing number uses it: the team header's band and playoff road,
  result buttons, record tiles, the Lab's picks count, field, top 25 and races.
- `.bump`: a 900ms `lamp` glow that fades into the board, for the phone dock when odds move.
- `animate-pop` (160ms) for floating panels (the team sheet) and the pick mark. `animate-rise` (220ms, content rising
  4px as it fades in) for new content: the Lab's panes as a phone tab shows them, a Field view switch, the games list
  when its filter changes, the field-change headline and opened standings. Use `motion-safe:`.
- The Lab's field, at-large and Group of Six bubbles and top 25 rows glide to their new place (360ms) when a pick reorders them,
  and new rows rise in (`useFlip` in `Lab.tsx`, keyed by `data-flip`). A row moved again mid-glide starts from where it
  is on screen, not its last resting place. Their numbers flip as they change.
- `.press`: 180ms transitions of background, border, text color and opacity (so a pick's fill and the beaten
  side's fade ease together), and a 0.97 press scale. Result buttons, board actions, segments and chips use it.
  The Lab's pane tabs ease their underline color.
- The phone dock's panel and the bracket's champion plate rise in (`animate-rise`) when they appear.
- `prefers-reduced-motion: reduce` cuts every animation and transition to 1ms and drops the press scale.

## Accessibility

- **Focus ring**: `:focus-visible` draws a 2px outline in `var(--focus)`, offset 2px, in `@layer base` so a field
  wrapper can show the ring itself and its input can opt out with `outline-none`. `--focus` is the `lamp` of the
  surface: emerald on the page, mint inside `.board-dots`. Never remove the outline without moving it to a
  visible wrapper.
- **Contrast** (WCAG ratios, computed from the tokens):

  | Pair | Ratio |
  | --- | --- |
  | `board-bright` / `board-text` / `board-muted` on a card | 17.4 / 13.0 / 7.1 |
  | `board-muted` on `btn` | 6.5 |
  | `lamp` on a card / on `me` | 6.1 / 5.3 |
  | `root` / `drop` on a card | 5.0 / 5.9 |
  | `plate-ink` on `lamp`, light text on `emerald` | 6.1 |
  | `ink` / `ink-soft` / `ink-muted` on `ground` | 15.3 / 10.0 / 6.2 |
  | `ink-muted` on `paper` | 6.7 |
  | Header: `board-bright` / `board-muted` / `lamp` / `drop` on `board` | 16.2 / 8.0 / 9.7 / 7.3 |
  | Header: `plate-ink` on `plate` | 17.2 |

  Every text pair passes AA for small text. `root` on a card sits at 5.0; don't go lighter.
- **Color is never the only signal.** A pick is a fill *and* `aria-pressed` *and* (in the Lab) a check mark. A gain
  or loss is a `+` or `−` sign as well as green or red. Your team has an edge bar and a tint as well as `lamp` text.
- **ARIA patterns in use**: `aria-pressed` for picks, filters, chips and segments; `aria-expanded`/`aria-controls` for
  the team sheet, race standings and the fill menu; `aria-current="page"` for the current nav item and team; a full
  combobox for team search; `role="tablist"`/`tab`/`aria-selected` for the Lab's phone panes; `role="status"` and
  `aria-live="polite"` for updates and the Share result; `aria-busy` while a what-if runs; `aria-labelledby` linking
  each section to its heading; `sr-only` text for labels a sighted user gets from layout (the search label, the
  Projected explanation).
- Decorative SVGs and arrows are `aria-hidden`; the mark is `aria-hidden` when the name is beside it, otherwise
  `role="img"` with a label.

## The mark

A football whose laces form a pulse line: a ball of two arcs rounded by its own 14px stroke, a heartbeat across it, no
lace ticks, rounded tips. `src/app/Logo.tsx` (`BALL`, `PULSE`, and `logoSvg()` for standalone SVGs):

- On the header (the site bar): mint ball (`#2EDBA0`), near-black pulse (`#091410`); these are the defaults.
- On a light ground: pass `color="var(--color-lamp)" pulse="var(--color-paper)"` (as `not-found.tsx` does).
- At 24px and under the pulse thickens from 9 to 12 so it holds.
- `decorative` hides it from screen readers when the name is next to it.
- Favicon `src/app/icon.svg` and `public/logo.svg` are the emerald ball with a light pulse, so the mark reads on a
  light browser tab.

## Do and don't

| Do | Don't |
| --- | --- |
| Put odds as `plate` digits in `board-bright` (or `lamp` for your team). | Color the percentage itself to show a change. |
| Fill a picked result with `lamp`, switch its text to `plate-ink` and its logo to the reviewed dark variant | Mark a pick with an outline or colored text alone. |
| Show a gain as `+5` in `root` and a loss as `−2` in `drop`. | Use green or red for anything that isn't a change in odds (status, ranks, seeds, cut lines). |
| Use emerald for the pick, a lit Reset and your team. | Use emerald for decoration, links, carets or general highlighting. |
| Get odds strings and path sentences from `@/core` (`formatSideOdds`, `shownChange`, …). | Write `` `${Math.round(p * 100)}%` `` or a path sentence in a component. |
| Count an odds move in points of the shown odds ("+1 pt"). | Subtract raw probabilities for a change that won't match the two numbers on screen. |
| Give a button a 1px outline; leave labels and readouts unboxed. | Outline headings, labels or numbers to make them look important. |
| Use tokens (`bg-board-deep`, `text-board-bright`, `bg-btn`). | Use hex values, `text-white` or `bg-white/[…]`, or the legacy `navy`/`teal`/`marker` names, in new code. |
| Keep tap targets at 44px below `lg`. | Shrink phone targets to fit more on a row; use abbreviations instead. |
| Add a dark theme only by setting the tokens again for it. | Hard-code a color to make one surface work. |
| Keep names on one line; let them give way to the abbreviation. | Let a row wrap, or truncate a name an abbreviation could replace. |

## Known drift

Places where shipped code doesn't yet follow this guide. Fix them when you touch the file; don't copy them.

- **Style guide specimens.** `docs/style-guide.html` carries the new tokens, type, mark and contrast table, but some
  specimens still show the old layouts (the Lab's chips and "Fill the rest", the three-pane Lab, the old buttons table).
