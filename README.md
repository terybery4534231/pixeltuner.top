# PixelTuner

***not all mods may work as this is in early stages of development***

Floating mod hub for [pixlbricks.com](https://pixlbricks.com).

A Tampermonkey / Violentmonkey userscript that adds a small floating panel on the game. From the panel you can install, enable/disable, and configure client-side mods (speed, jump, fly, etc.).

**Version:** 1.2.4  
**License:** GPL-3.0

---

## Features

- Floating, draggable mod hub (minimize / ghost / stealth modes)
- Install & toggle mods from a remote store
- Live settings (sliders, toggles) that persist in `localStorage`
- Early hooks for player / scene / input probing
- Auto-update check against the GitHub script

---

## Installation

### 1. Install a userscript manager

- [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Edge, Firefox, Safari)
- or [Violentmonkey](https://violentmonkey.github.io/)

### 2. Install the script

1. Open the raw script:  
   [https://raw.githubusercontent.com/terybery4534231/pixeltuner.top/main/script](https://raw.githubusercontent.com/terybery4534231/pixeltuner.top/main/script)
2. Your userscript manager should detect it and show an **Install** button.
3. Click **Install**.

### 3. Open the game

Go to [https://pixlbricks.com](https://pixlbricks.com) (or `www.pixlbricks.com`).  
The floating PixlTuner button / panel should appear after the page loads.

---

## Tutorial – using the hub

1. **Open the panel**  
   Click the floating PixlTuner button (or use the menu command if you registered one).

2. **Mods tab**  
   - Browse available mods from the store.  
   - Click **Install** on a mod you want.  
   - Toggle it **On / Off** with the switch.

3. **Configure a mod**  
   Many mods expose settings (e.g. speed multiplier, jump power).  
   Open the mod’s settings and move the sliders / change the values.  
   Changes apply live and are saved.

4. **Useful mods (examples)**  
   - `speed_slider` – adjust movement speed  
   - `jump_power` – change jump strength  
   - `fly` – enable flying  
   - `fling_ring` – extra fling / ring behaviour  

5. **Panel options**  
   - Minimize the panel  
   - Ghost / stealth modes (make it less visible)  
   - Position is remembered between sessions

6. **Updates**  
   The script periodically checks GitHub for a newer version.  
   When an update is available you’ll see a notice in the panel.

---

## Creating / adding your own mod

Mods live in the `mods/` folder and are listed in `mods/store` (JSON).

A minimal mod looks like this:

```js
// @name         My Cool Mod
// @version      1.0.0
// @description  Does something fun

(function () {
  // Your code here.
  // You can read/write settings via the hub events
  // and clean up with window.__pbtModCleanup
})();