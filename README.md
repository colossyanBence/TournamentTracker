# Xbox Tournament Tracker

A Node.js web app for running local Xbox game tournaments using the **"Winner Stays + 4-Win Retirement"** format. Features a real-time public scoreboard and a separate admin panel.

## Tournament Rules

- **4 players** play each match.
- The **winner stays in** for the next match; the other 3 go to the back of the queue.
- New players fill empty spots from the front of the queue.
- When a player reaches **4 wins**, they are "retired" from rotation and qualify for the **final round**.
- **Streak cap:** after 2 consecutive wins, a player must sit out 1 round (they keep their wins).
- When 4 players have been retired (or not enough players remain), the **finals** begin.
- The admin selects the winner of the final match to crown the **tournament champion**.
- Resetting the tournament keeps all registered players so you can start a new round immediately.

## Getting Started

```bash
npm install
npm start
```

The server starts on `http://localhost:3000` by default. Set the `PORT` environment variable to change it.

## Pages

| Route    | Purpose                                                                 |
| -------- | ----------------------------------------------------------------------- |
| `/`      | **Public scoreboard** — read-only, live-updating view for all viewers.  |
| `/admin` | **Admin panel** — add players, start tournament, select winners, reset. |

The public page updates in real-time via WebSocket whenever the admin makes a change.

## API Endpoints

All state-changing endpoints accept JSON bodies and return `{ "ok": true }` on success.

| Method | Endpoint              | Body           | Description                          |
| ------ | --------------------- | -------------- | ------------------------------------ |
| GET    | `/api/state`          | —              | Returns the full tournament state.   |
| POST   | `/api/add-player`     | `{ "name" }`   | Add a player during setup.           |
| POST   | `/api/remove-player`  | `{ "name" }`   | Remove a player during setup.        |
| POST   | `/api/start-tournament` | —            | Shuffle players and start match 1.   |
| POST   | `/api/select-winner`  | `{ "name" }`   | Pick the winner of the current match.|
| POST   | `/api/select-finalist`| `{ "name" }`   | Crown the finals winner.             |
| POST   | `/api/reset`          | —              | Reset tournament (players are kept). |

## Project Structure

```
├── server.js            Express server, tournament logic, WebSocket broadcasting
├── package.json
├── public/
│   ├── styles.css       Shared stylesheet
│   ├── admin.js         Admin client-side logic (API calls)
│   └── viewer.js        Public viewer logic (WebSocket-driven)
└── views/
    ├── admin.html       Admin page
    └── viewer.html      Public scoreboard page
```

## Tech Stack

- **Express** — HTTP server and static file serving
- **ws** — WebSocket server for real-time updates
- No database — tournament state is held in memory
