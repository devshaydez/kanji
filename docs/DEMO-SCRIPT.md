# Kanji demo script (3 to 5 minutes)

Order follows the brief: problem, sign in and pledge, read and discuss and
get money back, missed goal to charity, then the stack with the package ID.
Record one continuous session in the live app at
https://kanji-yeti.vercel.app. Show every claim on screen, not only in
narration. Captions clear of the terminal.
Do not call practice mode an AI grade. The charity address is the real
Lofi Foundation address; testnet funds are fake, so no real value
reaches the foundation in the demo.

## 0:00 to 0:30 Problem

Screen: title card or repo README top.
Say: "Bet on yourself. Rebuild your reading habit with the Yeti. Kanji
lets you pledge test money to finish a book, discuss each part with
Lofi, and earn each share back camp by camp. It discourages faking; it
does not claim faking is impossible."

## 0:30 to 1:15 Sign in, pick a book, pledge

Screen: Google sign-in through Enoki in the frontend (live sign-in proven 27 Dec 2026, zkloginProof in chain/evidence-api.json), one-time onboarding (name, interests, reading days, reminder), wallet claim visibly landing and withdraw option, library list from
/api/books, goal creation response showing the on-chain leg and explorer
link. Open the create transaction on Suiscan.
Say: "Sign-in is Google through Enoki, with no account mechanics shown. Onboarding sets my name and reading days once. The wallet claims free test funds and can withdraw free balance; locked shares stay locked. The
pledge locks on Sui testnet and splits equally across milestones. Before
pledging, the app shows plainly that unfinished shares go to the Lofi
Foundation and test money is fake. There is no LOFI token."

## 1:15 to 2:30 Read, discuss, get money back

Screen: page fetch showing the Walrus source label, heartbeat responses with
active seconds reaching the threshold, a skimmed page rejected, check-in
questions and answers, pass result, record_pass transaction on Suiscan,
dashboard locked and returned totals changing.
Say: "The server times each page. Scrolling to the end is not enough, and
rapid flipping does not count. Lofi scores the discussion on accuracy,
detail and consistency. A pass becomes pending payout first and counts
as returned only when record_pass confirms; if that fails, payout can be
retried without redoing the check-in. Each confirmed camp moves Lofi up
the mountain."

## 2:30 to 3:15 Missed goal goes to charity

Screen: settle transaction after a one-minute demo deadline, Lofi Foundation
address balance change, evidence table in chain/CHAIN.md.
Say: "Readers can also upload their own material for a group: rights confirmation first, scanned pages recognised, the file Seal-encrypted on Walrus, and only the owner and group members can open it under the on-chain access rule. Each member locks their own pledge. After the final deadline anyone can settle. Only unpassed shares move
to the Lofi Foundation. A missed day is never shamed: Lofi is waiting at
camp. Clubs climb together as a Yeti expedition, and finishing earns the
summit badge."
In our evidence run the reader earned one share back and exactly the two
unpassed shares settled. The charity address is the real Lofi Foundation
address, repointed on-chain; testnet money is fake, so no real value
reaches the foundation in this demo."

## 3:15 to 4:15 The stack, with proof

Screen: package ID in README, Move tests passing, Walrus blob id and
endEpoch in docs/WALRUS-BOOKS.md, Seal transcript blob and denied wrong
signer note in chain/SPIKES.md, DeepBook swap transaction and the plain
no-bids quote error for SUI_DBUSDC.
Say: "Sui holds the pledge rules. Walrus holds the books and encrypted
transcripts. Seal gates who can read a transcript. DeepBook is the swap
route into a test stablecoin against our operator-seeded margin bid,
labelled as such; if the bid lapses the app refuses the pledge and takes
no money instead of faking a fill. Screens blur in and out and pop up on
scroll, with reduced motion respected."

## 4:15 to 4:45 Close

Screen: live app landing, health endpoint, repo link.
Say: "The whole app is live: the screens you just used run on the backend
and contracts proven underneath, with every on-chain leg labelled."

Personality beats to show: Lofi greeting at basecamp, campfire check-in by voice, missed-day waiting-at-camp line with no shaming, expedition classmates vouching, camp name rising to summit badge. Keep the exact tagline on the opening frame.
