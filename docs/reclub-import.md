# Reclub Profile Import (#16)

## Ownership verification
Reclub has no public API or OAuth export. To prove ownership of a Reclub profile before importing:
1. The player enters their Reclub handle (or profile URL) in **Profile → Account settings → Import from Reclub**.
2. VTeam generates a short claim code (`vteam-claim-XXXXXX`) for that account.
3. The player adds the claim code to their Reclub bio (and removes it after verification).
4. VTeam verifies the claim code is present in the bio before applying any mapped fields.

## Field-by-field mapping (Reclub → VTeam)

| Reclub field | VTeam `profiles` column | Transform & rules |
| --- | --- | --- |
| `firstName` / `lastName` or `displayName` | `first_name`, `last_name` | Trimmed; `displayName` splits on first whitespace if separate names are absent. |
| `avatarUrl` | `avatar_url` | Accepted only if `https://` URL; ignored otherwise. |
| `bio` | `bio` | Claim code stripped; trimmed to 300 characters. |
| `clubs` | *(preview / manual join)* | Displayed as imported club names so the player can find or create matching clubs on VTeam; never auto-joins private clubs. |
| `handle` | *(display metadata only)* | Normalized handle (`[a-zA-Z0-9._-]{2,40}`). |
| Stats, reviews, match history, ratings | **Not imported** | VTeam points, badges, and cheers/kudos are earned natively in-app and cannot be fabricated via import. |

## Trust & anti-abuse
- **Reputation is never imported:** `points`, `kudos`, `cheers`, `badges`, and `trophies` are explicitly ignored during import so players cannot fabricate reputation.
- **Clear provenance:** The import preview labels all mapped fields as **Imported from Reclub** before the player confirms applying them to their profile.
