# Mob Glossary

Open `index.html` (double-click it; no server needed). Click a creature to see its stats.

Everything shown comes from the Fight Arena mod. After changing mobs there, refresh the glossary with:

    node tools/build.js

It only reads the mod (`C:/Users/wardg/FightArenaMod`, and the museum scripts in the RPG instance; set `FIGHT_ARENA_MOD` and
`RPG_ARCHITECTURE` if they move). It rewrites `data/mobs.js` and `images/`. Stats are the mod's defaults: changes made with the
admin panel's sliders in a particular world are not included.

The cities' knights, guards, archers and townsfolk are left out. The Dark Orders and the undead are in.
