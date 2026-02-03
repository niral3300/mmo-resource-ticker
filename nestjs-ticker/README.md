# NestJS Resource Ticker Demo

This is a **Server-Authoritative** Proof of Concept for the Steppe Khanate MMO backend.
It demonstrates:
1.  **Server-Side Ticker**: Resources (Wood, Gold) update automatically on the server (1 tick/sec).
2.  **State Management**: In-memory map of user states.
3.  **Anti-Cheat**: All logic (building, spending) is validated server-side. Clients cannot set resources directly.
4.  **Real-Time Updates**: Uses WebSockets (`socket.io`) to push updates to clients.

## Getting Started

### Prerequisites
- Node.js (v18+)
- npm

### Installation
```bash
npm install
```

### Running the Server
```bash
# Development mode
npm run start:dev
```
The server runs on http://localhost:3000.

## Testing the Demo
You can use a WebSocket client (like Postman or a custom script) to connect to `http://localhost:3000`.

### Events
- **Connect**: Automatically initializes a user and sends `init` event with state.
- **Listen**: `resourceUpdate` event contains the current resource state (emitted every second).
- **Send**: `build` event with payload `{ type: 'mine' }` or `{ type: 'farm' }`.

### Anti-Cheat Test
Try sending an event validation that simply doesn't exist or logic that attempts to modify values directly (not implemented on server, so ignored/rejected).
For example, the server does not listen to `set_resources` events.

## Project Structure
- `src/resources/resources.service.ts`: Core logic (ticker, state, validation).
- `src/resources/resources.gateway.ts`: WebSocket handling.
