---
name: compliance-check
description: Checklist for legal, platform and responsible-gaming review of a simulated-gambling app. Use before launches, monetisation, accounts, analytics, ads or app-store submissions. Not legal advice.
---

# Compliance check (simulated casino / training app)

Not legal advice. Escalate to a lawyer for anything marked "Blocker" or any real-money question.

## 1. Is it gambling?
Most legal definitions need **consideration (payment) + chance + prize (something of value)**.
- ✅ Free play-money chips with no cash value → normally not gambling.
- ⚠ Buying chips, paid "refills", or tradeable or transferable chips → social-casino rules (jurisdiction-specific,
  with active litigation in some US states). Treat as a **Blocker** until reviewed.
- ❌ Cash-out, prizes, sweepstakes or crypto → regulated gambling. Do not build this without licensed counsel.

## 2. Platform policies
- Apple App Store and Google Play: simulated gambling needs the right age rating (17+ / Mature / 18+ in some
  regions) and region restrictions. Real-money gambling apps need licences.
- Ad networks (Google, Meta): "social casino" ads need certification or have restrictions.
- Netlify Acceptable Use: fine for a free game.

## 3. Users and data
- Age gate or age rating appropriate for gambling-themed content. No marketing aimed at minors.
- Any analytics, cookies or accounts → privacy policy, plus GDPR/UK GDPR/CCPA review and a consent banner if
  you use non-essential cookies. Prefer privacy-friendly, cookie-less analytics.
- Today: no accounts, and `localStorage` holds only bankroll and toggles on the device, so no personal data is collected.

## 4. Content and framing
- Clear "play money only / not gambling" footer (present).
- Card-counting education is legal. Don't promise winnings or imply guaranteed profit at real casinos.
- Show the house edge honestly. Betting-system pages should say they don't change the edge.
- Optional: a responsible-gambling resources link (for example a national helpline).

## 5. Third-party terms
- deckofcardsapi.com: free public API. Keep the attribution link (present). Card images come from the same host.
- Check licences for any added fonts, icons, libraries or card art.
- Trademarks: avoid casino brand names or logos in presets and marketing.

## Output format
Blocker / Should fix / Nice to have, then "Needs a lawyer?" yes/no with a reason.
