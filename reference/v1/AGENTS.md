# Fewsters in the Fast Lane

Before proposing, designing, implementing, or testing a new or overhauled VGA building interface, read [SHOP-INTERFACE.md](SHOP-INTERFACE.md). When using the local turn-based game team, the Project Manager must include this document in each relevant assignment and use its verification criteria for the handoff.

Keep all character portraits free of name tags, including blank badges shaped like name tags.

Display every in-game currency amount with exactly two decimal places, including whole dollars and trailing zeroes. Use the shared `money()` formatter for dynamic amounts and write static labels in the same format, such as `$44.10` or `$15.00`. Apply this to prices, costs, tips, fees, fares, wages, balances, and receipts.

Display every in-game quantity counter with a total as `X/Y`, such as `Meals this week: 1/2` or `Food Capacity: 2/4`.

Charge manually placed delivery orders at checkout, including the first weekly Puber Eats order. Charge subsequent Puber Eats renewals at the start of the player’s turn using the current price and tip. Skip the renewal if the player lacks the cash.
