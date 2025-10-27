8‑Ball Pool — Mobile-friendly (3D look)

Files
- index.html — main page
- style.css — UI and layout
- script.js — physics, controls, simple 8‑ball rules

How to run
- Open `d:\html\eight-ball-pool-3d\index.html` in a mobile browser or desktop browser.
- For serving over LAN (to test on phone), use Python in PowerShell:

```powershell
cd d:\html\eight-ball-pool-3d
python -m http.server 8000
# open http://<your-pc-ip>:8000 on your phone
```

Controls
- Drag from the cue ball to aim and set power. Release to shoot.
- "Ball-in-hand" button lets you place the cue ball anywhere when active.
- New Game resets the table.

Notes & limitations
- This is a lightweight, playable implementation with approximate physics (elastic collisions, simple friction).
- Rules are simplified: groups (solids/stripes) are assigned when the first non-cue ball is pocketed by a player. Fouls (cue ball potted) grant ball-in-hand to opponent.
- The 8‑ball win/lose condition is implemented simply: sinking the 8 when you have cleared your group results in a win; sinking it earlier is a loss.

Possible enhancements
- Add sounds, better particle effects, improved collision resolution (spin), more accurate fouls and rule enforcement, online multiplayer.

Enjoy! If you'd like, I can:
- Add visual polish (wood grain rails, shadows, particle sfx)
- Add difficulty/AI for a single-player opponent
- Implement full official 8‑ball rule enforcement
