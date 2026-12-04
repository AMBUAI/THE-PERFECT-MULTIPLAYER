# The Perfect Multiplayer — Production Development Workflow

This workflow translates the 5-part GDD / Technical Architecture into a phased engineering roadmap inside the live **TypeScript + React + Three.js + Express/WebSocket** codebase, while preserving zero-cost play, strict FFA balance (no pay-to-win, no shrinking zones, max 100 HP), and smooth 60 FPS mobile performance.

---

## Completed Baseline (Foundation Ready)
- **Networking & Rooms**: Express + WebSocket authoritative server (`20 Hz` snapshot tick) with room codes, Quick Match, live map voting, bot fill, and Firebase RTDB fallback.
- **Core Combat & Controls**: FPP + Over-the-Shoulder TPP toggle (`V`), ADS optics (reflex & 8x sniper), hipfire/ADS spread, recoil recovery, mobile virtual joystick + free-look swipe + keyboard/mouse pointer-lock.
- **37-Weapon Arsenal & 5 Tactical Camos**: Rifles, SMGs, Shotguns, Snipers, LMGs, Pistols, Melee, Grenades, DMRs, Rocket Launchers + PBR gunmetal/camo materials and AA combat VFX.
- **Custom 3D Operator Assets**: Integrated custom `.glb` full tactical operator (`soldier_full_tactical_gear.glb`) and crouching alert animation (`soldier_crouched_alert_anim.glb`) across Lobby & Gameplay.

---

## Phase 1 & Phase 2 — Full-Scale Maps (1–10), Chest/Loot, Environment & Combat Fidelity *(COMPLETED)*
1. **Unified Full-Scale Compounds & 1:1 Solid Colliders (`shared/maps.ts` + `shared/mapLayouts.ts`)**
   - Scaled all 10 playable compounds (`180×180m–190×190m`) with walkable buildings, Bunker Vaults, Watchtowers + Ramps, Motor/Logistics Yards, and CQB mazes.
   - Authoritative shared `resolveSweptCollision` & `raycastLayoutDistance` enforce 1:1 colliders on every building wall, bunker blast door, watchtower leg, shipping container, boulder, tree, tent, generator, hedgehogs, pallet/tire stack, and supply chest.
2. **Biome Grass, Bushes, Ferns, Boulders & Scatter Props (`MapBuilder.ts`)**
   - Instanced cross-quad grass tufts, 3-lobe bushes, and ferns tailored per biome (zero foliage inside Vault-07 subterranean complex), excluded from camera/tracer raycasts so ADS/TPP views stay crisp.
3. **6 Chest Archetypes & 8 Foods/Drinks (`shared/weapons.ts` + `server.ts`)**
   - Full loot tables across `military_crate`, `weapon_case`, `medical_crate`, `ammo_box`, `supply_box`, and bunker `armory_stash`, plus ground spawns (`36` nodes) and elimination drops.
   - 8 distinct foods & drinks (`mre_ration`, `ration_pack`, `canned_stew`, `instant_noodles`, `chocolate_bar`, `energy_drink`, `water_bottle`, `coffee_thermos`) with distinct 3D world pickups, FIFO carry queue (max 4), `100 HP` cap, drink sprint speed boost, and Web Audio eat/drink SFX.
4. **4-Stage Destructibles, Circular Tactical Minimap & Bot AI**
   - Explosive barrels and barricades visibly degrade across Intact → Damaged → Breached → Charred Rubble + explosion VFX/SFX.
   - Always-visible circular North-Up tactical minimap (`HUD.tsx`) showing terrain, walls, bunker, watchtowers, and player heading chevron (zero enemy wall-pings), plus `[X]` Food quick-use button.
   - Bots heal below 55 HP using medkits/food, crouch-strafe during firefights, and navigate around solid boulders and buildings.

---

## Remaining Optional Enhancements (Future Assets)
- Swap procedural weapon/chest/food meshes as custom `.glb` assets are supplied, using existing origin anchors (`muzzle_point`, `ejection_port`, `grip_point`, `lid_pivot`).
- Optional interactive HUD button scale/drag layout modal & extended mobile GPU profiling pass.
