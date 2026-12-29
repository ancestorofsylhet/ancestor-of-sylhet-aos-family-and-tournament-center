# AOS Tournament Center — Cloudflare migration scaffold

This folder is an isolated, non-production starting point. It does not replace the current GitHub Pages frontend or Supabase backend.

## Current status

- Worker health endpoint scaffolded: `GET /api/v1/health`.
- CORS is restricted to the existing GitHub Pages origin.
- D1 and R2 bindings are declared in `wrangler.toml.example`.
- No database schema, user credentials, or Supabase records have been copied.
- No production frontend configuration has been changed.

## Account-owner setup

1. Create a D1 database named `aos-tournament-center`.
2. Create an R2 bucket named `aos-tournament-assets`.
3. Copy `wrangler.toml.example` to `wrangler.toml` in a local working copy.
4. Replace the D1 placeholder with the actual database ID from Cloudflare.
5. Keep account IDs, API tokens, passwords, service-role keys, and other secrets out of GitHub and chat.
6. Install dependencies with `npm install`, then run `npm run typecheck`.
7. Deploy only after the binding values have been checked by the account owner.

## Migration safety rules

- Keep the existing Supabase project and GitHub Pages production frontend unchanged until the replacement has passed parity tests.
- Export and verify every table, foreign-key relationship, trigger, function/RPC, RLS policy, and storage object before importing.
- Never copy Supabase password hashes into a custom authentication system. Choose a supported authentication provider and plan a secure account recovery or password reset process.
- Reimplement authorization on the server. Hiding admin controls in the browser is not access control.
- Use staged imports and reconcile source/destination row counts and file checksums.
- Do not switch production until login, role permissions, tournament, team, auction, match, community, memories, and admin workflows have been tested.

## Known source tables

The existing Supabase project has these known public tables (the exact schema and constraints still need a fresh export):
`aos_account_recovery_requests`, `aos_community_comments`, `aos_community_posts`, `aos_community_shares`, `aos_memories`, `auction_bids`, `auction_chat_messages`, `auction_player_fixtures`, `auction_player_result_submissions`, `auction_players`, `auction_purchases`, `auction_room_state`, `auction_team_settings`, `auction_tournament_settings`, `champions`, `knockout_byes`, `management_members`, `matches`, `player_match_stats`, `profile_edit_requests`, `profiles`, `standings`, `team_members`, `teams`, `tournament_participants`, `tournament_teams`, `tournaments`.

The exact D1 schema is intentionally not fabricated. It must be generated from a complete source schema export before data migration.
