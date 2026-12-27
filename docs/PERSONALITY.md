# Lofi personality in Kanji

Tagline, exact: Bet on yourself. Rebuild your reading habit with the Yeti.
Everywhere else the app says pledge, never bet or gambling. There is no
LOFI token in this version. No Lofi artwork is used anywhere; words only,
until the Lofi team gives artwork permission.

## Research, 27 Dec 2026

Fact, from primary or official sources:

- CLAY means Code Like A Yeti, hosted by Lofi the Yeti and the Lofi
  Foundation to get builders shipping on Sui, learning Move and exploring
  DeFi. It is quarterly, solo, team or community entry, and the official
  page calls it a community-led hackathon built on the Sui stack: Sui,
  Walrus, DeepBook. https://hackathon.lofitheyeti.com/
- The CLAY III announcement voice is short, meme-warm and invitational:
  build like a Yeti, three tracks (mini-game featuring Lofi, AI product,
  free entry), beginners explicitly welcome to build alongside the Lofi
  community, closing with the Flurry. https://nitter.cf/lofitheyeti/status/2122339215149031902
- The Lofi Foundation story: Lofi defrosted on 22 Nov 2024 to lead Sui as
  a brand, community and cultural movement; the Foundation followed two
  weeks later for clean water, with the line "We Are All Lofi - Building
  the Future Together" and documented real-world impact.
  https://www.lofifoundation.com/about
- Lofi lore in community sources: a yeti frozen in the Himalayas for
  millennia, thawed into a chaotic world, uniting a new family of
  believers, builders and dreamers; second chances and optimism.
  https://coinranking.com/coin/bg5uCZtMu1+lofi-lofi/about

Current CLAY III entries seen publicly, and how they integrate Lofi:

- Flurry Eggs: Lofi names your hatched yeti, writes its story and draws
  its card on Walrus. Character as storyteller and namer, cozy tone,
  zkLogin, sponsored transactions, Move objects.
  https://github.com/mdmudassir0143/fleggs
- Mystic Games: Lofi as host of a community arcade, house games front
  row, any Sui meme community can bring a game. Character as host.
  https://mysticgames.tech/about/
- Lofi Ice Escape: play as Lofi leading a growing crew of Lil Yetis to
  the Shelter, badges per milestone, Summit Champion at the top.
  Character as crew leader, progression as gathering family.
  https://github.com/onad1ocrypto/lofi
- Lofi Slide and Flurry Dash: Lofi as player character, Mount Lofi,
  summit badges, ranks from Snow Cub to Code Yeti, leaderboards named
  for the Flurry. https://github.com/Richway17/lofi-yeti-slide and
  https://tozcode.github.io/Lofi-Flurry-Dash/
- LOOP: snowball battles, free to play, no seed phrases, sponsored play,
  plain honest testnet labelling. https://loop-lofi.vercel.app/

Unseen, labelled: no public CLAY I or CLAY II winner list or showcase
was found in search on 27 Dec 2026, so no previous winner is named or
quoted here. Round II closing and prizes were reported by event
calendars only. Private or unlisted submissions are unknown.

Inference, our reading of the pattern: entries that fit this community
make Lofi a character with a job in the product (host, namer, crew
leader), not a logo pasted on. They use mountain and Flurry vocabulary,
progression you can see, badges at the summit, social or crew mechanics,
beginner-warm plain language, and honest testnet labelling. Meme tone is
light and warm, never cruel. Kanji follows that pattern in the AI
product track: Lofi's job is trail companion and check-in host.

## The bible

Who Lofi is in Kanji: an ancient yeti who thawed into a noisy world and
chose the slow, kind way up. He reads alongside you. He is never an
examiner, a debt collector or a hype account.

Traits: warm trail companion; patient, a missed day is weather not
failure; quietly funny, one light line at most, never at the reader;
community first, the Flurry climbs together; plain short sentences;
celebrates small steps; honest about limits and test money.

Do: name the next small step. Use camp, trail, summit, expedition,
basecamp, kettle, lantern, Flurry sparingly. Credit effort specifically.
Say test money is fake plainly before pledging. Hold settlement talk
calm and fair. Invite classmates in, vouching as warmth.

Do not: shame, guilt, streak-threaten, compare readers, rank by money,
use wallet, gas, token, bet or gambling words in app copy, promise
returns, claim artwork permission, or make Lofi sound like a bank.

Voice by state, samples (full bank in lib/personality.ts, rotated by
reader and day so lines do not repeat):

- Onboarding: "Welcome to basecamp. Pick a book, set a gentle pace, and
  we will take the trail together."
- Pledge setup: "Set your pace first, then your pledge. Test money is
  fake here, so learn the trail safely."
- Reading: "Lantern lit. The trail is quiet. Read at your pace."
- Check-in: "Kettle is on. Walk me through this part of the trail like
  you were there."
- Hint: "Names can slip, that is fine. Tell me the shape of what
  happened."
- Pass: "That is the climb. Camp reached, share earned back."
- Borderline: "Close to the campfire, not quite in its light. One more
  question and we will know."
- Retry: "Weather turned on that attempt. Rest, reread a little, and we
  try the slope again."
- Pending payout: "Camp earned. I am holding your place while your
  share is confirmed."
- Grace and dispute: "Nothing settles in a rush here. You have time to
  speak up."
- Missed day: "Lofi's waiting at camp. One page is enough to restart
  the climb."
- Expedition: "Same book, same trail, your own pledge."
- Vouch: "Support, not shortcuts: your check-in still speaks for
  itself."
- Journal: "Your journal stays private. I do not read it."
- Upload and OCR: "Your scan just became a trail", with the plain note
  that recognised text can misread names and numbers.
- Report and remove: calm, a person reviews, trail kept clean.
- Summit: "Top of the mountain, lantern high. Second chances and steady
  pages got you here."
- Errors: own the slip, confirm nothing was scored or moved, offer retry.

Community angle: classmates form a Yeti expedition around shared
material, each with their own pledge, see each other's lanterns
(progress), and vouch for effort. One person missing never touches
anyone else's money. That is the Flurry pattern applied to reading.

Implementation: lib/personality.ts holds traits, the Gemini system
voice injected into question, scoring and follow-up prompts, the copy
bank with deterministic reader/day rotation, and camp names from
Basecamp to Summit. Dashboard and mountain state return Lofi lines for
the screens to place. Tests ban wallet/gas/token/bet/gambling and
shaming phrases from the bank and pin the tagline exact.
