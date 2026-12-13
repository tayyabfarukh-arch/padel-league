# Leaderboard rank movement

This update compares the current player and active-team rankings with their positions immediately before the latest completed regular tournament.

- A green up arrow shows how many places were gained.
- A red down arrow shows how many places were lost.
- No movement icon is shown when the position did not change.
- The calculation uses saved match rating events and tournament results already stored in Supabase.
- The displayed comparison automatically changes when the next regular tournament is marked Completed.

Upload the included `app`, `components`, and `lib` files to the same paths in GitHub. No SQL query or Supabase migration is required.
