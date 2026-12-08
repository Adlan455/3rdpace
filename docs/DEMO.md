# Demo click path (draft, to agree with Syakir)

Persona: a first-year who knows no one. Never cut: sign-up → ranked feed → join chat.

Before you start: signed out, `.env` set, test account user exists in Supabase, Realtime on `messages`.

| # | Screen | Click / say | Check |
|---|--------|-------------|-------|
| 0 | Landing `#/` | "Finding events is scattered. 3rdPace puts them in one ranked feed." | Page loads, no banner |
| 1 | Sign up `#/signup` | Enter school email, then the code | Edu email accepted |
| 2 | Onboarding (8 steps) | Pick 3 interests, answer the quiz quickly | Reaches the feed |
| 3 | Feed `#/feed` | "Hi {name}, here's your week". Point at the match ring and the two reasons on the top card | Reasons show, no "basic ranking" notice |
| 4 | Filter chips | Tap "Free" | List narrows |
| 5 | Event page | Open the top card. Show match, who's going, slots left | Slots number visible |
| 6 | Join | Tap "I'm going" | Button changes, slots drop by 1 |
| 7 | Chat | Read the ice-breaker, send "Hi, anyone coming from SIT?" | Message appears |
| 8 | Safety | Open the "…" menu next to a name, show Report and Block | Menu opens |
| 9 | Profile `#/profile` | Show interests, handles, past events | Edit works |
| 10 | Calendar `#/events` | Show month view and count badges | Badges match events |

If something fails: Realtime down → chat refreshes every few seconds (still works). `rank_events` missing → feed shows a basic-ranking notice, say "ranking is Syakir's module".

## Screenshot list for the deck

Files are in `.kiro/artifacts/screenshots/` (desktop 1280 wide, sample data from demo mode; retake against the real database before the deck is final).

1. `deck-00-landing.png` Landing page
2. `deck-01-signup.png` Sign up with the university panel
3. `deck-02-feed.png` Ranked feed
4. `deck-03-event.png` Event page with match, going list, chat
5. `deck-04-calendar.png` Calendar
6. `deck-05-profile.png` Profile
7. `m-menu.png` Report and block menu on mobile (375 wide)
8. Still to take against real data: onboarding step, feed with Culture Pass badge, full event chat
