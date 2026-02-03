# Steppe Khanate — MMORTS Project

**A Server-Authoritative Real-Time Strategy Game (Travian-Style)**

This repository contains two key components delivered for the Steppe Khanate project:
1.  **Full Game Alpha**: A playable, end-to-end MMORTS prototype (React + Node.js).
2.  **Backend Tech Demo**: A NestJS Proof of Concept demonstrating scalable, cheat-proof server logic.

---

## 1. Full Game Alpha (`/frontend` & `/backend`)

A complete, runnable implementation of the core game loop.

### Key Features
*   **Real-Time Economy**: 4 resources (Wood, Clay, Iron, Crop) production per hour.
*   **Building System**: Upgrade buildings (Main Building, Barracks, etc.) with time-based queues.
*   **Map System**: 41x41 tile world populated with player villages and wilderness.
*   **Troop Training**: Train units (Scouts, Raiders, Riders) with resource costs and time.
*   **Combat**: Send troops to attack other coordinates; calculated server-side.
*   **Travel Time**: Fixed **5-minute (300s)** travel duration for all attacks and returns (Alpha configuration).
*   **Alliance System**: Form clans, view members, and communicate via private chat.
*   **Communication**: Global and Alliance real-time chat.
*   **Smart Alerts**: Instant notifications for incoming attacks, queue completions, and battle results.
*   **Live Updates**: WebSocket integration for instant feedback.

### Quick Start (Run the Game)

**One-Command Setup:**
```bash
# From root directory
npm install
npm run dev
```
*   **Frontend**: [http://localhost:5173](http://localhost:5173) (Register & Play)
*   **Backend API**: [http://localhost:3001](http://localhost:3001)

---

## 2. Server-Authoritative Tech Demo (`/nestjs-ticker`)

A specialized backend isolated in the `nestjs-ticker` folder. This Proof of Concept demonstrates the "Anti-Cheat" architecture required for the production release.

### Why this matters?
*   **Server Authority**: PROVES that clients cannot manipulate data. All logic (ticks, validation) happens on the server.
*   **Scalability**: Built with **NestJS**, a modular and scalable Node.js framework suitable for enterprise apps.
*   **Precision**: Implements a reliable resource ticker loop independent of client latency.

### Running the Demo
```bash
cd nestjs-ticker
npm install
npm run start:dev
```
*   **Demo Server**: [http://localhost:3000](http://localhost:3000) (WebSocket enabled)

---

## Technical Stack

| Component | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite | High-performance SPA with fast load times. |
| **Backend (Alpha)** | Node.js, Express, Socket.io | Rapid development of game logic and API. |
| **Backend (Demo)** | **NestJS**, RxJS | Enterprise-grade architecture for production scale. |
| **Database** | SQLite (better-sqlite3) | Fast, zero-config persistence (Alpha). |
| **Auth** | JWT (JSON Web Tokens) | Stateless, secure stateless authentication. |

## Mechanics Overview

### Resource System
*   Resources are generated every tick (default: 5 seconds in Alpha, 1 second in Demo).
*   Production rates depend on building levels (e.g., higher 'Clay Pit' = more Clay/hour).
*   Storage is capped by Warehouse (Resources) and Granary (Crop).

### Map & Interaction
*   The world is a grid. Each player starts at the center.
*   Wilderness tiles contain burnable resources.
*   Players can view neighbors and plan attacks.

## Project Structure
```
steppe-khanate/
├── backend/            # Express Game Server (Alpha)
├── frontend/           # React Game Client (Alpha)
├── nestjs-ticker/      # NestJS Tech Demo (Proof of Concept)
├── package.json        # Root scripts
└── README.md           # This documentation
```

## Security & Architecture Notes
*   **Anti-Cheat**: Inputs are sanitized. Logic is executed server-side. Clients only receive "State Updates".
*   **State Management**: In-memory caching for high-speed game ticks, with database persistence.
*   **Extensibility**: The modular design allows adding new buildings, units, and events easily.

---
*Developed for Steppe Khanate Project*
