# Binaye — demo checklist

About 10 minutes. Use demo accounts and demo data only.

## Before the demo

- [ ] Back up the database, then run `npm run db:setup`.
- [ ] Run the read-only check `database/checks/expense_net_below_zero.sql`. An empty result is expected.
- [ ] `npm run build`, then `npm start`. Open http://localhost:3000 on the same computer, not through its IP address.
- [ ] Sign in and out once with each demo account. After five wrong passwords an email is locked for 15 minutes; restarting the server clears it.
- [ ] Prepare four accounts: platform administrator, building administrator, treasurer, resident.
- [ ] Use a separate browser profile for each account, so you don't sign in and out on stage.
- [ ] Prepare one building with three apartments, an approved share version and one earlier month of issued dues. This is the fallback if something goes wrong live.

## Demo

| # | Who | Show | Say |
|---|---|---|---|
| 1 | New user | Sign up, submit a building request | Buildings are reviewed before they exist |
| 2 | Platform admin | Administration → approve | The requester becomes Building Admin, categories are ready |
| 3 | Building admin | Members → add treasurer and resident | A member can hold several roles |
| 4 | Building admin | Apartments → Owners & tenants → add an owner | History is kept, dates can't overlap for tenants |
| 5 | Building admin | Apartment shares | Approval is blocked until shares total 100% |
| 6 | Treasurer | Expenses → add one, type `12x34` first (no commas in amounts) | Bad amounts are refused, never guessed |
| 7 | Building admin | Approve the expense | Recording and reviewing are separate roles |
| 8 | Treasurer | Create a correction larger than the expense | Refused: an expense can't go below zero |
| 9 | Treasurer, admin | Monthly dues → preview, draft, issue | Cents always add up; issued dues are final |
| 10 | Treasurer, admin | Record a partial payment, approve it | Pending payments don't change the balance |
| 11 | Treasurer, admin | Reverse the payment | Corrections are linked, nothing is deleted |
| 12 | Building admin | Financial Overview, then a statement | Opening + debits − credits = closing |
| 13 | Resident | My Apartment, then the statement | Only their own apartment, no names |
| 14 | Resident | Open `/buildings/<id>/expenses` directly | The server refuses it, not only the menu |

## Questions to expect

- **Why cents instead of decimals?** Integer cents avoid rounding errors. The leftover cents go to the largest remainders.
- **What if two admins approve at once?** The building is locked during financial writes; one succeeds and the other gets a clear conflict.
- **Can someone approve their own expense?** Not while another active administrator exists. A sole administrator must give a reason, which is audited.
- **What is missing for production?** See "Production hardening" in `docs/FINAL_QA_REPORT.md`.
