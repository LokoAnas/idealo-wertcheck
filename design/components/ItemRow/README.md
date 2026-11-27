ItemRow shows one detected furniture item with a count checkbox, thumbnail, condition and age, and a quantity stepper.

**Consumer provides:** `item` (`label`, `category` `sofa` | `bed` | `wardrobe` | `table` | `fridge` | `washer`, `qty`, `condition`, `age`, `ageSource`, optional `flag`, optional `included`), `onQty`, `onToggle`.

The thumbnail is the user's photo crop; the hatched tile with a line icon is the stand-in when there is none. An assumed age always says "(assumed)". Switching an item off strikes it through and keeps it visible so it can be switched back on.
