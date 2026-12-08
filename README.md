# My Family Steward

A web app that helps a family plan the week: set goals, break them into milestones, give them time on the calendar, and keep track of leave and fees.

All names and data in this repository are made up.

## What it does

- **Goals → Milestones → weekly time.** Shows which goals have steps and time, and where the gaps are.
- **Week and baseline calendar.** One-off or recurring changes, drag and drop, day notes, school terms and holidays.
- **Recommendations.** Checks the week against family rules and research on learning, sleep and rest.
- **Leave and fees.** Records, filters, sorting and CSV export.
- **Families and users.** Access by page and by person, enforced by database security rules, not only hidden in the screens.

## Run it

Needs Node.js 22 or later.

```
npm install
npm start
```

Open http://localhost:3000. The first run copies the sample family from `sample/` into `data/`. Local mode has no sign-in. The sample week is in December 2026.

## How it is built

| Part | Choice |
|---|---|
| Front end | Plain JavaScript modules, no framework |
| Local server | Node and Express, data in a JSON file |
| Online | Firebase Hosting, Firestore and Google sign-in; no server |
| Shared logic | The same feature code runs on the local server and, bundled with esbuild, in the browser |
| Data model online | One document per feature and person, so security rules can limit who reads what |

## Built with AI assistance

The app was developed with an AI coding assistant (Claude Code): features were described in plain language, then reviewed and tested in the running app, with changes requested from there.

## Tests

`npm test` checks storage, weekly changes, that the browser and server versions answer the same, and the permission model.

## Putting it online

1. Create a Firebase project with Firestore and Google sign-in.
2. Replace `owner@example.com` in `public/shared/access-model.js` and `firestore.rules` with the owner's Google account.
3. Run `npx firebase-tools@13 deploy --only hosting,firestore --project <your-project-id>`.
4. Sign in as the owner first.

## License

MIT, see [LICENSE](LICENSE).

## Credits

Background: Vincent van Gogh, *Almond Blossom* (1890), public domain.
