# Gameplay

## Match and victory

- Set up one to six human seats. Select names, appearances, starting home, optional demo profile/scenario, a shared opening cash amount, and four per-seat targets. Default cash is $2,000.00. Targets are whole numbers from 1 to 100 and default to Money 60, Comfort 60, Education 12, and Career 40. Players enter Week 1 at home with 60 hours, 100 Health, 25 Happiness, a basic offline phone, and Auto Eat enabled.
- In local play, Player 1 acts first and play follows seat order. Show the active pawn and the active player's HUD. In simultaneous play, the dedicated nonplaying host device shows the public city map and all pawns on the TV. Each player uses a separate device for their own travel, spending, work, study, possessions, and time.
- Money scores one point per $25.00 of net worth, rounded down and floored at zero. Net worth uses current share quotes, cash, savings, half-base-value eligible possessions, and deducts bank debt and rent arrears. Follow the precise inventory eligibility in [the score calculator](../../FewstersInTheFastLane/fewsters-match.js). Comfort is Happiness plus housing modifier (Gated +10, Slum 0, Park −20) minus half the Health deficit rounded down, bounded from 0–100. Education is completed university levels capped at 100. Career is ten times the highest held job tier, or zero without a job.
- After charges and other settlement effects, compare all four scores to each seat's targets. In local play, the first seat to meet all four wins. In simultaneous play, check all seats after the common week closes and award a joint win if several qualify. Freeze the match on the result. There is no week limit.

## Weekly lifecycle

The lifecycle below describes local turn order. Simultaneous mode uses the same town preparation, personal start, actions, and settlement. Its [room lifecycle](ARCHITECTURE.md#simultaneous-weekly-turn) opens actions together and closes each week once every remaining player has settled. The host can kick a connected or disconnected player to clear a stalled week.

| Phase | Work performed |
|---|---|
| Prepare shared week | Prepare shared market, road and civic effects, quotes, vacancies/layoffs, Pawn Again stock and expiry, and queued personal effects. Use one prepared result per round. Event precedence, quiet weeks, and Week 1 exceptions come from `fewsters-round.js`. |
| Pass device | Show a neutral handoff naming the incoming seat. A public briefing may occupy this gate; Ready then opens the incoming seat's private start. Hide private HUD values, balances, notices, recap, action panels, and previews until the seat takes control. The neutral gate for every multiplayer transition is a V2 requirement. |
| Resolve private start | Resolve packages, report prior failed food delivery, review applications, apply carryover, and credit lottery/family gift as applicable. Starting Week 2, apply weekend spending, appliance repair, food spoilage, then Puber Eats on current available time and cash. Apply CBC compensation and chauffeur renewal at their live boundaries. Show private notices before action input opens. Run only once for the seat and week. |
| Act | Travel or use venue, phone, or home actions. Money, time, eligibility, availability, and location must be checked when confirming. Settings and camera inspection consume no time. |
| Settle | End Week, road exhaustion, or a final action triggers settlement through its specified path. Expire offers, Auto Eat missing meals, settle caffeine and diet, settle housing then loan payments, and review attendance. Save a private recap and check victory. If play continues, set that seat's next home/time state and hand off in order. |

Base weekly time applies before hunger, item effects, club fatigue, and any pre-allocated personal losses. Actions that support voluntary overrun carry excess into the next personal week, after normal penalties, until fully applied. Work, park Relax, and scooter repair cap or require available hours. Travel exhaustion consumes the available route segment and settles with no action-time carryover. At a VGA building, spending the last hour plays the end-of-time sound and keeps applicable zero-time actions available until exit, following the project venue standard. A week that opens with zero hours can still have zero-time actions until explicit End Week. Verify venue exceptions against the live close/settle paths before porting.

## Board and destinations

The Neighborhood view shows one district. City Map shows the whole town. Camera controls change presentation only. Route on the shared weighted road graph after removing closed roads. Use live map geometry and hit targets separately from road rules. Exposed building links remain usable while a venue window is open.

| District | Destination IDs and player-facing venues |
|---|---|
| West End | `slum` Slum Lord Apartments, `dollar` Dollarish, `pawn` Pawn Again, `liquor` Hops and Scotch, `west-park` West End Park |
| Main Street | `corner` Corner Stop Convenience, `poutine` Poutine Palace, `tavern` BJ’s Tavern, `threads` Threads, `cinema` Cinemeh, `bank` Trusty Dollars Bank, `news` Cry Blame Compensate News |
| South End | `south-market` Knechtel’s Market, `employment` Employment Office, `casino` Lucky Strike Casino, `bare` Bare Necessities Strip Club |
| Campus & Civic | `gated` Gated Community Apartments, `uni` Bovine University, `techno` Techno Bros Inc., `hospital` Please Wait General, `library` Magic Bullet Book Repository, `pizza` High Ground Coffee, `river-park` Riverside Park |
| Retail Park | `wally` Wallymart, `best` Best Buyish, `dave` Discount Dave’s Appliances, `tom` Tom Hurtin’s, `bulk` Bulkco, `bud` Budtenders |
| Industrial District | `leaky` Leaky Valve Chemical, `box-factory` Box Factory, `cracker-factory` Cracker Factory, `hernias-lumber` Hernia’s Lumber, `warehouse` Fulfillment Centre #4 |

Walking is always available. Bikes and scooters require a usable vehicle or demo access. Rideshare needs a working Fewster Smart or guided access. Chauffeur grants weekly service for $1,500.00 or complimentary access for eligible Presidents and demo profiles. Keep travel mode preference per player. A failed chauffeur renewal falls back to the fastest affordable mode and always asks before charging a fallback fare. Ordinary trips that can reach their destination are reviewed if **Confirm Travel Destination** is enabled. The setting starts off, and the Work, Fast Food, Home and Bovine icons bypass that optional prompt. Redirect immediately from the pawn's current road position and preserve accrued time, distance and one rideshare base fare. On interruption, charge only traveled distance plus base fare. A completed trip opens its venue unless settlement takes over. A canceled review changes neither funds nor position. See the [frozen travel rules](../reference/v1/fewsters-travel.js).

Venue availability comes from data plus player eligibility. Retail uses category and purchase actions. A service venue exposes its own actions. Employment follows the held job and workplace, independent of the venue’s retail category. A venue with no eligible actions still opens its information panel. Living at an apartment exposes the interior, inventory, and powered computer where applicable. Visiting another home shows its rental offer. [SHOP-INTERFACE.md](../../FewstersInTheFastLane/SHOP-INTERFACE.md) controls layout, portraits, speech, previews, and action placement.
