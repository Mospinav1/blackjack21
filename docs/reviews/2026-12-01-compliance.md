# Compliance review: pre-launch (2026-12-01)

By the `compliance-advisor` agent. Not legal advice.

**Verdict: fine to launch once the "Should fix" copy is applied. No blockers.** All changes are copy or markup only.

## What was checked and found OK
- **Not gambling.** Gambling usually needs payment, chance and a prize; there's no payment and no prize. Chips are free,
  stored only on the device, and reset for free. See UK Gambling Act 2005 s.6 (prize = money or money's worth).
- **Kater v. Churchill Downs** (9th Cir. 2018): virtual chips counted as a "thing of value" because players could *buy*
  more chips. Blackjack Lab never sells chips, so the ruling doesn't apply. **Keep the bankroll free.**
- No accounts, analytics, ads or cookies. `localStorage` holds only bankroll and settings.
- Preset names are generic. Card-counting education is legal. No copy promises winnings.

## Should fix (apply verbatim)

### S1. Footer (`public/index.html`, replace the `<footer>`)
```html
<footer class="muted small">
  <p>Blackjack Lab is a free training tool. Play money only: chips have no cash value and cannot be bought,
    cashed out, transferred or exchanged for prizes. No real-money gambling. Intended for adults (18+).</p>
  <p>Cards &amp; shuffling by <a href="https://deckofcardsapi.com/">deckofcardsapi.com</a>.
    <a href="#about">About, disclaimer &amp; privacy</a></p>
</footer>
```

### S2. About, disclaimer and privacy section (insert between `</main>` and `<footer>`)
```html
<section id="about" class="about">
  <h2>About Blackjack Lab</h2>
  <p>Blackjack Lab is a free, non-commercial tool for learning blackjack strategy and the mathematics of the game.
    All money shown is play money. It has no cash value, cannot be bought, sold, transferred or cashed out, and is
    never exchanged for prizes. You can reset the bankroll at any time.</p>

  <h3>The house always has an edge</h3>
  <p>In blackjack the casino has a built-in advantage. Even perfect basic strategy loses money in the long run
    (about 0.4% of the amount bet under this site's default rules). No betting system, including Martingale and
    Paroli, changes that edge. It only changes how wins and losses are spread out.</p>

  <h3>About card counting</h3>
  <p>Card counting is a legal mental technique for estimating when the remaining cards slightly favour the player.
    The advantage is small and the swings are large. The simulator assumes perfect play under idealised conditions.
    Real casinos may shuffle early, limit your bets or refuse to let you play. Using any device (including a phone
    or app) to help count cards at a casino table is a crime in some places, such as Nevada. Nothing on this site
    is a promise or prediction that you will win money.</p>
  <p>This site is for education and entertainment only. It is not financial, gambling or legal advice.</p>

  <h3>Play responsibly</h3>
  <p>If you gamble for real and it stops being fun, or you find yourself chasing losses, help is free and
    confidential. US: call or text <a href="https://ncpgambling.org/help-treatment/">1-800-GAMBLER</a>
    (National Council on Problem Gambling). UK: National Gambling Helpline
    <a href="https://www.gamcare.org.uk/">0808 8020 133</a> (GamCare).
    Elsewhere: <a href="https://gamcare.org.uk/self-help/links-to-other-support-agencies/international-support-contacts/">international support contacts</a>.</p>

  <h3>Privacy</h3>
  <p>Blackjack Lab has no accounts, ads, analytics or tracking cookies. Your play-money bankroll and settings are
    saved only in your browser's local storage on this device, and we never receive them. To delete them, clear
    this site's data in your browser. Card images, and shuffles when "Deck source" is set to deckofcardsapi.com,
    are loaded from deckofcardsapi.com, a third-party service that receives your IP address and standard request
    details when your browser connects to it. Choose "Local shuffle (offline)" to avoid the shuffle requests.
    This site is hosted by Netlify, which processes standard server logs (such as IP addresses) to deliver and
    protect the site. Questions: [OWNER CONTACT EMAIL OR FORM].</p>
</section>
```
⚠ **The owner must replace `[OWNER CONTACT EMAIL OR FORM]` before a public launch** (GDPR Art. 13 requires
contact details for whoever runs the site). Keep "about 0.4%" in line with the default preset (measured −0.37%).
`localStorage` used only for the user's own settings counts as "strictly necessary", so no consent banner is needed.

### S3. Simulator disclaimer (after the "Tip: standard error…" paragraph)
```html
<p class="muted small">Simulated results assume perfect play, the selected rules and no casino countermeasures
  (early shuffles, bet limits or being asked to leave). A positive edge here is not a prediction of real-world
  winnings. Betting systems such as Martingale and Paroli change the size and timing of wins and losses, not the
  house edge.</p>
```

### S4. Guardrails for v0.2
- **Counting drill:** show exactly `Practice tool only. Do not use this or any device at a casino table; it is illegal in some places, such as Nevada.`
  Avoid "beat the casino", "guaranteed", "win money" and "$ per hour" copy.
- **Simulator chart:** y-axis label `Bankroll (betting units, simulated)`, with the caption
  `Simulated play-money results. Past or simulated results do not predict real-world outcomes.` Show losses as clearly as gains.
- **Insurance:** neutral copy, for example `Insurance is a side bet with a house edge; basic strategy never takes it`.
- **Keep the bankroll free:** no paid refills, rewarded-ad chips, daily-bonus streaks, prize leaderboards or transferable chips
  without a new review.

## Nice to have
1. Meta description: `Free blackjack training tool with play money only: practise basic strategy with a coach, train card counting and simulate strategies. No real-money gambling.`
2. `Bet $` → `Bet (play $)`; win message `You win $X (play money)!`
3. Card image licence is unconfirmed (the API code is MIT). Confirm it before self-hosting the images or shipping in an app store.
4. Add a project `LICENSE`.
5. App stores and ads need their own review (Apple 17+ for simulated gambling; Google Ads social-casino certification).
6. If analytics or accounts are added: cookie-less analytics, update the CSP and expand the privacy section.

## Needs a lawyer?
**No, not for this launch. Yes, before** any of the following:
- payments or chip purchases
- reward ads
- prizes or sweepstakes
- crypto or NFTs
- tradeable chips
- links or affiliate deals with real-money casinos
- accounts or analytics aimed at EU or UK users
- an app-store release
