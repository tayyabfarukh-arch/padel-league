# Rank Movement Visibility Fix V61

This update improves the player and team leaderboard rank indicators.

- Movement now appears directly beside the player or team name.
- Up and down arrows are larger, thicker, and displayed inside high-contrast badges.
- The badge includes the number of ranking positions gained or lost.
- The movement calculation ignores completed tournaments that contain no submitted results.
- Replaced-player match rosters use a fallback so their tournament contributions are still reconstructed correctly.

Players or teams whose position did not change intentionally have no movement badge.

## Deployment

Upload the included `components` and `lib` folders to the matching locations in the project, then deploy normally.

No Supabase SQL or database migration is required.
